import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { weeklyPaymentsTable, purchasesTable, usersTable } from "@workspace/db/schema";
import { eq, and, gte, lte, desc } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

type PurchaseItem = { productId: number; productName: string; quantity: number; unitPrice: number };

const router: IRouter = Router();

function getISOWeekBounds(date: Date = new Date()): { weekStart: Date; weekEnd: Date } {
  const d = new Date(date);
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMon);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { weekStart: monday, weekEnd: sunday };
}

function toDateString(d: Date): string {
  // Use UTC year/month/day to avoid local timezone shifting the date boundary
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatWeekLabel(weekStart: string, weekEnd: string): string {
  const start = new Date(weekStart + "T00:00:00");
  const end = new Date(weekEnd + "T00:00:00");
  const locale = "da-DK";
  return `${start.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${end.toLocaleDateString(locale, { day: "numeric", month: "short" })}`;
}

function mapPayment(p: typeof weeklyPaymentsTable.$inferSelect, userName?: string, userEmail?: string) {
  return {
    id: p.id,
    userId: p.userId,
    userName,
    userEmail,
    weekStart: p.weekStart,
    weekEnd: p.weekEnd,
    weekLabel: formatWeekLabel(p.weekStart, p.weekEnd),
    totalAmount: parseFloat(p.totalAmount),
    itemsSnapshot: p.itemsSnapshot,
    status: p.status,
    requestedAt: p.requestedAt.toISOString(),
    approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
    approvedById: p.approvedById,
    createdAt: p.createdAt.toISOString(),
  };
}

router.get("/current", authenticate, async (req: AuthRequest, res) => {
  const { weekStart, weekEnd } = getISOWeekBounds();
  const weekStartStr = toDateString(weekStart);
  const weekEndStr = toDateString(weekEnd);

  const purchases = await db.select().from(purchasesTable)
    .where(and(
      eq(purchasesTable.userId, req.userId!),
      gte(purchasesTable.createdAt, weekStart),
      lte(purchasesTable.createdAt, weekEnd)
    ))
    .orderBy(purchasesTable.createdAt);

  const totalAmount = purchases.reduce((sum, p) => sum + parseFloat(p.totalAmount), 0);

  const payments = await db.select().from(weeklyPaymentsTable)
    .where(and(
      eq(weeklyPaymentsTable.userId, req.userId!),
      eq(weeklyPaymentsTable.weekStart, weekStartStr)
    ))
    .limit(1);

  const rawPayment = payments.length > 0 ? payments[0] : null;
  const payment = rawPayment ? mapPayment(rawPayment) : null;

  // If payment is approved but there are purchases made after the approval requestedAt,
  // treat the current cycle as "open" — a new bill is being built
  let effectiveStatus: "open" | "pending" | "approved" = payment?.status ?? "open";
  if (rawPayment?.status === "approved" && rawPayment.requestedAt) {
    const hasNewPurchases = purchases.some(p => p.createdAt > rawPayment.requestedAt);
    if (hasNewPurchases) effectiveStatus = "open";
  }

  // Purchases relevant to the current (unsubmitted) cycle
  const cycleStart = rawPayment?.status === "approved" ? rawPayment.requestedAt : weekStart;
  const cyclePurchases = purchases.filter(p => p.createdAt > cycleStart || effectiveStatus !== "open" || !rawPayment);
  const cycleTotal = effectiveStatus === "open" && rawPayment?.status === "approved"
    ? cyclePurchases.reduce((sum, p) => sum + parseFloat(p.totalAmount), 0)
    : totalAmount;

  res.json({
    weekStart: weekStartStr,
    weekEnd: weekEndStr,
    weekLabel: formatWeekLabel(weekStartStr, weekEndStr),
    purchases: purchases.map(p => ({
      id: p.id,
      items: p.items,
      totalAmount: parseFloat(p.totalAmount),
      createdAt: p.createdAt.toISOString(),
    })),
    totalAmount: cycleTotal,
    status: effectiveStatus,
    payment,
  });
});

router.post("/request", authenticate, async (req: AuthRequest, res) => {
  const { weekStart, weekEnd } = getISOWeekBounds();
  const weekStartStr = toDateString(weekStart);
  const weekEndStr = toDateString(weekEnd);

  const existingPayments = await db.select().from(weeklyPaymentsTable)
    .where(and(
      eq(weeklyPaymentsTable.userId, req.userId!),
      eq(weeklyPaymentsTable.weekStart, weekStartStr)
    ))
    .limit(1);

  const existing = existingPayments[0] ?? null;

  // Only include purchases made after the last approved requestedAt (new cycle)
  const cycleStart = existing?.status === "approved" ? existing.requestedAt : weekStart;
  const purchases = await db.select().from(purchasesTable)
    .where(and(
      eq(purchasesTable.userId, req.userId!),
      gte(purchasesTable.createdAt, cycleStart),
      lte(purchasesTable.createdAt, weekEnd)
    ))
    .orderBy(purchasesTable.createdAt);

  if (purchases.length === 0) {
    res.status(400).json({ error: "Bad Request", message: "Ingen nye køb at indsende" });
    return;
  }

  const totalAmount = purchases.reduce((sum, p) => sum + parseFloat(p.totalAmount), 0);

  const itemsSnapshot = purchases.map(p => ({
    purchaseId: p.id,
    date: p.createdAt.toISOString(),
    items: (p.items as PurchaseItem[]).map(i => ({
      productName: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    amount: parseFloat(p.totalAmount),
  }));

  let payment;
  if (existing) {
    // Update existing record (pending → refresh totals, approved → restart cycle as pending)
    [payment] = await db.update(weeklyPaymentsTable)
      .set({ totalAmount: String(totalAmount), itemsSnapshot, status: "pending", requestedAt: new Date(), approvedAt: null, approvedById: null })
      .where(eq(weeklyPaymentsTable.id, existing.id))
      .returning();
  } else {
    [payment] = await db.insert(weeklyPaymentsTable).values({
      userId: req.userId!,
      weekStart: weekStartStr,
      weekEnd: weekEndStr,
      totalAmount: String(totalAmount),
      itemsSnapshot,
      status: "pending",
    }).returning();
  }

  res.status(200).json(mapPayment(payment));
});

router.get("/history", authenticate, async (req: AuthRequest, res) => {
  const { weekStart } = getISOWeekBounds();
  const weekStartStr = toDateString(weekStart);

  const payments = await db.select().from(weeklyPaymentsTable)
    .where(eq(weeklyPaymentsTable.userId, req.userId!))
    .orderBy(desc(weeklyPaymentsTable.weekStart));

  res.json(payments
    .filter(p => p.weekStart !== weekStartStr || p.status === "approved")
    .map(p => mapPayment(p))
  );
});

router.get("/admin/pending", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const rows = await db.select({
    payment: weeklyPaymentsTable,
    userName: usersTable.name,
    userEmail: usersTable.email,
  })
    .from(weeklyPaymentsTable)
    .innerJoin(usersTable, eq(weeklyPaymentsTable.userId, usersTable.id))
    .where(eq(weeklyPaymentsTable.status, "pending"))
    .orderBy(desc(weeklyPaymentsTable.requestedAt));

  res.json(rows.map(r => mapPayment(r.payment, r.userName, r.userEmail)));
});

router.get("/admin/history", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const rows = await db.select({
    payment: weeklyPaymentsTable,
    userName: usersTable.name,
    userEmail: usersTable.email,
  })
    .from(weeklyPaymentsTable)
    .innerJoin(usersTable, eq(weeklyPaymentsTable.userId, usersTable.id))
    .orderBy(desc(weeklyPaymentsTable.createdAt));

  res.json(rows.map(r => mapPayment(r.payment, r.userName, r.userEmail)));
});

router.patch("/:id/approve", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt betalings-id" });
    return;
  }

  const payments = await db.select().from(weeklyPaymentsTable).where(eq(weeklyPaymentsTable.id, id)).limit(1);
  if (payments.length === 0) {
    res.status(404).json({ error: "Not Found" });
    return;
  }

  const payment = payments[0];
  if (payment.status !== "pending") {
    res.status(409).json({ error: "Conflict", message: "Kun betalinger med status 'afventer' kan godkendes" });
    return;
  }

  const [updated] = await db.update(weeklyPaymentsTable)
    .set({ status: "approved", approvedAt: new Date(), approvedById: req.userId })
    .where(and(eq(weeklyPaymentsTable.id, id), eq(weeklyPaymentsTable.status, "pending")))
    .returning();

  res.json(mapPayment(updated));
});

export default router;

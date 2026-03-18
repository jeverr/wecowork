import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { purchasesTable, productsTable, weeklyPaymentsTable } from "@workspace/db/schema";
import { eq, and, gte, lte } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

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
  return d.toISOString().split("T")[0];
}

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const purchases = await db.select().from(purchasesTable)
    .where(eq(purchasesTable.userId, req.userId!))
    .orderBy(purchasesTable.createdAt);
  res.json(purchases.map(p => ({
    id: p.id,
    userId: p.userId,
    items: p.items,
    totalAmount: parseFloat(p.totalAmount),
    status: p.status,
    createdAt: p.createdAt.toISOString(),
  })));
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  const { items } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "Bad Request", message: "Items required" });
    return;
  }

  // Check if current week is locked (pending or approved payment)
  const { weekStart, weekEnd } = getISOWeekBounds();
  const weekStartStr = toDateString(weekStart);
  const existingPayments = await db.select().from(weeklyPaymentsTable)
    .where(and(
      eq(weeklyPaymentsTable.userId, req.userId!),
      eq(weeklyPaymentsTable.weekStart, weekStartStr)
    ))
    .limit(1);

  if (existingPayments.length > 0 && (existingPayments[0].status === "pending" || existingPayments[0].status === "approved")) {
    res.status(403).json({ error: "Forbidden", message: "Din uge afventer godkendelse. Du kan ikke foretage nye køb." });
    return;
  }

  let totalAmount = 0;
  const purchaseItems: Array<{ productId: number; productName: string; quantity: number; unitPrice: number }> = [];

  for (const item of items) {
    const products = await db.select().from(productsTable).where(eq(productsTable.id, item.productId)).limit(1);
    if (products.length === 0) {
      res.status(404).json({ error: "Not Found", message: `Product ${item.productId} not found` });
      return;
    }
    const product = products[0];
    const unitPrice = parseFloat(product.price);
    totalAmount += unitPrice * item.quantity;
    purchaseItems.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPrice,
    });
    await db.update(productsTable).set({ stock: Math.max(0, product.stock - item.quantity) }).where(eq(productsTable.id, product.id));
  }

  const [purchase] = await db.insert(purchasesTable).values({
    userId: req.userId!,
    items: purchaseItems,
    totalAmount: String(totalAmount),
    status: "completed",
  }).returning();

  res.status(201).json({
    id: purchase.id,
    userId: purchase.userId,
    items: purchase.items,
    totalAmount: parseFloat(purchase.totalAmount),
    status: purchase.status,
    createdAt: purchase.createdAt.toISOString(),
  });
});

export default router;

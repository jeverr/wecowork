import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { weeklyPaymentsTable, bookingsTable, roomsTable } from "@workspace/db/schema";
import { eq, and, or, isNotNull, desc } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

function formatWeekLabel(weekStart: string, weekEnd: string): string {
  const start = new Date(weekStart + "T00:00:00");
  const end = new Date(weekEnd + "T00:00:00");
  const locale = "da-DK";
  return `${start.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${end.toLocaleDateString(locale, { day: "numeric", month: "short" })}`;
}

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const userId = req.userId!;

  // Fetch weekly_payments for user (pending + approved only; rejected excluded)
  const weeklyPayments = await db.select()
    .from(weeklyPaymentsTable)
    .where(
      and(
        eq(weeklyPaymentsTable.userId, userId),
        or(
          eq(weeklyPaymentsTable.status, "pending"),
          eq(weeklyPaymentsTable.status, "approved"),
        )
      )
    )
    .orderBy(desc(weeklyPaymentsTable.requestedAt));

  // Fetch bookings for user that have a cost (podcast/paid rooms)
  const bookingRows = await db.select({
    booking: bookingsTable,
    roomName: roomsTable.name,
    roomType: roomsTable.type,
  })
    .from(bookingsTable)
    .leftJoin(roomsTable, eq(bookingsTable.roomId, roomsTable.id))
    .where(
      and(
        eq(bookingsTable.userId, userId),
        eq(bookingsTable.status, "confirmed"),
        isNotNull(bookingsTable.totalCost),
        or(
          eq(bookingsTable.paymentStatus, "unpaid"),
          eq(bookingsTable.paymentStatus, "paid"),
        )
      )
    )
    .orderBy(desc(bookingsTable.createdAt));

  type InvoiceEntry = {
    id: string;
    type: "trustbar" | "booking";
    title: string;
    amount: number;
    status: "pending" | "approved" | "rejected" | "unpaid" | "paid";
    invoiceNumber: string | null;
    date: string;
    details: Record<string, unknown>;
  };

  const trustbarInvoices: InvoiceEntry[] = weeklyPayments.map(p => ({
    id: `wp-${p.id}`,
    type: "trustbar",
    title: `Trustbar – uge ${formatWeekLabel(p.weekStart, p.weekEnd)}`,
    amount: parseFloat(p.totalAmount),
    status: p.status,
    invoiceNumber: null,
    date: p.requestedAt.toISOString(),
    details: {
      weekStart: p.weekStart,
      weekEnd: p.weekEnd,
      weekLabel: formatWeekLabel(p.weekStart, p.weekEnd),
      itemsSnapshot: p.itemsSnapshot,
      approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
    },
  }));

  const bookingInvoices: InvoiceEntry[] = bookingRows.map(({ booking, roomName }) => {
    const startDate = booking.startTime.toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" });
    return {
      id: `bk-${booking.id}`,
      type: "booking" as const,
      title: `${roomName ?? "Lokale"} – ${startDate}`,
      amount: booking.totalCost ? parseFloat(booking.totalCost) : 0,
      status: booking.paymentStatus as "unpaid" | "paid",
      invoiceNumber: booking.invoiceNumber ?? null,
      date: booking.startTime.toISOString(),
      details: {
        roomName: roomName ?? "Lokale",
        bookingTitle: booking.title,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        invoiceNumber: booking.invoiceNumber ?? null,
      },
    };
  });

  const all: InvoiceEntry[] = [...trustbarInvoices, ...bookingInvoices].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  res.json(all);
});

export default router;

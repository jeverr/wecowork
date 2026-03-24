import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { bookingsTable, roomsTable, usersTable, notificationsTable } from "@workspace/db/schema";
import { eq, and, lt, gt, lte, gte } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";
import { sendInvoiceEmail } from "../lib/emailService.js";
import { getNextInvoiceNumber } from "../lib/invoiceService.js";

const router: IRouter = Router();

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const { roomId, date, userId } = req.query;

  let query = db.select({
    booking: bookingsTable,
    userName: usersTable.name,
    roomName: roomsTable.name,
    roomType: roomsTable.type,
  }).from(bookingsTable)
    .leftJoin(usersTable, eq(bookingsTable.userId, usersTable.id))
    .leftJoin(roomsTable, eq(bookingsTable.roomId, roomsTable.id));

  const conditions = [eq(bookingsTable.status, "confirmed")];
  if (roomId) conditions.push(eq(bookingsTable.roomId, parseInt(String(roomId))));
  if (userId) conditions.push(eq(bookingsTable.userId, parseInt(String(userId))));
  if (date) {
    const d = new Date(String(date));
    const start = new Date(d);
    start.setHours(0, 0, 0, 0);
    const end = new Date(d);
    end.setHours(23, 59, 59, 999);
    conditions.push(gte(bookingsTable.startTime, start));
    conditions.push(lte(bookingsTable.startTime, end));
  }

  const results = await query.where(and(...conditions));

  res.json(results.map(({ booking, userName, roomName }) => ({
    id: booking.id,
    roomId: booking.roomId,
    userId: booking.userId,
    userName: userName ?? "Unknown",
    roomName: roomName ?? "Unknown",
    title: booking.title,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    totalCost: booking.totalCost ? parseFloat(booking.totalCost) : null,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    invoiceNumber: booking.invoiceNumber ?? null,
    createdAt: booking.createdAt.toISOString(),
  })));
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  const { roomId, title, startTime, endTime } = req.body;

  const start = new Date(startTime);
  const end = new Date(endTime);

  const conflicts = await db.select().from(bookingsTable).where(
    and(
      eq(bookingsTable.roomId, roomId),
      eq(bookingsTable.status, "confirmed"),
      lt(bookingsTable.startTime, end),
      gt(bookingsTable.endTime, start),
    )
  );

  if (conflicts.length > 0) {
    res.status(409).json({ error: "Conflict", message: "Time slot not available" });
    return;
  }

  const rooms = await db.select().from(roomsTable).where(eq(roomsTable.id, roomId)).limit(1);
  let totalCost = null;
  if (rooms.length > 0 && rooms[0].hourlyRate) {
    const hours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
    totalCost = String(parseFloat(rooms[0].hourlyRate) * hours);
  }

  const roomRow = rooms[0];
  const isPodcast = roomRow?.type === "podcast";
  const paymentStatus = isPodcast ? "unpaid" : "free";

  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);

  const [booking] = await db.insert(bookingsTable).values({
    roomId,
    userId: req.userId!,
    title,
    startTime: start,
    endTime: end,
    totalCost,
    status: "confirmed",
    paymentStatus,
  }).returning();

  let invoiceNumber: string | null = null;
  if (isPodcast) {
    invoiceNumber = await getNextInvoiceNumber();
    await db.update(bookingsTable).set({ invoiceNumber }).where(eq(bookingsTable.id, booking.id));
  }

  res.status(201).json({
    id: booking.id,
    roomId: booking.roomId,
    userId: booking.userId,
    userName: users[0]?.name ?? "Unknown",
    roomName: roomRow?.name ?? "Unknown",
    title: booking.title,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    totalCost: booking.totalCost ? parseFloat(booking.totalCost) : null,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    invoiceNumber,
    createdAt: booking.createdAt.toISOString(),
  });

  if (isPodcast && users[0] && totalCost && invoiceNumber) {
    const invoiceDate = new Date();
    const dueDate = new Date(invoiceDate);
    dueDate.setDate(dueDate.getDate() + 8);

    sendInvoiceEmail({
      invoiceNumber,
      invoiceDate,
      dueDate,
      customerName: users[0].name,
      customerEmail: users[0].email,
      roomName: roomRow?.name ?? "Podcastrum",
      bookingTitle: title,
      startTime: start,
      endTime: end,
      totalCost: parseFloat(totalCost),
    }).catch(err => {
      console.error("[bookings] sendInvoiceEmail error:", err);
    });
  }
});

router.patch("/:id/mark-paid", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }

  const id = parseInt(req.params.id);
  const rows = await db.select({
    booking: bookingsTable,
    userName: usersTable.name,
    roomName: roomsTable.name,
  }).from(bookingsTable)
    .leftJoin(usersTable, eq(bookingsTable.userId, usersTable.id))
    .leftJoin(roomsTable, eq(bookingsTable.roomId, roomsTable.id))
    .where(eq(bookingsTable.id, id))
    .limit(1);

  if (rows.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Booking not found" });
    return;
  }

  const { booking, roomName } = rows[0];

  await db.update(bookingsTable).set({ paymentStatus: "paid" }).where(eq(bookingsTable.id, id));

  await db.insert(notificationsTable).values({
    userId: booking.userId,
    title: "Betaling bekræftet",
    message: `Din booking af ${roomName ?? "Podcastrum"} er markeret som betalt.`,
    type: "booking_paid",
  });

  res.json({ ok: true });
});

router.get("/podcast-payments", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }

  const results = await db.select({
    booking: bookingsTable,
    userName: usersTable.name,
    roomName: roomsTable.name,
    roomType: roomsTable.type,
  }).from(bookingsTable)
    .leftJoin(usersTable, eq(bookingsTable.userId, usersTable.id))
    .leftJoin(roomsTable, eq(bookingsTable.roomId, roomsTable.id))
    .where(
      and(
        eq(bookingsTable.status, "confirmed"),
        eq(roomsTable.type, "podcast"),
      )
    )
    .orderBy(bookingsTable.startTime);

  res.json(results.map(({ booking, userName, roomName }) => ({
    id: booking.id,
    roomId: booking.roomId,
    userId: booking.userId,
    userName: userName ?? "Unknown",
    roomName: roomName ?? "Unknown",
    title: booking.title,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    totalCost: booking.totalCost ? parseFloat(booking.totalCost) : null,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    invoiceNumber: booking.invoiceNumber ?? null,
    createdAt: booking.createdAt.toISOString(),
  })));
});

router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  const bookings = await db.select().from(bookingsTable).where(eq(bookingsTable.id, id)).limit(1);
  if (bookings.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Booking not found" });
    return;
  }
  if (bookings[0].userId !== req.userId && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Not authorized" });
    return;
  }
  await db.update(bookingsTable).set({ status: "cancelled" }).where(eq(bookingsTable.id, id));
  res.status(204).send();
});

export default router;

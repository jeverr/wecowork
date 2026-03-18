import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { bookingsTable, roomsTable, usersTable } from "@workspace/db/schema";
import { eq, and, or, lte, gte } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const { roomId, date, userId } = req.query;

  let query = db.select({
    booking: bookingsTable,
    userName: usersTable.name,
    roomName: roomsTable.name,
  }).from(bookingsTable)
    .leftJoin(usersTable, eq(bookingsTable.userId, usersTable.id))
    .leftJoin(roomsTable, eq(bookingsTable.roomId, roomsTable.id));

  const conditions = [];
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

  const results = conditions.length > 0
    ? await query.where(and(...conditions))
    : await query;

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
    createdAt: booking.createdAt.toISOString(),
  })));
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  const { roomId, title, startTime, endTime } = req.body;

  const start = new Date(startTime);
  const end = new Date(endTime);

  // Check for conflicts
  const conflicts = await db.select().from(bookingsTable).where(
    and(
      eq(bookingsTable.roomId, roomId),
      eq(bookingsTable.status, "confirmed"),
      or(
        and(gte(bookingsTable.startTime, start), lte(bookingsTable.startTime, end)),
        and(gte(bookingsTable.endTime, start), lte(bookingsTable.endTime, end)),
        and(lte(bookingsTable.startTime, start), gte(bookingsTable.endTime, end)),
      )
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

  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  const roomRow = rooms[0];

  const [booking] = await db.insert(bookingsTable).values({
    roomId,
    userId: req.userId!,
    title,
    startTime: start,
    endTime: end,
    totalCost,
    status: "confirmed",
  }).returning();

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
    createdAt: booking.createdAt.toISOString(),
  });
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

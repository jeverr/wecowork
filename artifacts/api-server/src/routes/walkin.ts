import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { walkinSessionsTable, bookingsTable, roomsTable, usersTable } from "@workspace/db/schema";
import { eq, and, isNull, lte, gt, gte } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const sessions = await db
    .select({
      session: walkinSessionsTable,
      userName: usersTable.name,
      roomName: roomsTable.name,
      roomType: roomsTable.type,
    })
    .from(walkinSessionsTable)
    .leftJoin(usersTable, eq(walkinSessionsTable.userId, usersTable.id))
    .leftJoin(roomsTable, eq(walkinSessionsTable.roomId, roomsTable.id))
    .where(isNull(walkinSessionsTable.endedAt));

  res.json(
    sessions.map(({ session, userName, roomName, roomType }) => ({
      id: session.id,
      roomId: session.roomId,
      userId: session.userId,
      userName: userName ?? "Unknown",
      roomName: roomName ?? "Unknown",
      roomType: roomType ?? "meeting",
      startedAt: session.startedAt.toISOString(),
      endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    }))
  );
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  const { roomId } = req.body;

  if (!roomId || typeof roomId !== "number") {
    res.status(400).json({ error: "Bad Request", message: "roomId required" });
    return;
  }

  const rooms = await db.select().from(roomsTable).where(eq(roomsTable.id, roomId)).limit(1);
  if (rooms.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Lokale ikke fundet" });
    return;
  }

  const room = rooms[0];
  if (room.type === "podcast") {
    res.status(400).json({ error: "Bad Request", message: "Drop-in er ikke tilgængeligt for podcastrummet" });
    return;
  }

  const now = new Date();

  // Block if room is currently booked
  const currentBookings = await db
    .select()
    .from(bookingsTable)
    .where(
      and(
        eq(bookingsTable.roomId, roomId),
        eq(bookingsTable.status, "confirmed"),
        lte(bookingsTable.startTime, now),
        gte(bookingsTable.endTime, now)
      )
    )
    .limit(1);

  if (currentBookings.length > 0) {
    const booking = currentBookings[0];
    const endH = booking.endTime.getHours().toString().padStart(2, "0");
    const endM = booking.endTime.getMinutes().toString().padStart(2, "0");
    res.status(409).json({
      error: "Conflict",
      message: `${room.name} er booket lige nu (til kl. ${endH}:${endM})`,
    });
    return;
  }

  // Block if there's an active drop-in session by someone else
  const existingSession = await db
    .select()
    .from(walkinSessionsTable)
    .where(and(eq(walkinSessionsTable.roomId, roomId), isNull(walkinSessionsTable.endedAt)))
    .limit(1);

  if (existingSession.length > 0) {
    const session = existingSession[0];
    const sessionUser = await db.select().from(usersTable).where(eq(usersTable.id, session.userId)).limit(1);
    res.status(409).json({
      error: "Conflict",
      message: `${room.name} er allerede i brug af ${sessionUser[0]?.name ?? "en anden"}`,
    });
    return;
  }

  // Block if a booking starts within the next 15 minutes
  const soon = new Date(now.getTime() + FIFTEEN_MINUTES_MS);
  const upcomingBookings = await db
    .select()
    .from(bookingsTable)
    .where(
      and(
        eq(bookingsTable.roomId, roomId),
        eq(bookingsTable.status, "confirmed"),
        gt(bookingsTable.startTime, now),
        lte(bookingsTable.startTime, soon)
      )
    )
    .limit(1);

  if (upcomingBookings.length > 0) {
    const booking = upcomingBookings[0];
    const minutesUntil = Math.ceil((booking.startTime.getTime() - now.getTime()) / 60000);
    res.status(409).json({
      error: "Conflict",
      message: `${room.name} er booket om ${minutesUntil} minut${minutesUntil === 1 ? "" : "ter"}`,
    });
    return;
  }

  let session: typeof walkinSessionsTable.$inferSelect;
  try {
    const [inserted] = await db
      .insert(walkinSessionsTable)
      .values({ roomId, userId: req.userId!, startedAt: now })
      .returning();
    session = inserted;
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === "23505") {
      res.status(409).json({ error: "Conflict", message: `${room.name} er allerede i brug` });
      return;
    }
    throw err;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);

  res.status(201).json({
    id: session.id,
    roomId: session.roomId,
    userId: session.userId,
    userName: users[0]?.name ?? "Unknown",
    roomName: room.name,
    roomType: room.type,
    startedAt: session.startedAt.toISOString(),
    endedAt: null,
  });
});

router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt id" });
    return;
  }

  const sessions = await db
    .select()
    .from(walkinSessionsTable)
    .where(eq(walkinSessionsTable.id, id))
    .limit(1);

  if (sessions.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Session ikke fundet" });
    return;
  }

  if (sessions[0].userId !== req.userId && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Ikke autoriseret" });
    return;
  }

  await db
    .update(walkinSessionsTable)
    .set({ endedAt: new Date() })
    .where(eq(walkinSessionsTable.id, id));

  res.status(204).send();
});

export default router;

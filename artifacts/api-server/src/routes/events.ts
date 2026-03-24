import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { eventsTable, eventRsvpsTable } from "@workspace/db/schema";
import { eq, sql, and } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const events = await db.select({
    event: eventsTable,
    rsvpCount: sql<number>`cast(count(${eventRsvpsTable.id}) as integer)`,
  }).from(eventsTable)
    .leftJoin(eventRsvpsTable, eq(eventsTable.id, eventRsvpsTable.eventId))
    .groupBy(eventsTable.id)
    .orderBy(eventsTable.date);

  const userRsvps = await db.select().from(eventRsvpsTable).where(eq(eventRsvpsTable.userId, req.userId!));
  const rsvpedEventIds = new Set(userRsvps.map(r => r.eventId));

  res.json(events.map(({ event, rsvpCount }) => ({
    id: event.id,
    title: event.title,
    description: event.description,
    date: event.date.toISOString(),
    location: event.location,
    imageUrl: event.imageUrl,
    rsvpCount: rsvpCount ?? 0,
    hasRsvp: rsvpedEventIds.has(event.id),
    createdAt: event.createdAt.toISOString(),
  })));
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }
  const { title, description, date, location, imageUrl } = req.body;
  const [event] = await db.insert(eventsTable).values({
    title,
    description,
    date: new Date(date),
    location,
    imageUrl,
  }).returning();

  res.status(201).json({
    id: event.id,
    title: event.title,
    description: event.description,
    date: event.date.toISOString(),
    location: event.location,
    imageUrl: event.imageUrl,
    rsvpCount: 0,
    hasRsvp: false,
    createdAt: event.createdAt.toISOString(),
  });
});

router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt ID" });
    return;
  }
  await db.delete(eventRsvpsTable).where(eq(eventRsvpsTable.eventId, id));
  await db.delete(eventsTable).where(eq(eventsTable.id, id));
  res.status(204).end();
});

router.post("/:id/rsvp", authenticate, async (req: AuthRequest, res) => {
  const eventId = parseInt(req.params.id);
  const existing = await db.select().from(eventRsvpsTable)
    .where(and(eq(eventRsvpsTable.eventId, eventId), eq(eventRsvpsTable.userId, req.userId!)))
    .limit(1);

  if (existing.length > 0) {
    await db.delete(eventRsvpsTable).where(eq(eventRsvpsTable.id, existing[0].id));
    const count = await db.select({ count: sql<number>`cast(count(*) as integer)` }).from(eventRsvpsTable).where(eq(eventRsvpsTable.eventId, eventId));
    res.json({ rsvped: false, rsvpCount: count[0].count });
  } else {
    await db.insert(eventRsvpsTable).values({ eventId, userId: req.userId! });
    const count = await db.select({ count: sql<number>`cast(count(*) as integer)` }).from(eventRsvpsTable).where(eq(eventRsvpsTable.eventId, eventId));
    res.json({ rsvped: true, rsvpCount: count[0].count });
  }
});

export default router;

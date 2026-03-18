import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { roomsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

const toDto = (r: typeof roomsTable.$inferSelect) => ({
  id: r.id,
  name: r.name,
  description: r.description,
  type: r.type,
  capacity: r.capacity,
  hourlyRate: r.hourlyRate ? parseFloat(r.hourlyRate) : null,
  amenities: r.amenities ?? [],
  isAvailable: r.isAvailable,
  imageUrl: r.imageUrl,
  createdAt: r.createdAt.toISOString(),
});

router.get("/", async (_req, res) => {
  const rooms = await db.select().from(roomsTable);
  res.json(rooms.map(toDto));
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }
  const { name, description, type, capacity, hourlyRate, amenities, imageUrl } = req.body;
  const [room] = await db.insert(roomsTable).values({
    name,
    description,
    type,
    capacity,
    hourlyRate: hourlyRate ? String(hourlyRate) : null,
    amenities: amenities ?? [],
    imageUrl,
  }).returning();
  res.status(201).json(toDto(room));
});

export default router;

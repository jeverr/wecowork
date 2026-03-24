import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

router.get("/", authenticate, async (_req, res) => {
  const users = await db.select().from(usersTable).orderBy(usersTable.name);
  res.json(users.map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    company: u.company,
  })));
});

router.get("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  const users = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (users.length === 0) {
    res.status(404).json({ error: "Not Found", message: "User not found" });
    return;
  }
  const user = users[0];
  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    company: user.company,
    role: user.role,
    backendId: user.backendId,
    createdAt: user.createdAt.toISOString(),
  });
});

router.patch("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  if (req.userId !== id && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Not authorized" });
    return;
  }

  const { name, phone, company } = req.body;
  const updates: Record<string, unknown> = {};
  if (name) updates.name = name;
  if (phone !== undefined) updates.phone = phone;
  if (company !== undefined) updates.company = company;

  const [user] = await db.update(usersTable).set(updates).where(eq(usersTable.id, id)).returning();
  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    company: user.company,
    role: user.role,
    backendId: user.backendId,
    createdAt: user.createdAt.toISOString(),
  });
});

export default router;

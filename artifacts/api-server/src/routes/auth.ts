import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { sql } from "drizzle-orm";
import { hashPassword, createToken } from "../lib/auth.js";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: "Bad Request", message: "Email and password required" });
    return;
  }

  const users = await db.select().from(usersTable).where(sql`LOWER(${usersTable.email}) = LOWER(${email})`).limit(1);
  if (users.length === 0 || users[0].passwordHash !== hashPassword(password)) {
    res.status(401).json({ error: "Unauthorized", message: "Invalid email or password" });
    return;
  }

  const user = users[0];
  const token = createToken(user.id);
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      company: user.company,
      role: user.role,
      backendId: user.backendId,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.post("/register", async (req, res) => {
  const { name, email, password, phone, company } = req.body;
  if (!name || !email || !password) {
    res.status(400).json({ error: "Bad Request", message: "Name, email and password required" });
    return;
  }

  const existing = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existing.length > 0) {
    res.status(409).json({ error: "Conflict", message: "Email already registered" });
    return;
  }

  const backendId = `WC-${Date.now().toString(36).toUpperCase()}`;
  const [user] = await db.insert(usersTable).values({
    name,
    email,
    passwordHash: hashPassword(password),
    phone: phone || null,
    company: company || null,
    role: "user",
    backendId,
  }).returning();

  const token = createToken(user.id);
  res.status(201).json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      company: user.company,
      role: user.role,
      backendId: user.backendId,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.get("/me", authenticate, async (req: AuthRequest, res) => {
  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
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

export default router;

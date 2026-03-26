import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productsTable } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

const toDto = (p: typeof productsTable.$inferSelect) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  price: parseFloat(p.price),
  category: p.category,
  imageUrl: p.imageUrl,
  stock: p.stock,
  isAvailable: p.isAvailable,
  createdAt: p.createdAt.toISOString(),
});

router.get("/", async (_req, res) => {
  const products = await db.select().from(productsTable).orderBy(asc(productsTable.id));
  res.json(products.map(toDto));
});

router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const products = await db.select().from(productsTable).where(eq(productsTable.id, id)).limit(1);
  if (products.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Product not found" });
    return;
  }
  res.json(toDto(products[0]));
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }
  const { name, description, price, category, imageUrl, stock } = req.body;
  const [product] = await db.insert(productsTable).values({
    name,
    description,
    price: String(price),
    category,
    imageUrl,
    stock: stock ?? 0,
  }).returning();
  res.status(201).json(toDto(product));
});

router.patch("/:id", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }
  const id = parseInt(req.params.id);
  const { name, description, price, category, imageUrl, stock, isAvailable } = req.body;
  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (description !== undefined) updates.description = description;
  if (price !== undefined) updates.price = String(price);
  if (category !== undefined) updates.category = category;
  if (imageUrl !== undefined) updates.imageUrl = imageUrl;
  if (stock !== undefined) updates.stock = stock;
  if (isAvailable !== undefined) updates.isAvailable = isAvailable;

  const [product] = await db.update(productsTable).set(updates).where(eq(productsTable.id, id)).returning();
  res.json(toDto(product));
});

router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin only" });
    return;
  }
  const id = parseInt(req.params.id);
  await db.delete(productsTable).where(eq(productsTable.id, id));
  res.status(204).send();
});

export default router;

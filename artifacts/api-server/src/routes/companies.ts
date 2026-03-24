import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { companiesTable, documentsTable, usersTable } from "@workspace/db/schema";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";
import { eq, or, like, sql } from "drizzle-orm";
import { parseToken } from "../lib/auth.js";

export const companiesRouter: IRouter = Router();
export const documentsRouter: IRouter = Router();

function mapCompany(c: typeof companiesTable.$inferSelect) {
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    industry: c.industry,
    website: c.website,
    logoUrl: c.logoUrl,
    memberCount: c.memberCount,
    createdByUserId: c.createdByUserId,
    createdAt: c.createdAt.toISOString(),
  };
}

companiesRouter.get("/", async (_req, res) => {
  const companies = await db.select().from(companiesTable).orderBy(companiesTable.name);
  res.json(companies.map(mapCompany));
});

companiesRouter.post("/", async (req, res) => {
  const { name, description, industry, website } = req.body;
  if (!name || !name.trim()) {
    res.status(400).json({ error: "Bad Request", message: "Navn er påkrævet" });
    return;
  }

  let createdByUserId: number | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    const userId = parseToken(token);
    if (userId) createdByUserId = userId;
  }

  const [company] = await db.insert(companiesTable).values({
    name: name.trim(),
    description: description?.trim() || null,
    industry: industry?.trim() || null,
    website: website?.trim() || null,
    memberCount: 0,
    createdByUserId,
  }).returning();

  res.status(201).json(mapCompany(company));
});

companiesRouter.patch("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt ID" });
    return;
  }

  const rows = await db.select().from(companiesTable).where(eq(companiesTable.id, id)).limit(1);
  if (rows.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Virksomhed ikke fundet" });
    return;
  }

  const company = rows[0];
  if (company.createdByUserId !== req.userId && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Kun ejeren kan redigere denne virksomhed" });
    return;
  }

  const { name, description, industry, website } = req.body;
  if (name !== undefined && !name.trim()) {
    res.status(400).json({ error: "Bad Request", message: "Navn må ikke være tomt" });
    return;
  }

  const updates: Partial<typeof companiesTable.$inferInsert> = {};
  if (name !== undefined) updates.name = name.trim();
  if (description !== undefined) updates.description = description.trim() || null;
  if (industry !== undefined) updates.industry = industry.trim() || null;
  if (website !== undefined) updates.website = website.trim() || null;

  const [updated] = await db.update(companiesTable).set(updates).where(eq(companiesTable.id, id)).returning();
  res.json(mapCompany(updated));
});

companiesRouter.get("/:id/members", authenticate, async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt ID" });
    return;
  }

  const rows = await db.select().from(companiesTable).where(eq(companiesTable.id, id)).limit(1);
  if (rows.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Virksomhed ikke fundet" });
    return;
  }

  const companyName = rows[0].name;

  // Match users where company = name exactly, or company JSON array contains name
  const members = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      email: usersTable.email,
      phone: usersTable.phone,
    })
    .from(usersTable)
    .where(
      or(
        eq(usersTable.company, companyName),
        like(usersTable.company, `%"${companyName}"%`),
      )
    );

  res.json(members);
});

companiesRouter.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt ID" });
    return;
  }

  const rows = await db.select().from(companiesTable).where(eq(companiesTable.id, id)).limit(1);
  if (rows.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Virksomhed ikke fundet" });
    return;
  }

  const company = rows[0];
  if (company.createdByUserId !== req.userId && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Kun ejeren kan slette denne virksomhed" });
    return;
  }

  const companyName = company.name;

  // Remove company from all users who have it
  const affectedUsers = await db
    .select({ id: usersTable.id, company: usersTable.company })
    .from(usersTable)
    .where(
      or(
        eq(usersTable.company, companyName),
        like(usersTable.company, `%"${companyName}"%`),
      )
    );

  for (const u of affectedUsers) {
    let newCompany: string | null = null;
    if (u.company) {
      try {
        const parsed = JSON.parse(u.company);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((c: string) => c !== companyName);
          newCompany = filtered.length === 0 ? null : JSON.stringify(filtered);
        }
      } catch {
        newCompany = u.company === companyName ? null : u.company;
      }
    }
    await db.update(usersTable).set({ company: newCompany }).where(eq(usersTable.id, u.id));
  }

  await db.delete(companiesTable).where(eq(companiesTable.id, id));
  res.status(204).end();
});

documentsRouter.get("/", authenticate, async (_req, res) => {
  const docs = await db.select().from(documentsTable).orderBy(documentsTable.category);
  res.json(docs.map(d => ({
    id: d.id,
    title: d.title,
    content: d.content,
    category: d.category,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  })));
});

documentsRouter.patch("/:id", authenticate, async (req: AuthRequest, res) => {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Kun administratorer kan redigere dokumenter" });
    return;
  }
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Bad Request", message: "Ugyldigt ID" });
    return;
  }
  const { title, content, category } = req.body;
  const updates: Record<string, unknown> = {};
  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (category !== undefined) updates.category = category;
  updates.updatedAt = new Date();
  const [doc] = await db.update(documentsTable).set(updates).where(eq(documentsTable.id, id)).returning();
  if (!doc) {
    res.status(404).json({ error: "Not Found", message: "Dokument ikke fundet" });
    return;
  }
  res.json({
    id: doc.id,
    title: doc.title,
    content: doc.content,
    category: doc.category,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  });
});

export default companiesRouter;

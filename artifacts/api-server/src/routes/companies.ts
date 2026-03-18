import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { companiesTable, documentsTable } from "@workspace/db/schema";
import { authenticate } from "../middlewares/authenticate.js";

export const companiesRouter: IRouter = Router();
export const documentsRouter: IRouter = Router();

companiesRouter.get("/", async (_req, res) => {
  const companies = await db.select().from(companiesTable).orderBy(companiesTable.name);
  res.json(companies.map(c => ({
    id: c.id,
    name: c.name,
    description: c.description,
    industry: c.industry,
    website: c.website,
    logoUrl: c.logoUrl,
    memberCount: c.memberCount,
    createdAt: c.createdAt.toISOString(),
  })));
});

companiesRouter.post("/", async (req, res) => {
  const { name, description, industry, website } = req.body;
  if (!name || !name.trim()) {
    res.status(400).json({ error: "Bad Request", message: "Navn er påkrævet" });
    return;
  }
  const [company] = await db.insert(companiesTable).values({
    name: name.trim(),
    description: description?.trim() || null,
    industry: industry?.trim() || null,
    website: website?.trim() || null,
    memberCount: 0,
  }).returning();
  res.status(201).json({
    id: company.id,
    name: company.name,
    description: company.description,
    industry: company.industry,
    website: company.website,
    logoUrl: company.logoUrl,
    memberCount: company.memberCount,
    createdAt: company.createdAt.toISOString(),
  });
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

export default companiesRouter;

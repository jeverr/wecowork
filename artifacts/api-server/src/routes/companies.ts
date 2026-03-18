import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { companiesTable, documentsTable } from "@workspace/db/schema";
import { authenticate } from "../middlewares/authenticate.js";

const router: IRouter = Router();

export const companiesRouter: IRouter = Router();
export const documentsRouter: IRouter = Router();

companiesRouter.get("/", authenticate, async (_req, res) => {
  const companies = await db.select().from(companiesTable);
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

export default router;

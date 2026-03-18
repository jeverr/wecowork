import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { postsTable, commentsTable, usersTable } from "@workspace/db/schema";
import { eq, desc, sql, and } from "drizzle-orm";
import { authenticate, type AuthRequest } from "../middlewares/authenticate.js";

const router: IRouter = Router();

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const { pinned } = req.query;

  const conditions = [];
  if (pinned === "true") conditions.push(eq(postsTable.isPinned, true));

  const posts = await db.select({
    post: postsTable,
    userName: usersTable.name,
    commentCount: sql<number>`cast(count(${commentsTable.id}) as integer)`,
  }).from(postsTable)
    .leftJoin(usersTable, eq(postsTable.userId, usersTable.id))
    .leftJoin(commentsTable, eq(postsTable.id, commentsTable.postId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .groupBy(postsTable.id, usersTable.name)
    .orderBy(desc(postsTable.isPinned), desc(postsTable.createdAt));

  res.json(posts.map(({ post, userName, commentCount }) => ({
    id: post.id,
    userId: post.userId,
    userName: userName ?? "Unknown",
    title: post.title,
    content: post.content,
    imageUrl: post.imageUrl,
    isPinned: post.isPinned,
    isImportant: post.isImportant,
    commentCount: commentCount ?? 0,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  })));
});

router.get("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  const posts = await db.select({
    post: postsTable,
    userName: usersTable.name,
    commentCount: sql<number>`cast(count(${commentsTable.id}) as integer)`,
  }).from(postsTable)
    .leftJoin(usersTable, eq(postsTable.userId, usersTable.id))
    .leftJoin(commentsTable, eq(postsTable.id, commentsTable.postId))
    .where(eq(postsTable.id, id))
    .groupBy(postsTable.id, usersTable.name);

  if (posts.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Post not found" });
    return;
  }

  const comments = await db.select({
    comment: commentsTable,
    userName: usersTable.name,
  }).from(commentsTable)
    .leftJoin(usersTable, eq(commentsTable.userId, usersTable.id))
    .where(eq(commentsTable.postId, id))
    .orderBy(commentsTable.createdAt);

  const { post, userName, commentCount } = posts[0];
  res.json({
    id: post.id,
    userId: post.userId,
    userName: userName ?? "Unknown",
    title: post.title,
    content: post.content,
    imageUrl: post.imageUrl,
    isPinned: post.isPinned,
    isImportant: post.isImportant,
    commentCount: commentCount ?? 0,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    comments: comments.map(({ comment, userName: cUserName }) => ({
      id: comment.id,
      postId: comment.postId,
      userId: comment.userId,
      userName: cUserName ?? "Unknown",
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
    })),
  });
});

router.post("/", authenticate, async (req: AuthRequest, res) => {
  const { title, content, imageUrl } = req.body;
  const [post] = await db.insert(postsTable).values({
    userId: req.userId!,
    title,
    content,
    imageUrl,
  }).returning();

  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  res.status(201).json({
    id: post.id,
    userId: post.userId,
    userName: users[0]?.name ?? "Unknown",
    title: post.title,
    content: post.content,
    imageUrl: post.imageUrl,
    isPinned: post.isPinned,
    isImportant: post.isImportant,
    commentCount: 0,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  });
});

router.patch("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  const posts = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (posts.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Post not found" });
    return;
  }

  if (posts[0].userId !== req.userId && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Not authorized" });
    return;
  }

  const { title, content, isPinned, isImportant } = req.body;
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (isPinned !== undefined) updates.isPinned = isPinned;
  if (isImportant !== undefined) updates.isImportant = isImportant;

  const [post] = await db.update(postsTable).set(updates).where(eq(postsTable.id, id)).returning();
  const users = await db.select().from(usersTable).where(eq(usersTable.id, post.userId)).limit(1);
  res.json({
    id: post.id,
    userId: post.userId,
    userName: users[0]?.name ?? "Unknown",
    title: post.title,
    content: post.content,
    imageUrl: post.imageUrl,
    isPinned: post.isPinned,
    isImportant: post.isImportant,
    commentCount: 0,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  });
});

router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id);
  const posts = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (posts.length === 0) {
    res.status(404).json({ error: "Not Found", message: "Post not found" });
    return;
  }
  if (posts[0].userId !== req.userId && req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Not authorized" });
    return;
  }
  await db.delete(commentsTable).where(eq(commentsTable.postId, id));
  await db.delete(postsTable).where(eq(postsTable.id, id));
  res.status(204).send();
});

router.post("/:id/comments", authenticate, async (req: AuthRequest, res) => {
  const postId = parseInt(req.params.id);
  const { content } = req.body;
  if (!content) {
    res.status(400).json({ error: "Bad Request", message: "Content required" });
    return;
  }

  const [comment] = await db.insert(commentsTable).values({
    postId,
    userId: req.userId!,
    content,
  }).returning();

  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  res.status(201).json({
    id: comment.id,
    postId: comment.postId,
    userId: comment.userId,
    userName: users[0]?.name ?? "Unknown",
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
  });
});

export default router;

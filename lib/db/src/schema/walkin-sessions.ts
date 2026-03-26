import { pgTable, serial, timestamp, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { roomsTable } from "./rooms";

export const walkinSessionsTable = pgTable("walkin_sessions", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull().references(() => roomsTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("walkin_sessions_active_room_uniq").on(table.roomId).where(sql`${table.endedAt} IS NULL`),
]);

export type WalkinSession = typeof walkinSessionsTable.$inferSelect;

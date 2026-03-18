import { pgTable, text, serial, timestamp, integer, numeric, jsonb, pgEnum, uniqueIndex } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const weeklyPaymentStatusEnum = pgEnum("weekly_payment_status", ["pending", "approved"]);

export const weeklyPaymentsTable = pgTable("weekly_payments", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  weekStart: text("week_start").notNull(),
  weekEnd: text("week_end").notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  itemsSnapshot: jsonb("items_snapshot").notNull().$type<Array<{
    purchaseId: number;
    date: string;
    items: Array<{ productName: string; quantity: number; unitPrice: number }>;
    amount: number;
  }>>(),
  status: weeklyPaymentStatusEnum("status").notNull().default("pending"),
  requestedAt: timestamp("requested_at").notNull().defaultNow(),
  approvedAt: timestamp("approved_at"),
  approvedById: integer("approved_by_id").references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  userWeekUnique: uniqueIndex("weekly_payments_user_week_unique").on(table.userId, table.weekStart),
}));

export type WeeklyPayment = typeof weeklyPaymentsTable.$inferSelect;

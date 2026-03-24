import { pgTable, text, serial, timestamp, integer, numeric, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const weeklyPaymentStatusEnum = pgEnum("weekly_payment_status", ["pending", "approved", "rejected"]);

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
});

export type WeeklyPayment = typeof weeklyPaymentsTable.$inferSelect;

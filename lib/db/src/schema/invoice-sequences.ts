import { pgTable, integer, serial } from "drizzle-orm/pg-core";

export const invoiceSequencesTable = pgTable("invoice_sequences", {
  id: serial("id").primaryKey(),
  year: integer("year").notNull().unique(),
  lastSeq: integer("last_seq").notNull().default(0),
});

export type InvoiceSequence = typeof invoiceSequencesTable.$inferSelect;

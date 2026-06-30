import { pgTable, serial, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const budgetTable = pgTable("budget", {
  id: serial("id").primaryKey(),
  totalBudget: real("total_budget").notNull().default(1000000),
  allocatedFunds: real("allocated_funds").notNull().default(0),
  availableFunds: real("available_funds").notNull().default(1000000),
  currency: text("currency").notNull().default("USD"),
  lastUpdated: timestamp("last_updated").defaultNow().notNull(),
});

export const transactionsTable = pgTable("transactions", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  amount: real("amount").notNull(),
  description: text("description").notNull(),
  relatedPO: text("related_po"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Budget = typeof budgetTable.$inferSelect;
export type Transaction = typeof transactionsTable.$inferSelect;
export const insertTransactionSchema = createInsertSchema(transactionsTable).omit({ id: true, createdAt: true });
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;

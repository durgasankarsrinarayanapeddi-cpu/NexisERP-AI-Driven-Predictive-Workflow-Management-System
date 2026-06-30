import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const workflowStateTable = pgTable("workflow_state", {
  id: serial("id").primaryKey(),
  stage: text("stage").notNull().default("Awaiting Forecast"),
  forecastTarget: integer("forecast_target"),
  forecastApproved: boolean("forecast_approved").notNull().default(false),
  productionStatus: text("production_status").notNull().default("idle"),
  procurementStatus: text("procurement_status").notNull().default("idle"),
  financeStatus: text("finance_status").notNull().default("idle"),
  inventoryStatus: text("inventory_status").notNull().default("idle"),
  isPaused: boolean("is_paused").notNull().default(false),
  lastUpdated: timestamp("last_updated").defaultNow().notNull(),
});

export const workflowEventsTable = pgTable("workflow_events", {
  id: serial("id").primaryKey(),
  module: text("module").notNull(),
  eventType: text("event_type").notNull(),
  description: text("description").notNull(),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notificationsTable = pgTable("notifications", {
  id: serial("id").primaryKey(),
  toModule: text("to_module").notNull(),
  fromModule: text("from_module").notNull(),
  type: text("type").notNull().default("info"),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const approvalsTable = pgTable("approvals", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull().default("pending"),
  relatedId: integer("related_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  decidedAt: timestamp("decided_at"),
});

export const insertWorkflowEventSchema = createInsertSchema(workflowEventsTable).omit({ id: true, createdAt: true });
export type InsertWorkflowEvent = z.infer<typeof insertWorkflowEventSchema>;
export type WorkflowEvent = typeof workflowEventsTable.$inferSelect;
export type WorkflowState = typeof workflowStateTable.$inferSelect;
export type Notification = typeof notificationsTable.$inferSelect;
export type Approval = typeof approvalsTable.$inferSelect;

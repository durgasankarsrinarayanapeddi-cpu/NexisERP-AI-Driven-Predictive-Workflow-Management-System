import { pgTable, serial, text, integer, real, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";

export const csvUploadsTable = pgTable("csv_uploads", {
  id: serial("id").primaryKey(),
  filename: text("filename").notNull(),
  rowCount: integer("row_count").notNull().default(0),
  status: text("status").notNull().default("processing"),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const productSalesDataTable = pgTable("product_sales_data", {
  id: serial("id").primaryKey(),
  uploadId: integer("upload_id").notNull(),
  productName: text("product_name").notNull(),
  category: text("category").notNull().default("General"),
  q1Sales: real("q1_sales").notNull().default(0),
  q2Sales: real("q2_sales").notNull().default(0),
  q3Sales: real("q3_sales").notNull().default(0),
  q4Sales: real("q4_sales").notNull().default(0),
  totalSales: real("total_sales").notNull().default(0),
  avgQuarterlySales: real("avg_quarterly_sales").notNull().default(0),
  salesRank: text("sales_rank").notNull().default("average"),
  trend: text("trend").notNull().default("stable"),
  forecastedUnits: integer("forecasted_units"),
  forecastStrategy: text("forecast_strategy"),
  forecastedAt: timestamp("forecasted_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const productWorkflowsTable = pgTable("product_workflows", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull(),
  productName: text("product_name").notNull(),
  forecastedUnits: integer("forecasted_units").notNull().default(0),
  forecastStrategy: text("forecast_strategy").notNull().default("maximize"),
  stage: text("stage").notNull().default("forecast_ready"),
  status: text("status").notNull().default("awaiting_approval"),
  isPaused: boolean("is_paused").notNull().default(false),
  isCancelled: boolean("is_cancelled").notNull().default(false),
  produced: boolean("produced").notNull().default(false),
  completedAt: timestamp("completed_at"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastUpdated: timestamp("last_updated").defaultNow().notNull(),
});

export const productWorkflowEventsTable = pgTable("product_workflow_events", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id").notNull(),
  stage: text("stage").notNull(),
  eventType: text("event_type").notNull(),
  description: text("description").notNull(),
  performedBy: text("performed_by").notNull().default("system"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const productWorkflowApprovalsTable = pgTable("product_workflow_approvals", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id").notNull(),
  stage: text("stage").notNull(),
  type: text("type").notNull(),
  status: text("status").notNull().default("pending"),
  requestedAt: timestamp("requested_at").defaultNow().notNull(),
  decidedAt: timestamp("decided_at"),
  decidedBy: text("decided_by"),
  reason: text("reason"),
  onReject: text("on_reject"),
});

export const sseClientsTable = pgTable("sse_broadcast_log", {
  id: serial("id").primaryKey(),
  eventType: text("event_type").notNull(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type CsvUpload = typeof csvUploadsTable.$inferSelect;
export type ProductSalesData = typeof productSalesDataTable.$inferSelect;
export type ProductWorkflow = typeof productWorkflowsTable.$inferSelect;
export type ProductWorkflowEvent = typeof productWorkflowEventsTable.$inferSelect;
export type ProductWorkflowApproval = typeof productWorkflowApprovalsTable.$inferSelect;

import { pgTable, serial, text, integer, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const productionPlansTable = pgTable("production_plans", {
  id: serial("id").primaryKey(),
  productName: text("product_name").notNull().default("NexPhone X1"),
  forecastTarget: integer("forecast_target").notNull(),
  status: text("status").notNull().default("idle"),
  actualUnits: integer("actual_units"),
  scrapUnits: integer("scrap_units"),
  yieldPercent: real("yield_percent"),
  notes: text("notes"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const bomItemsTable = pgTable("bom_items", {
  id: serial("id").primaryKey(),
  productName: text("product_name").notNull(),
  materialName: text("material_name").notNull(),
  quantityPerUnit: real("quantity_per_unit").notNull(),
  unit: text("unit").notNull(),
});

export type ProductionPlan = typeof productionPlansTable.$inferSelect;
export type BOMItem = typeof bomItemsTable.$inferSelect;
export const insertProductionPlanSchema = createInsertSchema(productionPlansTable).omit({ id: true, createdAt: true });
export type InsertProductionPlan = z.infer<typeof insertProductionPlanSchema>;

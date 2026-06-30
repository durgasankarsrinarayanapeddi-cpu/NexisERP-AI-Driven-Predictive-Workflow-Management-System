import { pgTable, serial, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const materialsTable = pgTable("materials", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  availableQuantity: real("available_quantity").notNull().default(0),
  requiredQuantity: real("required_quantity").notNull().default(0),
  safetyStock: real("safety_stock").notNull().default(0),
  unit: text("unit").notNull().default("units"),
  status: text("status").notNull().default("sufficient"),
  lastUpdated: timestamp("last_updated").defaultNow().notNull(),
});

export const finishedGoodsTable = pgTable("finished_goods", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  quantity: real("quantity").notNull().default(0),
  unit: text("unit").notNull().default("units"),
});

export const inventoryMovementsTable = pgTable("inventory_movements", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  materialName: text("material_name").notNull(),
  quantity: real("quantity").notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Material = typeof materialsTable.$inferSelect;
export type FinishedGood = typeof finishedGoodsTable.$inferSelect;
export type InventoryMovement = typeof inventoryMovementsTable.$inferSelect;
export const insertMaterialSchema = createInsertSchema(materialsTable).omit({ id: true, lastUpdated: true });
export type InsertMaterial = z.infer<typeof insertMaterialSchema>;

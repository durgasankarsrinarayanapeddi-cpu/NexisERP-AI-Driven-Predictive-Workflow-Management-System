import { pgTable, serial, text, integer, real, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const forecastsTable = pgTable("forecasts", {
  id: serial("id").primaryKey(),
  quarter: text("quarter").notNull(),
  previousQuarterSales: integer("previous_quarter_sales"),
  predictedUnits: integer("predicted_units").notNull().default(0),
  selectedModel: text("selected_model").notNull().default("XGBoost"),
  modelAccuracy: real("model_accuracy").notNull().default(0),
  confidenceLevel: text("confidence_level").notNull().default("Medium"),
  volatilityIndex: text("volatility_index").notNull().default("Moderate"),
  isApproved: boolean("is_approved").notNull().default(false),
  actualSales: integer("actual_sales"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const forecastModelsTable = pgTable("forecast_models", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  rmse: real("rmse").notNull(),
  mae: real("mae").notNull(),
  r2Score: real("r2_score").notNull(),
  mape: real("mape"),
  status: text("status").notNull().default("rejected"),
  hyperparameters: jsonb("hyperparameters"),
  trainingDurationMs: integer("training_duration_ms"),
  trainingDetails: text("training_details"),
  dataPointsUsed: integer("data_points_used"),
});

export const salesHistoryTable = pgTable("sales_history", {
  id: serial("id").primaryKey(),
  period: text("period").notNull(),
  sales: integer("sales").notNull(),
  type: text("type").notNull().default("historical"),
});

export type Forecast = typeof forecastsTable.$inferSelect;
export type ForecastModel = typeof forecastModelsTable.$inferSelect;
export type SalesHistory = typeof salesHistoryTable.$inferSelect;
export const insertForecastSchema = createInsertSchema(forecastsTable).omit({ id: true, createdAt: true });
export type InsertForecast = z.infer<typeof insertForecastSchema>;

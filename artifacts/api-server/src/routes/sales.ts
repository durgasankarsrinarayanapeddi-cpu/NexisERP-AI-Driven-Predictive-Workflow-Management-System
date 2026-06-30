import { Router } from "express";
import { db } from "@workspace/db";
import {
  forecastsTable,
  forecastModelsTable,
  salesHistoryTable,
  workflowStateTable,
  workflowEventsTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";
import { runForecastingEngine } from "../lib/automationEngine";

const router = Router();

async function getLatestForecast() {
  const rows = await db.select().from(forecastsTable).orderBy(desc(forecastsTable.createdAt)).limit(1);
  return rows[0] ?? null;
}

function serializeForecast(f: typeof forecastsTable.$inferSelect) {
  return {
    ...f,
    createdAt: f.createdAt.toISOString(),
  };
}

router.get("/sales/forecast", async (_req, res) => {
  try {
    const forecast = await getLatestForecast();
    if (!forecast) {
      return res.json(null);
    }
    return res.json(serializeForecast(forecast));
  } catch (err) {
    logger.error(err, "Get forecast error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sales/forecast", async (_req, res) => {
  try {
    const { results, best, finalPrediction, historicalData, dataSource } = await runForecastingEngine();

    // Update forecast_models table with real computed metrics
    for (const result of results) {
      const existing = await db.select().from(forecastModelsTable)
        .where(eq(forecastModelsTable.name, result.model)).limit(1);

      const modelData = {
        rmse: result.rmse,
        mae: result.mae,
        r2Score: Math.max(0, result.r2Score),
        mape: result.mape,
        status: result.model === best.model ? "selected" : "rejected",
        hyperparameters: result.hyperparameters,
        trainingDurationMs: result.trainingDurationMs,
        trainingDetails: result.trainingDetails,
        dataPointsUsed: historicalData.length,
      };

      if (existing.length > 0) {
        await db.update(forecastModelsTable).set(modelData).where(eq(forecastModelsTable.id, existing[0].id));
      } else {
        await db.insert(forecastModelsTable).values({ name: result.model, ...modelData });
      }
    }

    const accuracy = best.mape != null && best.mape < 100
      ? parseFloat((100 - best.mape).toFixed(1))
      : parseFloat((Math.max(0, best.r2Score) * 100).toFixed(1));
    const confidence = accuracy >= 90 ? "High" : accuracy >= 75 ? "Medium" : "Low";
    const growthRate = historicalData.length > 1
      ? (historicalData[historicalData.length - 1] - historicalData[0]) / historicalData[0]
      : 0;
    const volatility = Math.abs(growthRate) > 0.15 ? "High" : Math.abs(growthRate) > 0.07 ? "Moderate" : "Low";

    const prevSales = historicalData[historicalData.length - 1] ?? 0;
    const now = new Date();
    const quarter = `Q${Math.ceil((now.getMonth() + 1) / 3)} ${now.getFullYear() + 1}`;

    const inserted = await db.insert(forecastsTable).values({
      quarter,
      previousQuarterSales: prevSales,
      predictedUnits: finalPrediction,
      selectedModel: best.model,
      modelAccuracy: accuracy,
      confidenceLevel: confidence,
      volatilityIndex: volatility,
      isApproved: false,
    }).returning();

    await db.insert(salesHistoryTable).values({
      period: `${quarter} (Forecast)`,
      sales: finalPrediction,
      type: "forecast",
    });

    const states = await db.select().from(workflowStateTable).limit(1);
    if (states.length > 0) {
      await db.update(workflowStateTable).set({ stage: "Forecast Generated", lastUpdated: new Date() })
        .where(eq(workflowStateTable.id, states[0].id));
    }

    await db.insert(workflowEventsTable).values({
      module: "Sales Intelligence",
      eventType: "FORECAST_GENERATED",
      description: `[REAL FORECAST] ${best.model} selected (RMSE=${best.rmse}, R²=${best.r2Score.toFixed(3)}) — ${finalPrediction.toLocaleString()} units for ${quarter}. Data: ${dataSource}.`,
    });

    return res.json(serializeForecast(inserted[0]));
  } catch (err) {
    logger.error(err, "Run forecast error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sales/forecast/sync", async (_req, res) => {
  try {
    const forecast = await getLatestForecast();
    if (!forecast) return res.status(400).json({ error: "No forecast to sync" });

    const updated = await db.update(forecastsTable)
      .set({ isApproved: true })
      .where(eq(forecastsTable.id, forecast.id))
      .returning();

    const states = await db.select().from(workflowStateTable).limit(1);
    if (states.length > 0) {
      await db.update(workflowStateTable).set({
        stage: "Production Planning Active",
        forecastTarget: forecast.predictedUnits,
        forecastApproved: true,
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, states[0].id));
    }
    await db.insert(workflowEventsTable).values({
      module: "Sales Intelligence",
      eventType: "FORECAST_APPROVED",
      description: `Forecast target of ${forecast.predictedUnits.toLocaleString()} units synced to Production Planning`,
    });

    return res.json(serializeForecast(updated[0]));
  } catch (err) {
    logger.error(err, "Sync forecast error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sales/forecast/reset", async (_req, res) => {
  try {
    await db.delete(forecastsTable);
    await db.delete(salesHistoryTable).where(eq(salesHistoryTable.type, "forecast"));
    await db.update(forecastModelsTable).set({ status: "rejected" });
    return res.json({ success: true });
  } catch (err) {
    logger.error(err, "Reset forecast error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sales/models", async (_req, res) => {
  try {
    const models = await db.select().from(forecastModelsTable).orderBy(desc(forecastModelsTable.r2Score));
    return res.json(models);
  } catch (err) {
    logger.error(err, "Get models error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sales/history", async (_req, res) => {
  try {
    const history = await db.select().from(salesHistoryTable);
    return res.json(history.map(h => ({ period: h.period, sales: h.sales, type: h.type })));
  } catch (err) {
    logger.error(err, "Get sales history error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sales/actual", async (req, res) => {
  try {
    const { actualUnits, quarter } = req.body;
    const forecast = await getLatestForecast();
    if (!forecast) return res.status(400).json({ error: "No forecast found" });

    await db.update(forecastsTable).set({ actualSales: actualUnits }).where(eq(forecastsTable.id, forecast.id));

    const deviation = actualUnits - forecast.predictedUnits;
    const deviationPercent = parseFloat(((deviation / forecast.predictedUnits) * 100).toFixed(1));
    const recommendation = Math.abs(deviationPercent) > 10
      ? "Significant deviation detected — retrain model recommended"
      : "Model accuracy acceptable — minor calibration suggested";

    await db.insert(workflowEventsTable).values({
      module: "Sales Intelligence",
      eventType: "ACTUAL_SALES_SUBMITTED",
      description: `Actual sales of ${actualUnits.toLocaleString()} submitted for ${quarter}. Deviation: ${deviationPercent}%`,
    });

    return res.json({ deviation, deviationPercent, recommendation });
  } catch (err) {
    logger.error(err, "Submit actual sales error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sales/retrain", async (_req, res) => {
  try {
    const { results, best, dataSource } = await runForecastingEngine();

    for (const result of results) {
      const existing = await db.select().from(forecastModelsTable)
        .where(eq(forecastModelsTable.name, result.model)).limit(1);
      if (existing.length > 0) {
        await db.update(forecastModelsTable).set({
          rmse: result.rmse,
          mae: result.mae,
          r2Score: Math.max(0, result.r2Score),
          mape: result.mape,
          status: result.model === best.model ? "selected" : "rejected",
          hyperparameters: result.hyperparameters,
          trainingDurationMs: result.trainingDurationMs,
          trainingDetails: result.trainingDetails,
        }).where(eq(forecastModelsTable.id, existing[0].id));
      }
    }

    await db.insert(workflowEventsTable).values({
      module: "Sales Intelligence",
      eventType: "MODEL_RETRAINED",
      description: `All 5 models retrained on ${dataSource}. Winner: ${best.model} (RMSE=${best.rmse}, R²=${best.r2Score.toFixed(3)})`,
    });

    return res.json({
      message: "Models successfully retrained with latest data",
      newAccuracy: parseFloat((best.r2Score * 100).toFixed(1)),
      winner: best.model,
      dataSource,
    });
  } catch (err) {
    logger.error(err, "Retrain model error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sales/summary", async (_req, res) => {
  try {
    const forecast = await getLatestForecast();
    if (!forecast) {
      return res.json({
        previousQuarterSales: null,
        forecastTarget: null,
        selectedModel: "N/A",
        modelAccuracy: 0,
        confidenceLevel: "N/A",
        volatilityIndex: "N/A",
        isApproved: false,
        actualSales: null,
        forecastDeviation: null,
      });
    }
    const deviation = forecast.actualSales != null
      ? parseFloat((((forecast.actualSales - forecast.predictedUnits) / forecast.predictedUnits) * 100).toFixed(1))
      : null;
    return res.json({
      previousQuarterSales: forecast.previousQuarterSales,
      forecastTarget: forecast.predictedUnits,
      selectedModel: forecast.selectedModel,
      modelAccuracy: forecast.modelAccuracy,
      confidenceLevel: forecast.confidenceLevel,
      volatilityIndex: forecast.volatilityIndex,
      isApproved: forecast.isApproved,
      actualSales: forecast.actualSales,
      forecastDeviation: deviation,
    });
  } catch (err) {
    logger.error(err, "Get sales summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

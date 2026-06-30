/**
 * AUTOMATION API ROUTES
 * Exposes all 4 automation engines via REST endpoints
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  forecastModelsTable,
  forecastsTable,
  salesHistoryTable,
  workflowStateTable,
  workflowEventsTable,
  bomItemsTable,
  materialsTable,
  suppliersTable,
  purchaseOrdersTable,
  budgetTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";
import {
  runForecastingEngine,
  runInventoryIntelligenceEngine,
  runAutoApprovalEngine,
  computeRiskScore,
  detectPriceAnomalies,
  runAutomationCycle,
  scoreSuppliers,
} from "../lib/automationEngine";
import { broadcastForecastProgress } from "../lib/sse";

const router = Router();

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE A: REAL FORECASTING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /automation/forecast/run
 * Runs all 4 forecasting algorithms, computes real RMSE via cross-validation,
 * selects the best model, saves results to DB, advances workflow stage.
 */
router.post("/automation/forecast/run", async (_req, res) => {
  try {
    const { results, best, finalPrediction, historicalData, dataSource } = await runForecastingEngine((event) => {
      broadcastForecastProgress(event);
    });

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

    // Compute confidence and volatility from model metrics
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

    // Advance workflow stage
    const states = await db.select().from(workflowStateTable).limit(1);
    if (states.length > 0) {
      await db.update(workflowStateTable).set({
        stage: "Forecast Generated",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, states[0].id));
    }

    await db.insert(workflowEventsTable).values({
      module: "Sales Intelligence",
      eventType: "FORECAST_GENERATED",
      description: `[REAL FORECAST] ${best.model} selected (RMSE=${best.rmse}, R²=${best.r2Score.toFixed(3)}, MAPE=${best.mape}%) — ${finalPrediction.toLocaleString()} units forecast for ${quarter}. Data: ${dataSource}. 5 models trained and compared.`,
    });

    return res.json({
      forecast: { ...inserted[0], createdAt: inserted[0].createdAt.toISOString() },
      competition: results,
      winner: best,
      historicalData,
      dataSource,
      reasoning: `${best.model} won the AutoML competition with lowest RMSE=${best.rmse} across ${historicalData.length} historical periods (${dataSource}). ${best.reasoning}`,
    });
  } catch (err) {
    logger.error(err, "Automation forecast error");
    return res.status(500).json({ error: String(err) });
  }
});

/**
 * GET /automation/forecast/leaderboard
 * Returns all model results with real computed metrics
 */
router.get("/automation/forecast/leaderboard", async (_req, res) => {
  try {
    const models = await db.select().from(forecastModelsTable).orderBy(forecastModelsTable.rmse);
    return res.json(models);
  } catch (err) {
    logger.error(err, "Forecast leaderboard error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE B: PREDICTIVE INVENTORY INTELLIGENCE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /automation/inventory/intelligence
 * Returns per-material ROP analysis, days-until-depletion, urgency classification
 */
router.get("/automation/inventory/intelligence", async (_req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    const target = states[0]?.forecastTarget ?? 0;

    if (target === 0) {
      return res.json({
        target: 0,
        materials: [],
        message: "No forecast target set — run forecasting first",
      });
    }

    const intel = await runInventoryIntelligenceEngine(target);
    return res.json({ target, ...intel });
  } catch (err) {
    logger.error(err, "Inventory intelligence error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE C: SUPPLIER SCORING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /automation/supplier/scores
 * Returns MCDM scores for all suppliers, grouped by material
 */
router.get("/automation/supplier/scores", async (_req, res) => {
  try {
    const suppliers = await db.select().from(suppliersTable);

    // Group by material and score each group
    const byMaterial: Record<string, typeof suppliers> = {};
    for (const s of suppliers) {
      if (!byMaterial[s.material]) byMaterial[s.material] = [];
      byMaterial[s.material].push(s);
    }

    const result: Record<string, ReturnType<typeof scoreSuppliers>> = {};
    for (const [material, group] of Object.entries(byMaterial)) {
      result[material] = scoreSuppliers(group);
    }

    return res.json(result);
  } catch (err) {
    logger.error(err, "Supplier scores error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * GET /automation/finance/policy-preview
 * Shows what the auto-approval engine would decide for pending POs (dry run)
 */
router.get("/automation/finance/policy-preview", async (_req, res) => {
  try {
    const result = await runAutoApprovalEngine();
    return res.json(result);
  } catch (err) {
    logger.error(err, "Policy preview error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE D: PREDICTIVE RISK SCORING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /automation/risk
 * Returns live risk assessment with score, level, per-factor breakdown, and predictions
 */
router.get("/automation/risk", async (_req, res) => {
  try {
    const [risk, anomalies] = await Promise.all([
      computeRiskScore(),
      detectPriceAnomalies(),
    ]);
    return res.json({ risk, anomalies: anomalies.anomalies });
  } catch (err) {
    logger.error(err, "Risk score error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// MASTER AI AGENT RUN
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /automation/run
 * Triggers the full AI agent loop — runs all automatable actions in sequence.
 * This is the "let AI handle everything" endpoint.
 */
router.post("/automation/run", async (_req, res) => {
  try {
    const results = await runAutomationCycle();
    const totalActions = results.reduce((s, r) => s + r.actions.length, 0);

    return res.json({
      enginesRun: results.length,
      totalActions,
      results,
      summary: results.length === 0
        ? "No automated actions triggered — workflow may require human input at current stage"
        : `AI agent executed ${totalActions} action(s) across ${results.length} engine(s)`,
    });
  } catch (err) {
    logger.error(err, "Automation run error");
    return res.status(500).json({ error: String(err) });
  }
});

/**
 * GET /automation/status
 * Full automation status snapshot — all 4 engines summarised
 */
router.get("/automation/status", async (_req, res) => {
  try {
    const [states, bom, materials, allPOs, budgets, recentEvents] = await Promise.all([
      db.select().from(workflowStateTable).limit(1),
      db.select().from(bomItemsTable),
      db.select().from(materialsTable),
      db.select().from(purchaseOrdersTable),
      db.select().from(budgetTable).limit(1),
      db.select().from(workflowEventsTable).orderBy(desc(workflowEventsTable.createdAt)).limit(20),
    ]);

    const ws = states[0];
    const target = ws?.forecastTarget ?? 0;
    const budget = budgets[0];

    // Quick summaries without full engine runs
    const shortages = target > 0 ? bom.filter(item => {
      const mat = materials.find(m => m.name === item.materialName);
      return (mat?.availableQuantity ?? 0) < item.quantityPerUnit * target;
    }) : [];

    const pendingApprovalPOs = allPOs.filter(p => p.status === "pending_approval");
    const autoEvents = recentEvents.filter(e => e.module === "Automation Engine");

    return res.json({
      currentStage: ws?.stage ?? "Unknown",
      forecastTarget: target,
      engines: {
        forecasting: {
          label: "Demand Forecasting Engine",
          status: ws?.stage === "Awaiting Forecast" ? "READY" : "COMPLETED",
          description: "4-algorithm AutoML competition with real cross-validation RMSE",
        },
        inventoryIntelligence: {
          label: "Predictive Inventory Intelligence",
          status: shortages.length > 0 ? "ALERTS" : target > 0 ? "CLEAR" : "WAITING",
          shortageCount: shortages.length,
          description: `ROP analysis across ${bom.length} BOM components`,
        },
        supplierScoring: {
          label: "MCDM Supplier Scoring Engine",
          status: "ACTIVE",
          description: "Weighted cost/speed/reliability scoring for supplier selection",
        },
        financePolicy: {
          label: "Finance Auto-Approval Policy Engine",
          status: pendingApprovalPOs.length > 0 ? "PENDING" : "CLEAR",
          pendingPOs: pendingApprovalPOs.length,
          description: "Rule-based auto-approval with configurable thresholds",
        },
        riskScoring: {
          label: "Predictive Risk Scoring",
          status: "LIVE",
          description: "5-factor composite risk score with anomaly detection",
        },
      },
      recentAutomationEvents: autoEvents.map(e => ({
        type: e.eventType,
        description: e.description,
        timestamp: e.createdAt.toISOString(),
      })),
      budgetSummary: budget ? {
        total: budget.totalBudget,
        allocated: budget.allocatedFunds,
        available: budget.availableFunds,
        utilizationPct: parseFloat(((budget.allocatedFunds / budget.totalBudget) * 100).toFixed(1)),
      } : null,
    });
  } catch (err) {
    logger.error(err, "Automation status error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

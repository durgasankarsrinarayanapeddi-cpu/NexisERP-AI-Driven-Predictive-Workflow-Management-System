import { Router } from "express";
import { db } from "@workspace/db";
import {
  workflowStateTable,
  forecastsTable,
  purchaseOrdersTable,
  materialsTable,
} from "@workspace/db/schema";
import { desc } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

async function buildSystemContext() {
  const states = await db.select().from(workflowStateTable).limit(1);
  const state = states[0];
  const forecasts = await db.select().from(forecastsTable).orderBy(desc(forecastsTable.createdAt)).limit(1);
  const forecast = forecasts[0];
  const pos = await db.select().from(purchaseOrdersTable).orderBy(desc(purchaseOrdersTable.createdAt)).limit(5);
  const mats = await db.select().from(materialsTable);

  return { state, forecast, pos, mats };
}

function generateExplanation(context: Awaited<ReturnType<typeof buildSystemContext>>, question: string) {
  const { state, forecast, mats } = context;
  const stage = state?.stage ?? "Awaiting Forecast";
  const target = state?.forecastTarget;
  const criticalMats = mats.filter(m => m.status === "critical").map(m => m.name);
  const lowMats = mats.filter(m => m.status === "low").map(m => m.name);

  const stageExplanations: Record<string, string> = {
    "Awaiting Forecast": "The system is waiting for the Sales Intelligence module to generate a demand forecast for the next planning cycle.",
    "Forecast Generated": `A demand forecast of ${target?.toLocaleString() ?? "N/A"} units has been generated${forecast ? ` using ${forecast.selectedModel} with ${forecast.modelAccuracy}% accuracy` : ""}. Awaiting approval to push to Production Planning.`,
    "Production Planning Active": `Production planning is underway for ${target?.toLocaleString() ?? "N/A"} units. Bill of Materials is being processed to determine material requirements.`,
    "Inventory Validation": "Inventory is being checked against material requirements to determine if production can proceed without additional procurement.",
    "Shortage Detected": `Material shortages detected: ${criticalMats.join(", ") || "multiple materials"}. Procurement requests have been raised to source the required materials.`,
    "Procurement Pending": "Purchase orders are being created with preferred suppliers. Awaiting Finance approval to release budget.",
    "PO Pending Approval": "Purchase orders have been submitted to Finance for budget approval. Awaiting CFO authorization.",
    "Budget Approved": "Finance has approved the purchase orders. Budget has been allocated. Materials are being ordered from suppliers.",
    "Awaiting Delivery": "Purchase orders are confirmed. System is tracking inbound shipments from suppliers.",
    "Ready for Production": "All materials have been received and verified. Production line is cleared to begin manufacturing.",
    "Production In Progress": `Active manufacturing run underway for ${target?.toLocaleString() ?? "N/A"} units. All production resources are engaged.`,
    "Production Completed": "Manufacturing run completed successfully. Finished goods inventory has been updated.",
    "Awaiting Actual Sales": "Production complete. System is awaiting actual sales data to close the feedback loop and retrain forecasting models.",
  };

  const summary = stageExplanations[stage] ?? `System is in the ${stage} stage of the enterprise workflow.`;

  let recommendation = "Continue monitoring system status and ensure all pending actions are addressed.";
  if (criticalMats.length > 0) recommendation = `Urgent: Prioritize procurement of ${criticalMats.join(", ")} — these are critically short.`;
  else if (lowMats.length > 0) recommendation = `Monitor inventory levels for ${lowMats.join(", ")} — these are running low.`;
  else if (stage === "Awaiting Forecast") recommendation = "Initiate the forecast engine in Sales Intelligence to begin the planning cycle.";
  else if (stage === "Forecast Generated") recommendation = "Review and approve the forecast in Sales Intelligence, then sync to Production Planning.";
  else if (stage === "PO Pending Approval") recommendation = "Finance team should review and approve pending purchase orders to unblock procurement.";

  const stageOrder = ["Awaiting Forecast", "Forecast Generated", "Production Planning Active", "Inventory Validation", "Shortage Detected", "Procurement Pending", "PO Pending Approval", "Budget Approved", "Awaiting Delivery", "Ready for Production", "Production In Progress", "Production Completed", "Awaiting Actual Sales"];
  const idx = stageOrder.indexOf(stage);
  const next = idx >= 0 && idx < stageOrder.length - 1 ? stageOrder[idx + 1] : "Cycle Complete";

  return {
    summary,
    recommendation,
    nextAction: `Advance to: ${next}`,
    detailedExplanation: `Current workflow stage is "${stage}". ${target ? `Forecast target: ${target.toLocaleString()} units. ` : ""}${criticalMats.length > 0 ? `Critical material shortages: ${criticalMats.join(", ")}. ` : ""}${lowMats.length > 0 ? `Low stock: ${lowMats.join(", ")}. ` : ""}System is operating with ${context.mats.length} tracked materials and ${context.pos.length} recent purchase orders.`,
  };
}

router.post("/llm/explain", async (req, res) => {
  try {
    const { question } = req.body;
    const context = await buildSystemContext();
    const explanation = generateExplanation(context, question);
    return res.json(explanation);
  } catch (err) {
    logger.error(err, "Get explanation error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/llm/summary", async (_req, res) => {
  try {
    const context = await buildSystemContext();
    const explanation = generateExplanation(context, "Give me an executive summary of the current ERP state.");
    return res.json(explanation);
  } catch (err) {
    logger.error(err, "Get LLM summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

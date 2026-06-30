import { Router } from "express";
import { db } from "@workspace/db";
import {
  productionPlansTable,
  bomItemsTable,
  materialsTable,
  finishedGoodsTable,
  inventoryMovementsTable,
  workflowStateTable,
  workflowEventsTable,
  employeesTable,
  procurementRequestsTable,
  notificationsTable,
  productWorkflowsTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

const PIPELINE_STAGES = [
  "Awaiting Forecast", "Forecast Generated", "Production Planning Active",
  "Inventory Validation", "Shortage Detected", "Procurement Pending",
  "PO Pending Approval", "Budget Approved", "Awaiting Delivery",
  "Ready for Production", "Production In Progress", "Production Completed", "Awaiting Actual Sales",
];

function stageIndex(stage: string) {
  return PIPELINE_STAGES.indexOf(stage);
}

function computeStatus(avail: number, required: number, safety: number): string {
  if (avail >= required) return "sufficient";
  if (avail >= safety) return "low";
  return "critical";
}

function serializePlan(p: typeof productionPlansTable.$inferSelect) {
  return {
    ...p,
    createdAt: p.createdAt.toISOString(),
    startedAt: p.startedAt?.toISOString() ?? null,
    completedAt: p.completedAt?.toISOString() ?? null,
  };
}

router.get("/production/plan", async (_req, res) => {
  try {
    const plans = await db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1);
    if (plans.length === 0) return res.json(null);
    return res.json(serializePlan(plans[0]));
  } catch (err) {
    logger.error(err, "Get production plan error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/production/runs", async (_req, res) => {
  try {
    const plans = await db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt));
    return res.json(plans.map(serializePlan));
  } catch (err) {
    logger.error(err, "Get production runs error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/production/plan", async (req, res) => {
  try {
    const { productName } = req.body ?? {};
    const states = await db.select().from(workflowStateTable).limit(1);
    const state = states[0];
    const currentStage = state?.stage ?? "Awaiting Forecast";

    // If no productName is provided, perform the standard stage check
    if (!productName) {
      const allowedStages = ["Forecast Generated", "Production Planning Active"];
      if (!allowedStages.includes(currentStage)) {
        const message = stageIndex(currentStage) < stageIndex("Forecast Generated")
          ? "Cannot generate production plan: Sales has not submitted a forecast yet. Complete the demand forecast in Sales Intelligence first."
          : `Production plan already generated for this cycle (stage: ${currentStage}). Reset the workflow to start a new cycle.`;
        return res.status(400).json({ error: message, currentStage, requiredStage: "Forecast Generated" });
      }
    }

    let target = state?.forecastTarget ?? 10000;
    let targetProductName = productName ?? "NexPhone X1";

    if (productName) {
      const matchingWorkflows = await db
        .select()
        .from(productWorkflowsTable)
        .where(eq(productWorkflowsTable.productName, productName))
        .orderBy(desc(productWorkflowsTable.completedAt))
        .limit(1);
      if (matchingWorkflows.length > 0) {
        target = matchingWorkflows[0].forecastedUnits;
      }
    }

    let bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, targetProductName));
    if (bom.length === 0) {
      // Fallback to NexPhone X1's BOM if the specific product doesn't have custom BOM items
      bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, "NexPhone X1"));
    }

    // Derive product name from BOM or fallback name
    const actualProductName = targetProductName;

    const inserted = await db.insert(productionPlansTable).values({
      productName: actualProductName,
      forecastTarget: target,
      status: "planning",
    }).returning();

    // Auto-run sufficiency check inline
    const materials = await db.select().from(materialsTable);
    const shortages: { materialName: string; shortage: number; unit: string; priority: string }[] = [];

    for (const item of bom) {
      const required = item.quantityPerUnit * target;
      const mat = materials.find(m => m.name === item.materialName);
      const avail = mat?.availableQuantity ?? 0;
      const shortage = Math.max(0, required - avail);

      if (shortage > 0) {
        const pct = shortage / required;
        shortages.push({
          materialName: item.materialName,
          shortage,
          unit: item.unit,
          priority: pct > 0.8 ? "critical" : pct > 0.5 ? "high" : pct > 0.2 ? "medium" : "low",
        });
        await db.update(materialsTable).set({
          requiredQuantity: required,
          status: computeStatus(avail, required, mat?.safetyStock ?? 0),
          lastUpdated: new Date(),
        }).where(eq(materialsTable.name, item.materialName));
      } else {
        await db.update(materialsTable).set({ requiredQuantity: required, status: "sufficient", lastUpdated: new Date() })
          .where(eq(materialsTable.name, item.materialName));
      }
    }

    if (state) {
      if (shortages.length > 0) {
        await db.update(workflowStateTable).set({
          productionStatus: "planning",
          stage: "Shortage Detected",
          inventoryStatus: "shortage",
          lastUpdated: new Date(),
        }).where(eq(workflowStateTable.id, state.id));

        for (const s of shortages) {
          await db.insert(procurementRequestsTable).values({
            material: s.materialName,
            requiredQuantity: s.shortage,
            unit: s.unit,
            priority: s.priority,
            status: "pending",
          }).onConflictDoNothing();
        }

        await db.insert(notificationsTable).values({
          toModule: "Supplier & Procurement",
          fromModule: "Production Planning",
          type: "warning",
          message: `${actualProductName} plan created for ${target.toLocaleString()} units: ${shortages.length} material shortage(s). Generate purchase orders to resolve.`,
        });
      } else {
        await db.update(workflowStateTable).set({
          productionStatus: "planning",
          stage: "Ready for Production",
          inventoryStatus: "sufficient",
          lastUpdated: new Date(),
        }).where(eq(workflowStateTable.id, state.id));
      }
    }

    await db.insert(workflowEventsTable).values({
      module: "Production Planning",
      eventType: "PLAN_GENERATED",
      description: `${actualProductName} production plan created — target ${target.toLocaleString()} units. ${shortages.length > 0 ? `${shortages.length} material shortage(s) detected, procurement requests raised.` : "All materials sufficient — ready for production."}`,
    });

    return res.json(serializePlan(inserted[0]));
  } catch (err) {
    logger.error(err, "Generate production plan error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/production/bom", async (_req, res) => {
  try {
    const bom = await db.select().from(bomItemsTable);
    return res.json(bom);
  } catch (err) {
    logger.error(err, "Get BOM error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/production/requirements", async (_req, res) => {
  try {
    const plans = await db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1);
    const plan = plans[0];

    let target = 10000;
    let productName = "NexPhone X1";

    if (plan) {
      target = plan.forecastTarget;
      productName = plan.productName;
    } else {
      const states = await db.select().from(workflowStateTable).limit(1);
      target = states[0]?.forecastTarget ?? 10000;
    }

    let bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, productName));
    if (bom.length === 0) {
      bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, "NexPhone X1"));
    }

    const materials = await db.select().from(materialsTable);

    const requirements = bom.map(item => {
      const required = item.quantityPerUnit * target;
      const mat = materials.find(m => m.name === item.materialName);
      const available = mat?.availableQuantity ?? 0;
      const shortage = Math.max(0, required - available);
      const status = shortage === 0 ? "sufficient" : shortage > required * 0.5 ? "critical" : "low";
      return {
        materialName: item.materialName,
        requiredQuantity: required,
        availableQuantity: available,
        shortage,
        unit: item.unit,
        status,
        readinessPct: Math.min(100, Math.round((available / required) * 100)),
      };
    });

    return res.json(requirements);
  } catch (err) {
    logger.error(err, "Get production requirements error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/production/start", async (_req, res) => {
  try {
    const plans = await db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1);
    if (plans.length === 0) return res.status(400).json({ error: "No production plan exists. Generate a plan first." });
    const plan = plans[0];

    const states = await db.select().from(workflowStateTable).limit(1);
    const state = states[0];
    const currentStage = state?.stage ?? "Awaiting Forecast";

    const hasWorkflow = plan.productName ? (await db.select().from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.productName, plan.productName))
      .limit(1)).length > 0 : false;

    // Stage gate: must be "Ready for Production" (bypassed if it's a queue product with an active workflow)
    if (!hasWorkflow && currentStage !== "Ready for Production") {
      const idx = stageIndex(currentStage);
      const readyIdx = stageIndex("Ready for Production");
      if (idx < readyIdx) {
        return res.status(400).json({
          error: `Cannot start production: workflow is at "${currentStage}". Complete all upstream gates first.`,
          currentStage,
          requiredStage: "Ready for Production",
          hint: `${idx < stageIndex("Shortage Detected") ? "Resolve material shortages and procurement first." : idx < stageIndex("Budget Approved") ? "Wait for Finance budget approval." : idx < stageIndex("Awaiting Delivery") ? "Confirm supplier deliveries first." : "Unexpected state."}`,
        });
      }
      if (currentStage === "Production In Progress") {
        return res.status(400).json({ error: "Production is already in progress.", currentStage });
      }
      if (currentStage === "Production Completed") {
        return res.status(400).json({ error: "This production run is already completed.", currentStage });
      }
    }

    // Hard gate: verify inventory is actually sufficient
    let bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, plan.productName));
    if (bom.length === 0) {
      bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, "NexPhone X1"));
    }

    const materials = await db.select().from(materialsTable);
    const target = plan.forecastTarget;
    const shortages = bom.filter(item => {
      const required = item.quantityPerUnit * target;
      const mat = materials.find(m => m.name === item.materialName);
      return (mat?.availableQuantity ?? 0) < required;
    });

    if (shortages.length > 0) {
      return res.status(400).json({
        error: `Cannot start production: ${shortages.length} material shortage(s) unresolved.`,
        shortages: shortages.map(s => s.materialName),
        hint: "Confirm all supplier deliveries to resolve shortages before starting.",
      });
    }

    // Hard gate: workforce must be allocated
    const employees = await db.select().from(employeesTable);
    const assignedWorkers = employees.filter(e => e.availability === "assigned" && e.department === "Production");
    if (assignedWorkers.length === 0) {
      return res.status(400).json({
        error: "Cannot start production: No production workforce allocated.",
        hint: "Go to HR and allocate production staff first.",
      });
    }

    const updated = await db.update(productionPlansTable)
      .set({ status: "in_progress", startedAt: new Date() })
      .where(eq(productionPlansTable.id, plan.id))
      .returning();

    const productName = plan.productName;

    if (state) {
      await db.update(workflowStateTable).set({
        stage: "Production In Progress",
        productionStatus: "in_progress",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, state.id));
    }

    await db.insert(workflowEventsTable).values({
      module: "Production Planning",
      eventType: "PRODUCTION_STARTED",
      description: `${productName} production run PRD-${plan.id} started — ${target.toLocaleString()} units target, ${assignedWorkers.length} workers on floor`,
    });

    return res.json(serializePlan(updated[0]));
  } catch (err) {
    logger.error(err, "Start production error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/production/complete", async (req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    const state = states[0];
    const currentStage = state?.stage ?? "Awaiting Forecast";

    const plans = await db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1);
    if (plans.length === 0) return res.status(400).json({ error: "No production plan" });
    const plan = plans[0];

    if (plan.status !== "in_progress") {
      return res.status(400).json({
        error: `Cannot complete production: plan PRD-${plan.id} is "${plan.status}", not in progress.`,
        hint: "Start the production run before logging yield.",
      });
    }

    // Sync global workflow stage when completing an active run
    if (state && currentStage !== "Production In Progress" && currentStage !== "Production Completed") {
      await db.update(workflowStateTable).set({
        stage: "Production In Progress",
        productionStatus: "in_progress",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, state.id));
    }

    const { actualUnits, scrapUnits = 0, notes = "" } = req.body ?? {};
    const target = plan.forecastTarget;
    const finalActual = actualUnits ?? target;
    const unitsProduced = Math.max(0, finalActual);
    const yieldPercent = target > 0 ? Math.round(((finalActual - scrapUnits) / target) * 1000) / 10 : 0;
    const goodUnits = Math.max(0, finalActual - scrapUnits);

    const updated = await db.update(productionPlansTable)
      .set({ status: "completed", completedAt: new Date(), actualUnits: finalActual, scrapUnits, yieldPercent, notes })
      .where(eq(productionPlansTable.id, plan.id))
      .returning();

    // Auto-reconcile: deduct consumed materials
    let bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, plan.productName));
    if (bom.length === 0) {
      bom = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, "NexPhone X1"));
    }
    const productName = plan.productName;

    for (const item of bom) {
      const consumed = item.quantityPerUnit * unitsProduced;
      const mats = await db.select().from(materialsTable).where(eq(materialsTable.name, item.materialName)).limit(1);
      if (mats.length > 0) {
        const newQty = Math.max(0, mats[0].availableQuantity - consumed);
        const remainingRequired = Math.max(0, item.quantityPerUnit * target - consumed);
        const newStatus = computeStatus(newQty, remainingRequired || item.quantityPerUnit * target, mats[0].safetyStock);
        await db.update(materialsTable).set({
          availableQuantity: newQty,
          requiredQuantity: remainingRequired,
          status: newStatus,
          lastUpdated: new Date(),
        }).where(eq(materialsTable.id, mats[0].id));
        await db.insert(inventoryMovementsTable).values({
          type: "consumption",
          materialName: item.materialName,
          quantity: consumed,
          description: `Consumed for ${productName} PRD-${plan.id}: ${consumed.toLocaleString()} ${item.unit} (${unitsProduced.toLocaleString()} units produced)`,
        });
      }
    }

    // Update finished goods
    if (goodUnits > 0) {
      const goods = await db.select().from(finishedGoodsTable).limit(1);
      if (goods.length > 0) {
        await db.update(finishedGoodsTable)
          .set({ quantity: goods[0].quantity + goodUnits })
          .where(eq(finishedGoodsTable.id, goods[0].id));
      }
    }

    // Release production workers
    await db.update(employeesTable)
      .set({ availability: "available" })
      .where(eq(employeesTable.availability, "assigned"));

    // Advance workflow
    if (state) {
      await db.update(workflowStateTable).set({
        stage: "Production Completed",
        productionStatus: "completed",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, state.id));
    }

    await db.insert(workflowEventsTable).values({
      module: "Production Planning",
      eventType: "PRODUCTION_COMPLETED",
      description: `${productName} PRD-${plan.id} completed — ${finalActual.toLocaleString()} produced, ${scrapUnits} scrapped, yield ${yieldPercent}%. Inventory auto-reconciled. Workers released.`,
    });

    await db.insert(notificationsTable).values({
      toModule: "Sales Intelligence",
      fromModule: "Production Planning",
      type: "completion",
      message: `${productName} production run PRD-${plan.id} completed. ${goodUnits.toLocaleString()} good units ready. Submit actual sales to close the cycle.`,
    });

    // Mark product workflow as manufactured so it leaves the Ready for Production queue
    const matchingWorkflows = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.productName, plan.productName))
      .orderBy(desc(productWorkflowsTable.completedAt));

    const workflowToUpdate = matchingWorkflows.find(
      (wf) =>
        !wf.isCancelled &&
        !wf.produced &&
        wf.status === "completed" &&
        (wf.stage === "production_completed" || wf.completedAt != null)
    );

    if (workflowToUpdate) {
      await db
        .update(productWorkflowsTable)
        .set({
          produced: true,
          status: "production_done",
          lastUpdated: new Date(),
        })
        .where(eq(productWorkflowsTable.id, workflowToUpdate.id));
    } else {
      logger.warn(
        { productName: plan.productName, matchingCount: matchingWorkflows.length },
        "No eligible product workflow found to mark as produced after completion"
      );
    }

    return res.json(serializePlan(updated[0]));
  } catch (err) {
    logger.error(err, "Complete production error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/production/summary", async (_req, res) => {
  try {
    const plans = await db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1);
    const states = await db.select().from(workflowStateTable).limit(1);
    const target = states[0]?.forecastTarget ?? null;
    const plan = plans[0];

    if (!plan) {
      const bom = await db.select().from(bomItemsTable).limit(1);
      const productName = bom[0]?.productName ?? "NexPhone X1";
      return res.json({ status: "idle", forecastTarget: target, productName, materialsReady: 0, blockedMaterials: 0, completionPercent: 0 });
    }

    let bomAll = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, plan.productName));
    if (bomAll.length === 0) {
      bomAll = await db.select().from(bomItemsTable).where(eq(bomItemsTable.productName, "NexPhone X1"));
    }

    const materials = await db.select().from(materialsTable);
    let ready = 0, blocked = 0;
    for (const item of bomAll) {
      const mat = materials.find(m => m.name === item.materialName);
      const required = item.quantityPerUnit * plan.forecastTarget;
      if ((mat?.availableQuantity ?? 0) >= required) ready++; else blocked++;
    }

    const statusMap: Record<string, number> = { idle: 0, planning: 20, materials_check: 40, ready: 60, in_progress: 80, completed: 100 };
    return res.json({
      status: plan.status,
      forecastTarget: plan.forecastTarget,
      productName: plan.productName,
      materialsReady: ready,
      blockedMaterials: blocked,
      completionPercent: statusMap[plan.status] ?? 0,
    });
  } catch (err) {
    logger.error(err, "Get production summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

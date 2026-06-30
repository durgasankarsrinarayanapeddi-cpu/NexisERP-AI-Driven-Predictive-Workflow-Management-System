import { Router } from "express";
import { db } from "@workspace/db";
import {
  materialsTable,
  finishedGoodsTable,
  inventoryMovementsTable,
  bomItemsTable,
  workflowStateTable,
  workflowEventsTable,
  procurementRequestsTable,
  notificationsTable,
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

function stageIndex(s: string) { return PIPELINE_STAGES.indexOf(s); }

function computeStatus(avail: number, required: number, safety: number): string {
  if (avail >= required) return "sufficient";
  if (avail >= safety) return "low";
  if (avail > 0) return "critical";
  return "critical";
}

router.get("/inventory/materials", async (_req, res) => {
  try {
    const materials = await db.select().from(materialsTable);
    return res.json(materials.map(m => ({
      ...m,
      shortage: Math.max(0, m.requiredQuantity - m.availableQuantity),
      lastUpdated: m.lastUpdated.toISOString(),
    })));
  } catch (err) {
    logger.error(err, "Get materials error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/inventory/finished-goods", async (_req, res) => {
  try {
    const goods = await db.select().from(finishedGoodsTable);
    return res.json(goods);
  } catch (err) {
    logger.error(err, "Get finished goods error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/inventory/gaps", async (_req, res) => {
  try {
    const materials = await db.select().from(materialsTable);
    const gaps = materials
      .filter(m => m.availableQuantity < m.requiredQuantity)
      .map(m => {
        const shortage = m.requiredQuantity - m.availableQuantity;
        const pct = shortage / m.requiredQuantity;
        const priority = pct > 0.8 ? "critical" : pct > 0.5 ? "high" : pct > 0.2 ? "medium" : "low";
        return { materialName: m.name, shortage, unit: m.unit, priority };
      })
      .sort((a, b) => ["critical", "high", "medium", "low"].indexOf(a.priority) - ["critical", "high", "medium", "low"].indexOf(b.priority));
    return res.json(gaps);
  } catch (err) {
    logger.error(err, "Get inventory gaps error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/inventory/projection", async (_req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    const target = states[0]?.forecastTarget ?? 0;
    const bom = await db.select().from(bomItemsTable);
    const materials = await db.select().from(materialsTable);

    const projection = bom.map(item => {
      const mat = materials.find(m => m.name === item.materialName);
      const currentStock = mat?.availableQuantity ?? 0;
      const requiredForProduction = item.quantityPerUnit * target;
      const projectedRemaining = Math.max(0, currentStock - requiredForProduction);
      const safety = mat?.safetyStock ?? 0;
      const projectedStatus = projectedRemaining >= safety ? "sufficient" : projectedRemaining > 0 ? "low" : "depleted";
      return {
        materialName: item.materialName,
        unit: item.unit,
        currentStock,
        requiredForProduction,
        projectedRemaining,
        projectedStatus,
      };
    });

    return res.json(projection);
  } catch (err) {
    logger.error(err, "Get stock projection error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/inventory/check-sufficiency", async (_req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    const state = states[0];
    const currentStage = state?.stage ?? "Awaiting Forecast";

    // Stage gate: must be at Production Planning Active
    const allowedStages = ["Production Planning Active", "Shortage Detected", "Inventory Validation"];
    if (!allowedStages.includes(currentStage)) {
      const idx = stageIndex(currentStage);
      const requiredIdx = stageIndex("Production Planning Active");
      if (idx < requiredIdx) {
        return res.status(400).json({
          error: `Cannot check inventory: workflow is at "${currentStage}". Production Planning must generate a plan first.`,
          currentStage,
          requiredStage: "Production Planning Active",
        });
      }
      if (idx > stageIndex("Inventory Validation")) {
        return res.status(400).json({
          error: `Inventory check already completed for this cycle (stage: ${currentStage}).`,
          currentStage,
        });
      }
    }

    const target = state?.forecastTarget ?? 10000;
    const bom = await db.select().from(bomItemsTable);
    const materials = await db.select().from(materialsTable);
    const productName = bom[0]?.productName ?? "NexPhone X1";

    const shortages: { materialName: string; shortage: number; unit: string; priority: string }[] = [];
    let ready = 0;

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
        ready++;
        await db.update(materialsTable).set({ requiredQuantity: required, status: "sufficient", lastUpdated: new Date() })
          .where(eq(materialsTable.name, item.materialName));
      }
    }

    if (state) {
      if (shortages.length > 0) {
        await db.update(workflowStateTable).set({ stage: "Shortage Detected", inventoryStatus: "shortage", lastUpdated: new Date() })
          .where(eq(workflowStateTable.id, state.id));

        // Cancel any stale pending requests that are no longer short, and
        // cancel requests for materials that ARE still short so we re-insert
        // with accurate quantities for this cycle (no duplicates).
        await db.update(procurementRequestsTable)
          .set({ status: "cancelled" })
          .where(eq(procurementRequestsTable.status, "pending"));

        // Insert fresh requests ONLY for materials that are actually short
        for (const s of shortages) {
          await db.insert(procurementRequestsTable).values({
            material: s.materialName,
            requiredQuantity: s.shortage,
            unit: s.unit,
            priority: s.priority,
            status: "pending",
          });
        }
        await db.insert(notificationsTable).values({
          toModule: "Supplier & Procurement",
          fromModule: "Inventory Management",
          type: "warning",
          message: `${shortages.length} material shortage(s) detected for ${productName}. Generate purchase orders to resolve.`,
        });
      } else {
        // No shortages — cancel any stale pending procurement requests from a prior cycle
        await db.update(procurementRequestsTable)
          .set({ status: "cancelled" })
          .where(eq(procurementRequestsTable.status, "pending"));
        await db.update(workflowStateTable).set({ stage: "Ready for Production", inventoryStatus: "sufficient", lastUpdated: new Date() })
          .where(eq(workflowStateTable.id, state.id));
      }
    }

    await db.insert(workflowEventsTable).values({
      module: "Inventory Management",
      eventType: shortages.length > 0 ? "SHORTAGE_DETECTED" : "INVENTORY_SUFFICIENT",
      description: shortages.length > 0
        ? `${shortages.length} shortage(s) for ${productName} — procurement requests raised automatically`
        : `All materials sufficient for ${productName} ${target.toLocaleString()} unit run — production cleared`,
    });

    return res.json({ isReady: shortages.length === 0, shortages, readyMaterials: ready, totalMaterials: bom.length });
  } catch (err) {
    logger.error(err, "Check sufficiency error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/inventory/receive-materials", async (req, res) => {
  try {
    const { materialName, quantity, supplierId } = req.body;
    const mats = await db.select().from(materialsTable).where(eq(materialsTable.name, materialName)).limit(1);
    if (mats.length === 0) return res.status(404).json({ error: "Material not found" });

    const mat = mats[0];
    const newQty = mat.availableQuantity + quantity;
    const newStatus = computeStatus(newQty, mat.requiredQuantity, mat.safetyStock);

    await db.update(materialsTable).set({ availableQuantity: newQty, status: newStatus, lastUpdated: new Date() })
      .where(eq(materialsTable.id, mat.id));
    await db.insert(inventoryMovementsTable).values({
      type: "receipt",
      materialName,
      quantity,
      description: `Received ${quantity.toLocaleString()} ${mat.unit} of ${materialName}${supplierId ? ` from supplier #${supplierId}` : ""}`,
    });

    // Check if all shortages now resolved
    const bom = await db.select().from(bomItemsTable);
    const states = await db.select().from(workflowStateTable).limit(1);
    const target = states[0]?.forecastTarget ?? 10000;
    const allMats = await db.select().from(materialsTable);

    const remainingShortages = bom.filter(item => {
      const req = item.quantityPerUnit * target;
      const m = allMats.find(x => x.name === item.materialName);
      return (m?.availableQuantity ?? 0) < req;
    });

    if (remainingShortages.length === 0 && states[0]) {
      await db.update(workflowStateTable).set({ stage: "Ready for Production", inventoryStatus: "sufficient", lastUpdated: new Date() })
        .where(eq(workflowStateTable.id, states[0].id));
      await db.insert(workflowEventsTable).values({
        module: "Inventory Management",
        eventType: "INVENTORY_SUFFICIENT",
        description: `All shortages resolved after receiving ${materialName}. Production is cleared.`,
      });
    }

    return res.json({ isReady: remainingShortages.length === 0, shortages: [], readyMaterials: bom.length - remainingShortages.length, totalMaterials: bom.length });
  } catch (err) {
    logger.error(err, "Receive materials error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/inventory/reconcile", async (_req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    const target = states[0]?.forecastTarget ?? 0;
    const bom = await db.select().from(bomItemsTable);

    for (const item of bom) {
      const consumed = item.quantityPerUnit * target;
      const mats = await db.select().from(materialsTable).where(eq(materialsTable.name, item.materialName)).limit(1);
      if (mats.length > 0) {
        const newQty = Math.max(0, mats[0].availableQuantity - consumed);
        await db.update(materialsTable).set({ availableQuantity: newQty, status: "sufficient", lastUpdated: new Date() })
          .where(eq(materialsTable.id, mats[0].id));
        await db.insert(inventoryMovementsTable).values({
          type: "consumption",
          materialName: item.materialName,
          quantity: consumed,
          description: `Consumed ${consumed} ${item.unit} for production run`,
        });
      }
    }

    await db.insert(workflowEventsTable).values({
      module: "Inventory Management",
      eventType: "INVENTORY_RECONCILED",
      description: "Inventory reconciled post-production",
    });

    return res.json({ success: true });
  } catch (err) {
    logger.error(err, "Reconcile inventory error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/inventory/movements", async (_req, res) => {
  try {
    const movements = await db.select().from(inventoryMovementsTable).orderBy(desc(inventoryMovementsTable.createdAt)).limit(100);
    return res.json(movements.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })));
  } catch (err) {
    logger.error(err, "Get movements error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/inventory/summary", async (_req, res) => {
  try {
    const materials = await db.select().from(materialsTable);
    const goods = await db.select().from(finishedGoodsTable);
    const movements = await db.select().from(inventoryMovementsTable).orderBy(desc(inventoryMovementsTable.createdAt)).limit(1);

    const low = materials.filter(m => m.status === "low").length;
    const critical = materials.filter(m => m.status === "critical").length;
    const readyCount = materials.filter(m => m.status === "sufficient").length;
    const readiness = critical > 0 ? "blocked" : low > 0 ? "partial" : "ready";
    const score = Math.round((readyCount / Math.max(materials.length, 1)) * 100);

    return res.json({
      totalRawMaterials: materials.length,
      totalFinishedGoods: goods.reduce((s, g) => s + g.quantity, 0),
      lowStockItems: low,
      criticalShortages: critical,
      productionReadiness: readiness,
      lastMovement: movements.length > 0 ? movements[0].createdAt.toISOString() : "No movements yet",
      stockHealthScore: score,
    });
  } catch (err) {
    logger.error(err, "Get inventory summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

import { db } from "@workspace/db";
import {
  productWorkflowsTable,
  productWorkflowEventsTable,
  productWorkflowApprovalsTable,
  materialsTable,
  bomItemsTable,
  purchaseOrdersTable,
  suppliersTable,
  budgetTable,
  notificationsTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { broadcastWorkflowUpdate, broadcastApprovalRequest, broadcastNotification } from "./sse";
import { logger } from "./logger";

const WORKFLOW_STAGES = [
  "forecast_ready",
  "forecast_approved",
  "production_planning",
  "inventory_check",
  "procurement_needed",
  "po_created",
  "finance_approval",
  "budget_approved",
  "awaiting_delivery",
  "materials_received",
  "production_started",
  "production_completed",
] as const;

async function logEvent(workflowId: number, stage: string, eventType: string, description: string, performedBy = "system") {
  await db.insert(productWorkflowEventsTable).values({ workflowId, stage, eventType, description, performedBy });
}

async function addDbNotification(fromModule: string, toModule: string, type: string, message: string) {
  await db.insert(notificationsTable).values({ fromModule, toModule, type, message });
}

async function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function advanceWorkflow(workflowId: number) {
  try {
    const rows = await db.select().from(productWorkflowsTable).where(eq(productWorkflowsTable.id, workflowId)).limit(1);
    if (!rows.length) return;
    const wf = rows[0];
    if (wf.isCancelled || wf.isPaused) return;

    if (wf.stage === "forecast_ready" && wf.status === "awaiting_approval") {
      // Approval gate — request admin approval
      await db.insert(productWorkflowApprovalsTable).values({
        workflowId,
        stage: "forecast_ready",
        type: "forecast_approval",
        status: "pending",
      });
      broadcastApprovalRequest(workflowId, wf.productName, "forecast_ready", "forecast_approval",
        `Forecast of ${wf.forecastedUnits.toLocaleString()} units for ${wf.productName} (strategy: ${wf.forecastStrategy}) awaiting admin approval`);
      await addDbNotification("Sales Intelligence", "admin", "approval",
        `Forecast approval needed for ${wf.productName}: ${wf.forecastedUnits.toLocaleString()} units`);
      broadcastNotification({ fromModule: "Sales Intelligence", toModule: "admin", type: "approval_request",
        message: `Forecast approval required for ${wf.productName}`, workflowId, productName: wf.productName });
      return;
    }

    if (wf.stage === "forecast_approved") {
      // Auto: move to production planning
      await autoAdvanceThroughProductionAndProcurement(wf);
    }
  } catch (err) {
    logger.error(err, `Error advancing workflow ${workflowId}`);
  }
}

async function autoAdvanceThroughProductionAndProcurement(wf: typeof productWorkflowsTable.$inferSelect) {
  const id = wf.id;

  // Stage: production_planning
  await db.update(productWorkflowsTable).set({ stage: "production_planning", status: "in_progress", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, id));
  await logEvent(id, "production_planning", "AUTO_ADVANCE", `Production planning initiated for ${wf.forecastedUnits.toLocaleString()} units`);
  broadcastWorkflowUpdate(id, wf.productName, "production_planning", "in_progress", "AI Engine: Calculating material requirements from BOM");
  broadcastNotification({ fromModule: "Orchestrator", toModule: "Production", type: "automation", message: `Production plan initiated for ${wf.productName}`, workflowId: id, productName: wf.productName });
  await addDbNotification("Orchestrator", "Production", "info", `Production plan initiated for ${wf.productName}`);
  await delay(1500);

  // Stage: inventory_check
  await db.update(productWorkflowsTable).set({ stage: "inventory_check", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, id));
  await logEvent(id, "inventory_check", "AUTO_ADVANCE", "AI Engine: Checking inventory against material requirements");
  broadcastWorkflowUpdate(id, wf.productName, "inventory_check", "in_progress", "AI Engine: Auditing raw material stocks");
  broadcastNotification({ fromModule: "Orchestrator", toModule: "Inventory", type: "automation", message: `Inventory check started for ${wf.productName}`, workflowId: id, productName: wf.productName });
  await delay(1500);

  // Check actual inventory sufficiency against BOM
  const bom = await db.select().from(bomItemsTable);
  const materials = await db.select().from(materialsTable);
  const shortages: { materialName: string; needed: number; available: number; unit: string }[] = [];

  for (const item of bom) {
    const needed = item.quantityPerUnit * wf.forecastedUnits;
    const mat = materials.find(m => m.name === item.materialName);
    const avail = mat?.availableQuantity ?? 0;
    if (avail < needed) {
      shortages.push({ materialName: item.materialName, needed, available: avail, unit: item.unit });
    }
  }

  if (shortages.length > 0) {
    await db.update(productWorkflowsTable).set({ stage: "procurement_needed", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, id));
    await logEvent(id, "inventory_check", "SHORTAGE_DETECTED", `${shortages.length} material shortages detected. Procurement required.`);
    broadcastWorkflowUpdate(id, wf.productName, "procurement_needed", "in_progress", `AI Engine: ${shortages.length} shortages detected — auto-sourcing suppliers`);
    broadcastNotification({ fromModule: "Inventory", toModule: "Procurement", type: "warning", message: `Shortages detected for ${wf.productName} — procurement auto-triggered`, workflowId: id, productName: wf.productName });
    await addDbNotification("Inventory", "Procurement", "warning", `${shortages.length} material shortages for ${wf.productName}`);
    await delay(2000);

    // Auto-create purchase orders for shortages
    const createdPOs: string[] = [];
    for (const shortage of shortages) {
      const suppliers = await db.select().from(suppliersTable).where(eq(suppliersTable.material, shortage.materialName)).limit(1);
      if (suppliers.length > 0) {
        const supplier = suppliers[0];
        const qty = shortage.needed - shortage.available;
        const total = supplier.unitCost * qty;
        const poNumber = `PO-${id}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
        await db.insert(purchaseOrdersTable).values({
          poNumber, supplierId: supplier.id, supplierName: supplier.name,
          material: shortage.materialName, quantity: qty, unitCost: supplier.unitCost,
          totalCost: total, leadTimeDays: supplier.leadTimeDays, status: "pending_approval",
        });
        createdPOs.push(poNumber);
      }
    }

    await db.update(productWorkflowsTable).set({ stage: "po_created", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, id));
    await logEvent(id, "po_created", "AUTO_ADVANCE", `${createdPOs.length} purchase orders auto-generated: ${createdPOs.join(", ")}`);
    broadcastWorkflowUpdate(id, wf.productName, "po_created", "in_progress", `AI Engine: ${createdPOs.length} POs auto-created from preferred suppliers`);
    await delay(1500);

    // Finance approval gate
    const totalCost = (await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.status, "pending_approval"))).reduce((s, p) => s + p.totalCost, 0);
    await db.update(productWorkflowsTable).set({ stage: "finance_approval", status: "awaiting_approval", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, id));
    await db.insert(productWorkflowApprovalsTable).values({
      workflowId: id, stage: "finance_approval", type: "budget_approval", status: "pending",
    });
    await logEvent(id, "finance_approval", "APPROVAL_GATE", `Finance approval requested for procurement — estimated cost $${totalCost.toLocaleString()}`);
    broadcastApprovalRequest(id, wf.productName, "finance_approval", "budget_approval",
      `Budget approval required for ${wf.productName} procurement — $${totalCost.toLocaleString()}`);
    broadcastNotification({ fromModule: "Procurement", toModule: "Finance", type: "approval_request",
      message: `Finance approval needed for ${wf.productName} POs — $${totalCost.toLocaleString()}`, workflowId: id, productName: wf.productName });
    await addDbNotification("Procurement", "Finance", "approval", `Budget approval needed for ${wf.productName} — $${totalCost.toLocaleString()}`);
    return;
  }

  // No shortages — go directly to production
  await continueToProduction(id, wf.productName, wf.forecastedUnits);
}

export async function continueToProduction(workflowId: number, productName: string, units: number) {
  await db.update(productWorkflowsTable).set({ stage: "awaiting_delivery", status: "in_progress", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, workflowId));
  await logEvent(workflowId, "awaiting_delivery", "AUTO_ADVANCE", "Materials confirmed — simulating supplier delivery timeline");
  broadcastWorkflowUpdate(workflowId, productName, "awaiting_delivery", "in_progress", "AI Engine: Coordinating supplier delivery schedules");
  broadcastNotification({ fromModule: "Finance", toModule: "Supplier", type: "automation", message: `Budget approved — delivery coordination started for ${productName}`, workflowId, productName });
  await delay(3000);

  await db.update(productWorkflowsTable).set({ stage: "materials_received", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, workflowId));
  await logEvent(workflowId, "materials_received", "AUTO_ADVANCE", "All materials received and quality-checked");
  broadcastWorkflowUpdate(workflowId, productName, "materials_received", "in_progress", "AI Engine: Materials received & QC passed");
  await addDbNotification("Supplier", "Production", "completion", `All materials for ${productName} received`);
  await delay(2000);

  await db.update(productWorkflowsTable).set({ stage: "production_started", lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, workflowId));
  await logEvent(workflowId, "production_started", "AUTO_ADVANCE", `Manufacturing initiated for ${units.toLocaleString()} units`);
  broadcastWorkflowUpdate(workflowId, productName, "production_started", "in_progress", `AI Engine: Manufacturing ${units.toLocaleString()} units`);
  broadcastNotification({ fromModule: "Production", toModule: "all", type: "automation", message: `Production started for ${productName} — ${units.toLocaleString()} units`, workflowId, productName });
  await delay(4000);

  await db.update(productWorkflowsTable).set({ stage: "production_completed", status: "completed", completedAt: new Date(), lastUpdated: new Date() }).where(eq(productWorkflowsTable.id, workflowId));
  await logEvent(workflowId, "production_completed", "COMPLETED", `Production complete — ${units.toLocaleString()} units of ${productName} manufactured`);
  broadcastWorkflowUpdate(workflowId, productName, "production_completed", "completed", `COMPLETED: ${units.toLocaleString()} units manufactured`);
  broadcastNotification({ fromModule: "Production", toModule: "all", type: "completion", message: `Production COMPLETED for ${productName}: ${units.toLocaleString()} units ready`, workflowId, productName });
  await addDbNotification("Production", "Orchestrator", "completion", `Production complete for ${productName} — ${units.toLocaleString()} units`);
}

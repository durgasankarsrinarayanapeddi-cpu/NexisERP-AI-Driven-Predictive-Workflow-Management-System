import { Router } from "express";
import { db } from "@workspace/db";
import {
  workflowStateTable,
  workflowEventsTable,
  notificationsTable,
  approvalsTable,
  bomItemsTable,
  materialsTable,
  purchaseOrdersTable,
  productionPlansTable,
  forecastsTable,
  forecastModelsTable,
  procurementRequestsTable,
  budgetTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

const PIPELINE_STAGES = [
  "Awaiting Forecast",
  "Forecast Generated",
  "Production Planning Active",
  "Inventory Validation",
  "Shortage Detected",
  "Procurement Pending",
  "PO Pending Approval",
  "Budget Approved",
  "Awaiting Delivery",
  "Ready for Production",
  "Production In Progress",
  "Production Completed",
  "Awaiting Actual Sales",
];

const STAGE_OWNERSHIP: Record<string, { module: string; action: string }> = {
  "Awaiting Forecast": { module: "Sales Intelligence", action: "Submit demand forecast to advance" },
  "Forecast Generated": { module: "Production Planning", action: "Generate production plan from forecast" },
  "Production Planning Active": { module: "Inventory Management", action: "Run inventory sufficiency check" },
  "Inventory Validation": { module: "Inventory Management", action: "All materials sufficient — advance to production" },
  "Shortage Detected": { module: "Supplier & Procurement", action: "Auto-generate purchase orders for all shortages" },
  "Procurement Pending": { module: "Supplier & Procurement", action: "Submit purchase orders to Finance for approval" },
  "PO Pending Approval": { module: "Finance", action: "Review and approve procurement budget" },
  "Budget Approved": { module: "Supplier & Procurement", action: "Suppliers notified — awaiting shipment" },
  "Awaiting Delivery": { module: "Supplier & Procurement", action: "Confirm delivery receipt from suppliers" },
  "Ready for Production": { module: "Production Planning", action: "Allocate workforce (HR) then start production run" },
  "Production In Progress": { module: "Production Planning", action: "Complete production run and log yield" },
  "Production Completed": { module: "Sales Intelligence", action: "Submit actual sales data to close cycle" },
  "Awaiting Actual Sales": { module: "Sales Intelligence", action: "Record actual units sold to complete cycle" },
};

async function getOrCreateState() {
  const states = await db.select().from(workflowStateTable).limit(1);
  if (states.length > 0) return states[0];
  const inserted = await db.insert(workflowStateTable).values({}).returning();
  return inserted[0];
}

async function getProductName(): Promise<string> {
  const bom = await db.select().from(bomItemsTable).limit(1);
  return bom[0]?.productName ?? "NexPhone X1";
}

function serializeState(state: typeof workflowStateTable.$inferSelect, productName: string) {
  return {
    ...state,
    productName,
    lastUpdated: state.lastUpdated.toISOString(),
  };
}

router.get("/orchestrator/state", async (_req, res) => {
  try {
    const [state, productName] = await Promise.all([getOrCreateState(), getProductName()]);
    return res.json(serializeState(state, productName));
  } catch (err) {
    logger.error(err, "Get workflow state error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/orchestrator/state", async (req, res) => {
  try {
    const state = await getOrCreateState();
    const update: Record<string, unknown> = { lastUpdated: new Date() };
    if (req.body.stage !== undefined) update.stage = req.body.stage;
    if (req.body.forecastTarget !== undefined) update.forecastTarget = req.body.forecastTarget;
    if (req.body.forecastApproved !== undefined) update.forecastApproved = req.body.forecastApproved;
    if (req.body.productionStatus !== undefined) update.productionStatus = req.body.productionStatus;
    if (req.body.procurementStatus !== undefined) update.procurementStatus = req.body.procurementStatus;
    if (req.body.financeStatus !== undefined) update.financeStatus = req.body.financeStatus;
    if (req.body.inventoryStatus !== undefined) update.inventoryStatus = req.body.inventoryStatus;
    if (req.body.isPaused !== undefined) update.isPaused = req.body.isPaused;
    const updated = await db.update(workflowStateTable).set(update).where(eq(workflowStateTable.id, state.id)).returning();
    const s = updated[0];
    const productName = await getProductName();
    return res.json(serializeState(s, productName));
  } catch (err) {
    logger.error(err, "Update workflow state error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// Rich per-stage pipeline narrative endpoint
router.get("/orchestrator/pipeline-context", async (_req, res) => {
  try {
    const [state, bom, materials, allPOs, plans, events, forecasts, budgets] = await Promise.all([
      getOrCreateState(),
      db.select().from(bomItemsTable),
      db.select().from(materialsTable),
      db.select().from(purchaseOrdersTable).orderBy(purchaseOrdersTable.createdAt),
      db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1),
      db.select().from(workflowEventsTable).orderBy(workflowEventsTable.createdAt),
      db.select().from(forecastsTable).orderBy(desc(forecastsTable.createdAt)).limit(1),
      db.select().from(budgetTable).limit(1),
    ]);

    const productName = bom[0]?.productName ?? "NexPhone X1";
    const target = state.forecastTarget ?? 0;
    const currentIdx = PIPELINE_STAGES.indexOf(state.stage);
    const plan = plans[0];
    const forecast = forecasts[0];
    const budget = budgets[0];

    // Map event types to stage timestamps
    const eventByType: Record<string, typeof workflowEventsTable.$inferSelect> = {};
    for (const e of events) {
      if (!eventByType[e.eventType]) eventByType[e.eventType] = e;
    }

    // Shortages from materials
    const shortages = bom.map(item => {
      const mat = materials.find(m => m.name === item.materialName);
      const avail = mat?.availableQuantity ?? 0;
      const req = item.quantityPerUnit * target;
      const deficit = Math.max(0, req - avail);
      return { material: item.materialName, available: avail, required: req, deficit, unit: item.unit };
    }).filter(s => s.deficit > 0);

    // All shortages (including now-resolved from POs)
    const allShortageRequests = await db.select().from(procurementRequestsTable);

    // PO groups
    const pendingApprovalPOs = allPOs.filter(p => p.status === "pending_approval");
    const approvedPOs = allPOs.filter(p => ["approved", "delivered"].includes(p.status));
    const deliveredPOs = allPOs.filter(p => p.status === "delivered");
    const inTransitPOs = allPOs.filter(p => p.status === "approved");

    function fmt(n: number) { return n.toLocaleString(); }
    function fmtMoney(n: number) { return `$${n.toLocaleString()}`; }
    function fmtTime(d: Date | string | null) {
      if (!d) return null;
      const dt = typeof d === "string" ? new Date(d) : d;
      return dt.toISOString();
    }

    interface StageContext {
      stage: string;
      index: number;
      status: "completed" | "active" | "pending";
      module: string;
      action: string;
      timestamp: string | null;
      headline: string;
      details: string[];
      blockers: string[];
      metrics: { label: string; value: string; highlight?: boolean }[];
    }

    const stages: StageContext[] = PIPELINE_STAGES.map((stage, idx) => {
      const status: "completed" | "active" | "pending" = idx < currentIdx ? "completed" : idx === currentIdx ? "active" : "pending";
      const ownership = STAGE_OWNERSHIP[stage];
      let headline = "";
      const details: string[] = [];
      const blockers: string[] = [];
      const metrics: { label: string; value: string; highlight?: boolean }[] = [];
      let timestamp: string | null = null;

      if (stage === "Awaiting Forecast") {
        const evt = eventByType["FORECAST_SUBMITTED"] ?? eventByType["FORECAST_APPROVED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed") {
          headline = target > 0
            ? `${productName} demand forecast submitted — ${fmt(target)} units target for this manufacturing cycle`
            : "Demand forecast submitted";
          if (forecast) {
            details.push(`Algorithm selected: ${forecast.selectedModel ?? "AutoML best-fit"}`);
            if (forecast.modelAccuracy) details.push(`Forecast accuracy: ${forecast.modelAccuracy}% | Confidence: ${forecast.confidenceLevel ?? "—"}`);
          }
          metrics.push({ label: "Target Units", value: fmt(target), highlight: true });
          if (forecast?.selectedModel) metrics.push({ label: "Model", value: forecast.selectedModel });
        } else if (status === "active") {
          headline = "Waiting for Sales Intelligence to submit the demand forecast";
          blockers.push("No forecast submitted yet — go to Sales Intelligence and run the forecast engine");
        } else {
          headline = "Sales Intelligence will submit the demand forecast";
        }
      }

      else if (stage === "Forecast Generated") {
        const evt = eventByType["PLAN_GENERATED"] ?? eventByType["FORECAST_APPROVED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed") {
          headline = `Forecast of ${fmt(target)} units locked — production plan generated for ${productName}`;
          details.push(`Bill of Materials validated against ${bom.length} component types`);
          if (plan) details.push(`Production Plan PRD-${plan.id} created`);
        } else if (status === "active") {
          headline = `Forecast of ${fmt(target)} units approved — Production Planning must generate the manufacturing plan`;
          blockers.push("Go to Production Planner → Generate Plan to trigger material requirements calculation");
        } else {
          headline = "Production Planning will generate a manufacturing plan from the forecast";
        }
        if (status !== "pending") metrics.push({ label: "Forecast Units", value: fmt(target) });
      }

      else if (stage === "Production Planning Active") {
        const evt = eventByType["SHORTAGE_DETECTED"] ?? eventByType["INVENTORY_SUFFICIENT"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed") {
          headline = `Inventory sufficiency check complete — ${bom.length} materials verified against ${fmt(target)} unit requirement`;
          bom.forEach(item => {
            const mat = materials.find(m => m.name === item.materialName);
            const req = item.quantityPerUnit * target;
            const avail = mat?.availableQuantity ?? 0;
            details.push(`${item.materialName}: need ${fmt(req)}, have ${fmt(avail)} — ${avail >= req ? "SUFFICIENT" : "SHORT"}`);
          });
        } else if (status === "active") {
          headline = "Production plan active — Inventory Management must run sufficiency check";
          blockers.push("Go to Inventory → Run Sufficiency Check to validate all component stock levels");
        } else {
          headline = "Inventory will verify all component stock against the production target";
        }
        metrics.push({ label: "Components", value: `${bom.length} types` });
        if (status !== "pending") metrics.push({ label: "Target", value: `${fmt(target)} units` });
      }

      else if (stage === "Inventory Validation") {
        if (status === "completed") {
          headline = `All ${bom.length} materials verified sufficient — no shortages detected, cleared for production`;
          bom.forEach(item => {
            const mat = materials.find(m => m.name === item.materialName);
            details.push(`${item.materialName}: ${fmt(mat?.availableQuantity ?? 0)} units available (sufficient)`);
          });
        } else if (status === "active") {
          headline = "Inventory check passed — all materials are sufficient for production";
          details.push("No procurement required — workflow advances directly to production");
        } else {
          headline = "If all materials are sufficient, production advances without procurement";
        }
      }

      else if (stage === "Shortage Detected") {
        const evt = eventByType["SHORTAGE_DETECTED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        // Normalize shortages to a common shape for display
        const normalizedShortages: { material: string; units: number; note: string }[] =
          allShortageRequests.length > 0
            ? allShortageRequests.map(s => ({ material: s.material, units: s.requiredQuantity, note: "forwarded to Supplier & Procurement" }))
            : shortages.map(s => ({ material: s.material, units: s.deficit, note: `have ${fmt(s.available)}, need ${fmt(s.required)}` }));
        if (status === "completed" || status === "active") {
          const count = normalizedShortages.length;
          headline = `${count} material shortage${count !== 1 ? "s" : ""} detected — production BLOCKED until resolved`;
          normalizedShortages.forEach(s => {
            details.push(`${s.material}: ${fmt(s.units)} units short — ${s.note}`);
          });
          if (status === "active") {
            blockers.push("Go to Supplier & Procurement → Auto-Generate POs to create purchase orders for all shortages");
          }
          metrics.push({ label: "Shortages", value: `${normalizedShortages.length}`, highlight: true });
        } else {
          headline = "If shortages exist, procurement requests are automatically raised";
        }
      }

      else if (stage === "Procurement Pending") {
        const evt = eventByType["BULK_PO_GENERATED"] ?? eventByType["PO_CREATED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed" || status === "active") {
          const draftOrPending = allPOs.filter(p => ["draft", "pending_approval"].includes(p.status));
          const allCreated = allPOs;
          const totalValue = allCreated.reduce((s, p) => s + p.totalCost, 0);
          headline = `${allCreated.length} PO${allCreated.length !== 1 ? "s" : ""} generated — ${fmtMoney(totalValue)} procurement value`;
          allCreated.forEach(p => {
            details.push(`${p.poNumber}: ${fmt(p.quantity)} × ${p.material} from ${p.supplierName} — ${fmtMoney(p.totalCost)}`);
          });
          if (status === "active") {
            blockers.push(`Submit PO${draftOrPending.length > 1 ? "s" : ""} to Finance for budget approval`);
          }
          metrics.push({ label: "POs Created", value: `${allCreated.length}` });
          metrics.push({ label: "Total Value", value: fmtMoney(totalValue), highlight: true });
        } else {
          headline = "Supplier & Procurement will generate purchase orders for each shortage";
        }
      }

      else if (stage === "PO Pending Approval") {
        const evt = eventByType["PO_SUBMITTED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed") {
          const totalApproved = approvedPOs.reduce((s, p) => s + p.totalCost, 0);
          headline = `Finance approved ${approvedPOs.length} PO${approvedPOs.length !== 1 ? "s" : ""} — ${fmtMoney(totalApproved)} released for procurement`;
          approvedPOs.forEach(p => {
            details.push(`${p.poNumber} (${p.material} from ${p.supplierName}) — ${fmtMoney(p.totalCost)} APPROVED`);
          });
        } else if (status === "active") {
          headline = `${pendingApprovalPOs.length} PO${pendingApprovalPOs.length !== 1 ? "s" : ""} awaiting Finance budget approval — production BLOCKED`;
          pendingApprovalPOs.forEach(p => {
            blockers.push(`${p.poNumber}: ${p.material} from ${p.supplierName} — ${fmtMoney(p.totalCost)} PENDING FINANCE APPROVAL`);
          });
          details.push("Go to Finance module → approve each PO to release the budget");
        } else {
          headline = "Finance will review and approve or reject each purchase order";
        }
        if (status !== "pending") {
          metrics.push({ label: "Pending", value: `${pendingApprovalPOs.length}` });
          metrics.push({ label: "Approved", value: `${approvedPOs.length}` });
        }
      }

      else if (stage === "Budget Approved") {
        const evt = eventByType["BUDGET_APPROVED"] ?? eventByType["PO_APPROVED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed" || status === "active") {
          const totalApproved = approvedPOs.reduce((s, p) => s + p.totalCost, 0);
          const budgetUsedPct = budget ? ((totalApproved / budget.totalBudget) * 100).toFixed(1) : "—";
          headline = `Budget approved — ${fmtMoney(totalApproved)} allocated (${budgetUsedPct}% of enterprise budget)`;
          details.push(`Enterprise budget: ${fmtMoney(budget?.totalBudget ?? 0)} | Used this cycle: ${fmtMoney(totalApproved)}`);
          approvedPOs.forEach(p => {
            details.push(`${p.material}: ${fmtMoney(p.totalCost)} allocated to ${p.supplierName} — lead time ${p.leadTimeDays} day${p.leadTimeDays !== 1 ? "s" : ""}`);
          });
          metrics.push({ label: "Allocated", value: fmtMoney(totalApproved), highlight: true });
          if (budget) metrics.push({ label: "Budget Used", value: `${budgetUsedPct}%` });
        } else {
          headline = "Finance will allocate budget and notify suppliers to begin fulfilment";
        }
      }

      else if (stage === "Awaiting Delivery") {
        const evt = eventByType["DELIVERY_CONFIRMED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed") {
          headline = `All deliveries confirmed — ${fmt(deliveredPOs.reduce((s, p) => s + p.quantity, 0))} units of material received into inventory`;
          deliveredPOs.forEach(p => {
            details.push(`${p.material}: ${fmt(p.quantity)} units received from ${p.supplierName} (${p.poNumber})`);
          });
        } else if (status === "active") {
          headline = `${deliveredPOs.length} of ${approvedPOs.length + inTransitPOs.length} deliveries confirmed`;
          if (inTransitPOs.length > 0) {
            inTransitPOs.forEach(p => {
              blockers.push(`${p.material}: ${fmt(p.quantity)} units from ${p.supplierName} — IN TRANSIT (${p.leadTimeDays}d lead time)`);
            });
          }
          deliveredPOs.forEach(p => {
            details.push(`${p.material}: ${fmt(p.quantity)} units received from ${p.supplierName}`);
          });
        } else {
          headline = "Suppliers will ship materials — Procurement confirms each delivery";
        }
        if (status !== "pending") {
          metrics.push({ label: "Delivered", value: `${deliveredPOs.length}` });
          metrics.push({ label: "In Transit", value: `${inTransitPOs.length}`, highlight: inTransitPOs.length > 0 });
        }
      }

      else if (stage === "Ready for Production") {
        if (status === "completed") {
          headline = `All materials in stock — ${productName} production cleared to start`;
          bom.forEach(item => {
            const mat = materials.find(m => m.name === item.materialName);
            details.push(`${item.materialName}: ${fmt(mat?.availableQuantity ?? 0)} available`);
          });
        } else if (status === "active") {
          const unresolved = bom.filter(item => {
            const mat = materials.find(m => m.name === item.materialName);
            return (mat?.availableQuantity ?? 0) < (item.quantityPerUnit * target);
          });
          if (unresolved.length > 0) {
            headline = `${unresolved.length} material shortage${unresolved.length !== 1 ? "s" : ""} still unresolved — delivery confirmation pending`;
            unresolved.forEach(item => {
              const mat = materials.find(m => m.name === item.materialName);
              const req = item.quantityPerUnit * target;
              blockers.push(`${item.materialName}: need ${fmt(req)}, have ${fmt(mat?.availableQuantity ?? 0)}`);
            });
          } else {
            headline = `All ${bom.length} materials sufficient — start production run in Production Planner`;
            details.push("Step 1: Go to HR → Allocate Production Staff");
            details.push("Step 2: Go to Production Planner → Start Run");
          }
        } else {
          headline = "HR allocates workforce, then Production starts the manufacturing run";
        }
      }

      else if (stage === "Production In Progress") {
        const evt = eventByType["PRODUCTION_STARTED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed" && plan) {
          headline = `${productName} production run PRD-${plan.id} in progress — target ${fmt(plan.forecastTarget)} units`;
          details.push(`Plan started at: ${plan.startedAt?.toISOString() ?? "—"}`);
        } else if (status === "active" && plan) {
          headline = `Production run PRD-${plan.id} is LIVE — ${fmt(plan.forecastTarget)} unit target`;
          details.push("Go to Production Planner → Complete Run when manufacturing is done");
          details.push("Record actual units produced, scrap count, and yield percentage");
        } else {
          headline = "Production will manufacture the forecasted units";
        }
      }

      else if (stage === "Production Completed") {
        const evt = eventByType["PRODUCTION_COMPLETED"];
        timestamp = fmtTime(evt?.createdAt ?? null);
        if (status === "completed" && plan && plan.actualUnits != null) {
          headline = `${productName} PRD-${plan.id} completed — ${fmt(plan.actualUnits)} units produced, yield ${plan.yieldPercent}%`;
          details.push(`Target: ${fmt(plan.forecastTarget)} | Actual: ${fmt(plan.actualUnits)} | Scrap: ${fmt(plan.scrapUnits ?? 0)}`);
          details.push("Inventory auto-reconciled — consumed materials deducted");
          details.push("Production workers released back to HR pool");
          metrics.push({ label: "Units Produced", value: fmt(plan.actualUnits), highlight: true });
          metrics.push({ label: "Yield", value: `${plan.yieldPercent}%` });
        } else if (status === "active" && plan) {
          headline = `Production run PRD-${plan.id} complete — submit actual sales data to close the cycle`;
          details.push("Go to Sales Intelligence → Submit Actual Sales to record real market performance");
        } else {
          headline = "Sales records actual units sold to complete the cycle";
        }
      }

      else if (stage === "Awaiting Actual Sales") {
        if (status === "active") {
          headline = "Manufacturing cycle complete — record actual sales figures to close this cycle";
          details.push("Go to Sales Intelligence → Submit Actual Sales");
          details.push("This will enable model retraining and start a new cycle");
        } else if (status === "completed") {
          headline = "Actual sales recorded — manufacturing cycle closed";
        } else {
          headline = "Sales submits actual sold units to close the manufacturing cycle";
        }
      }

      return {
        stage,
        index: idx,
        status,
        module: ownership?.module ?? "Orchestrator",
        action: ownership?.action ?? "",
        timestamp,
        headline,
        details,
        blockers,
        metrics,
      };
    });

    return res.json({
      product: productName,
      forecastTarget: target,
      currentStage: state.stage,
      currentIndex: currentIdx,
      isPaused: state.isPaused,
      stages,
    });
  } catch (err) {
    logger.error(err, "Get pipeline context error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orchestrator/pipeline", async (_req, res) => {
  try {
    const state = await getOrCreateState();
    const productName = await getProductName();
    const currentIdx = PIPELINE_STAGES.indexOf(state.stage);

    const pipeline = PIPELINE_STAGES.map((stage, idx) => ({
      stage,
      index: idx,
      status: idx < currentIdx ? "completed" : idx === currentIdx ? "active" : "pending",
      ownership: STAGE_OWNERSHIP[stage] ?? { module: "Orchestrator", action: "Advance manually" },
    }));

    return res.json({
      currentStage: state.stage,
      currentIndex: currentIdx,
      productName,
      forecastTarget: state.forecastTarget,
      pipeline,
      nextGate: currentIdx >= 0 && currentIdx < PIPELINE_STAGES.length - 1
        ? STAGE_OWNERSHIP[state.stage]
        : null,
    });
  } catch (err) {
    logger.error(err, "Get pipeline error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orchestrator/events", async (_req, res) => {
  try {
    const events = await db.select().from(workflowEventsTable).orderBy(desc(workflowEventsTable.createdAt)).limit(100);
    return res.json(events.map(e => ({ ...e, createdAt: e.createdAt.toISOString() })));
  } catch (err) {
    logger.error(err, "Get events error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/orchestrator/events", async (req, res) => {
  try {
    const { module, eventType, description, metadata } = req.body;
    const inserted = await db.insert(workflowEventsTable).values({ module, eventType, description, metadata }).returning();
    const e = inserted[0];
    return res.status(201).json({ ...e, createdAt: e.createdAt.toISOString() });
  } catch (err) {
    logger.error(err, "Create event error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orchestrator/notifications", async (_req, res) => {
  try {
    const notifications = await db.select().from(notificationsTable).orderBy(desc(notificationsTable.createdAt)).limit(50);
    return res.json(notifications.map(n => ({ ...n, createdAt: n.createdAt.toISOString() })));
  } catch (err) {
    logger.error(err, "Get notifications error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/orchestrator/notifications/:id/read", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const updated = await db.update(notificationsTable).set({ isRead: true }).where(eq(notificationsTable.id, id)).returning();
    const n = updated[0];
    return res.json({ ...n, createdAt: n.createdAt.toISOString() });
  } catch (err) {
    logger.error(err, "Mark notification read error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orchestrator/approvals", async (_req, res) => {
  try {
    const approvals = await db.select().from(approvalsTable).orderBy(desc(approvalsTable.createdAt));
    return res.json(approvals.map(a => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
      decidedAt: a.decidedAt?.toISOString() ?? null,
    })));
  } catch (err) {
    logger.error(err, "Get approvals error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/orchestrator/approvals/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { decision, notes } = req.body;
    const approval = await db.select().from(approvalsTable).where(eq(approvalsTable.id, id)).limit(1);
    if (approval.length === 0) return res.status(404).json({ error: "Approval not found" });

    const updated = await db.update(approvalsTable)
      .set({ status: decision, notes, decidedAt: new Date() })
      .where(eq(approvalsTable.id, id))
      .returning();

    if (approval[0].type === "purchase_order" && decision === "approved") {
      const states = await db.select().from(workflowStateTable).limit(1);
      if (states.length > 0) {
        await db.update(workflowStateTable).set({
          stage: "Awaiting Delivery",
          financeStatus: "approved",
          lastUpdated: new Date(),
        }).where(eq(workflowStateTable.id, states[0].id));

        await db.insert(workflowEventsTable).values({
          module: "Finance",
          eventType: "BUDGET_APPROVED",
          description: `PO approved by Finance — budget released. Stage: Awaiting Delivery.`,
        });
      }
    } else if (approval[0].type === "forecast" && decision === "approved") {
      const states = await db.select().from(workflowStateTable).limit(1);
      if (states.length > 0) {
        await db.update(workflowStateTable).set({
          stage: "Forecast Generated",
          forecastApproved: true,
          lastUpdated: new Date(),
        }).where(eq(workflowStateTable.id, states[0].id));

        await db.insert(workflowEventsTable).values({
          module: "Sales Intelligence",
          eventType: "FORECAST_APPROVED",
          description: `Forecast approved. Production Planning can now generate a manufacturing plan.`,
        });
      }
    }

    const a = updated[0];
    return res.json({ ...a, createdAt: a.createdAt.toISOString(), decidedAt: a.decidedAt?.toISOString() ?? null });
  } catch (err) {
    logger.error(err, "Process approval error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orchestrator/module-status", async (_req, res) => {
  try {
    const state = await getOrCreateState();
    const events = await db.select().from(workflowEventsTable).orderBy(desc(workflowEventsTable.createdAt)).limit(50);

    const moduleNames = [
      "Sales Intelligence",
      "Production Planning",
      "Inventory Management",
      "Supplier & Procurement",
      "Finance",
      "HR",
    ];

    const modules = moduleNames.map(module => {
      const lastEvent = events.find(e => e.module === module);
      const ownershipStages = Object.entries(STAGE_OWNERSHIP)
        .filter(([, v]) => v.module === module)
        .map(([k]) => k);
      const isCurrentOwner = ownershipStages.includes(state.stage);
      return {
        module,
        status: isCurrentOwner ? "active" : "online",
        lastEvent: lastEvent?.description ?? `${module} ready`,
        lastSyncTime: lastEvent?.createdAt?.toISOString() ?? new Date().toISOString(),
        awaitingResponse: isCurrentOwner,
        currentAction: isCurrentOwner ? STAGE_OWNERSHIP[state.stage]?.action : null,
      };
    });

    return res.json(modules);
  } catch (err) {
    logger.error(err, "Get module status error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/orchestrator/reset", async (_req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    if (states.length > 0) {
      const reset = await db.update(workflowStateTable).set({
        stage: "Awaiting Forecast",
        forecastTarget: null,
        forecastApproved: false,
        productionStatus: "idle",
        procurementStatus: "idle",
        financeStatus: "idle",
        inventoryStatus: "idle",
        isPaused: false,
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, states[0].id)).returning();
      await db.insert(workflowEventsTable).values({
        module: "Orchestrator",
        eventType: "WORKFLOW_RESET",
        description: "Workflow cycle reset to initial state — Awaiting Forecast",
      });
      const s = reset[0];
      const productName = await getProductName();
      return res.json(serializeState(s, productName));
    }
    const inserted = await db.insert(workflowStateTable).values({}).returning();
    const s = inserted[0];
    const productName = await getProductName();
    return res.json(serializeState(s, productName));
  } catch (err) {
    logger.error(err, "Reset workflow error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/orchestrator/summary", async (_req, res) => {
  try {
    const state = await getOrCreateState();
    const pendingApprovals = await db.select().from(approvalsTable).where(eq(approvalsTable.status, "pending"));
    const totalEvents = await db.select().from(workflowEventsTable);
    const recentEvents = await db.select().from(workflowEventsTable).orderBy(desc(workflowEventsTable.createdAt)).limit(1);
    const productName = await getProductName();

    const stageIdx = PIPELINE_STAGES.indexOf(state.stage);
    const completionPercent = stageIdx >= 0 ? Math.round((stageIdx / (PIPELINE_STAGES.length - 1)) * 100) : 0;

    return res.json({
      currentStage: state.stage,
      productName,
      forecastTarget: state.forecastTarget,
      pendingApprovals: pendingApprovals.length,
      criticalAlerts: 0,
      modulesOnline: 6,
      totalModules: 6,
      lastProcessedEvent: recentEvents.length > 0 ? recentEvents[0].description : "No events yet",
      completionPercent,
      totalEvents: totalEvents.length,
      isPaused: state.isPaused,
      nextGate: stageIdx >= 0 ? STAGE_OWNERSHIP[state.stage] : null,
    });
  } catch (err) {
    logger.error(err, "Get orchestrator summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

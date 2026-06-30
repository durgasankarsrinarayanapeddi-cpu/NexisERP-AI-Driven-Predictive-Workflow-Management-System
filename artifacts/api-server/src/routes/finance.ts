import { Router } from "express";
import { db } from "@workspace/db";
import {
  budgetTable,
  transactionsTable,
  purchaseOrdersTable,
  workflowStateTable,
  workflowEventsTable,
  bomItemsTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

async function getOrCreateBudget() {
  const budgets = await db.select().from(budgetTable).limit(1);
  if (budgets.length > 0) return budgets[0];
  const inserted = await db.insert(budgetTable).values({ totalBudget: 5000000, allocatedFunds: 0, availableFunds: 5000000 }).returning();
  return inserted[0];
}

router.get("/finance/budget", async (_req, res) => {
  try {
    const budget = await getOrCreateBudget();
    return res.json({ ...budget, lastUpdated: budget.lastUpdated.toISOString() });
  } catch (err) {
    logger.error(err, "Get budget error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/finance/budget", async (req, res) => {
  try {
    const budget = await getOrCreateBudget();
    const { totalBudget } = req.body;
    const available = totalBudget - budget.allocatedFunds;
    const updated = await db.update(budgetTable)
      .set({ totalBudget, availableFunds: available, lastUpdated: new Date() })
      .where(eq(budgetTable.id, budget.id))
      .returning();
    return res.json({ ...updated[0], lastUpdated: updated[0].lastUpdated.toISOString() });
  } catch (err) {
    logger.error(err, "Update budget error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/finance/transactions", async (_req, res) => {
  try {
    const txns = await db.select().from(transactionsTable).orderBy(desc(transactionsTable.createdAt)).limit(100);
    return res.json(txns.map(t => ({ ...t, createdAt: t.createdAt.toISOString() })));
  } catch (err) {
    logger.error(err, "Get transactions error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// Per-material fund allocation breakdown
router.get("/finance/material-breakdown", async (_req, res) => {
  try {
    const [budget, allPOs, bom] = await Promise.all([
      getOrCreateBudget(),
      db.select().from(purchaseOrdersTable).orderBy(purchaseOrdersTable.createdAt),
      db.select().from(bomItemsTable).limit(1),
    ]);

    const productName = bom[0]?.productName ?? "NexPhone X1";

    // Build per-material breakdown from POs
    const byMaterial = allPOs.map(po => ({
      id: po.id,
      material: po.material,
      poNumber: po.poNumber,
      supplier: po.supplierName,
      quantity: po.quantity,
      unitCost: po.unitCost,
      totalCost: po.totalCost,
      leadTimeDays: po.leadTimeDays,
      status: po.status,
      createdAt: po.createdAt.toISOString(),
      deliveredAt: po.deliveredAt?.toISOString() ?? null,
    }));

    // Summary calculations
    const approvedAndDelivered = allPOs.filter(p => ["approved", "delivered"].includes(p.status));
    const pendingApproval = allPOs.filter(p => p.status === "pending_approval");
    const delivered = allPOs.filter(p => p.status === "delivered");
    const inTransit = allPOs.filter(p => p.status === "approved");
    const draft = allPOs.filter(p => p.status === "draft");

    const committedValue = approvedAndDelivered.reduce((s, p) => s + p.totalCost, 0);
    const pendingValue = pendingApproval.reduce((s, p) => s + p.totalCost, 0);
    const deliveredValue = delivered.reduce((s, p) => s + p.totalCost, 0);

    return res.json({
      product: productName,
      budget: {
        total: budget.totalBudget,
        allocated: budget.allocatedFunds,
        available: budget.availableFunds,
        utilizationPct: parseFloat(((budget.allocatedFunds / budget.totalBudget) * 100).toFixed(1)),
      },
      summary: {
        totalPOs: allPOs.length,
        committedValue,
        pendingValue,
        deliveredValue,
        approvedCount: approvedAndDelivered.length,
        pendingCount: pendingApproval.length,
        deliveredCount: delivered.length,
        inTransitCount: inTransit.length,
        draftCount: draft.length,
      },
      byMaterial,
    });
  } catch (err) {
    logger.error(err, "Get material breakdown error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/finance/po-approvals", async (_req, res) => {
  try {
    const pos = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.status, "pending_approval")).orderBy(desc(purchaseOrdersTable.createdAt));
    return res.json(pos.map(p => ({ ...p, createdAt: p.createdAt.toISOString(), deliveredAt: p.deliveredAt?.toISOString() ?? null })));
  } catch (err) {
    logger.error(err, "Get PO approvals error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/finance/po-approvals/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { decision } = req.body;
    const pos = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.id, id)).limit(1);
    if (pos.length === 0) return res.status(404).json({ error: "PO not found" });

    const po = pos[0];
    const newStatus = decision === "approved" ? "approved" : "rejected";
    const updated = await db.update(purchaseOrdersTable).set({ status: newStatus }).where(eq(purchaseOrdersTable.id, id)).returning();

    const budget = await getOrCreateBudget();
    if (decision === "approved") {
      const newAllocated = budget.allocatedFunds + po.totalCost;
      const newAvailable = budget.availableFunds - po.totalCost;
      await db.update(budgetTable).set({ allocatedFunds: newAllocated, availableFunds: newAvailable, lastUpdated: new Date() }).where(eq(budgetTable.id, budget.id));

      // Rich transaction description showing exactly where money went
      await db.insert(transactionsTable).values({
        type: "allocation",
        amount: po.totalCost,
        description: `${po.material} procurement — ${po.quantity.toLocaleString()} units @ $${po.unitCost}/unit from ${po.supplierName}`,
        relatedPO: po.poNumber,
      });

      const states = await db.select().from(workflowStateTable).limit(1);
      if (states.length > 0) {
        await db.update(workflowStateTable).set({ stage: "Budget Approved", financeStatus: "approved", lastUpdated: new Date() }).where(eq(workflowStateTable.id, states[0].id));
      }
      await db.insert(workflowEventsTable).values({
        module: "Finance",
        eventType: "PO_APPROVED",
        description: `PO ${po.poNumber} approved — $${po.totalCost.toLocaleString()} allocated for ${po.material} (${po.quantity.toLocaleString()} units from ${po.supplierName})`,
      });
    } else {
      await db.insert(workflowEventsTable).values({
        module: "Finance",
        eventType: "PO_REJECTED",
        description: `PO ${po.poNumber} rejected — ${po.material} procurement from ${po.supplierName} ($${po.totalCost.toLocaleString()}) not approved`,
      });
    }

    return res.json({ ...updated[0], createdAt: updated[0].createdAt.toISOString(), deliveredAt: updated[0].deliveredAt?.toISOString() ?? null });
  } catch (err) {
    logger.error(err, "Approve PO error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/finance/summary", async (_req, res) => {
  try {
    const budget = await getOrCreateBudget();
    const pos = await db.select().from(purchaseOrdersTable);
    const pendingApprovals = pos.filter(p => p.status === "pending_approval").length;
    const approvedPOs = pos.filter(p => ["approved", "delivered"].includes(p.status)).length;
    const utilizationPercent = parseFloat(((budget.allocatedFunds / budget.totalBudget) * 100).toFixed(1));

    return res.json({
      totalBudget: budget.totalBudget,
      allocatedFunds: budget.allocatedFunds,
      availableFunds: budget.availableFunds,
      pendingApprovals,
      approvedPOs,
      budgetUtilizationPercent: utilizationPercent,
    });
  } catch (err) {
    logger.error(err, "Get finance summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

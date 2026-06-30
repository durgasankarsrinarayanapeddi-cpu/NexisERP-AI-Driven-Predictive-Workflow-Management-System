import { Router } from "express";
import { db } from "@workspace/db";
import {
  productWorkflowsTable,
  productWorkflowEventsTable,
  productWorkflowApprovalsTable,
  productSalesDataTable,
  budgetTable,
  purchaseOrdersTable,
  transactionsTable,
} from "@workspace/db/schema";
import { eq, desc, asc, sql } from "drizzle-orm";
import { logger } from "../lib/logger";
import {
  advanceWorkflow,
  continueToProduction,
} from "../lib/workflow-engine";
import {
  broadcastApprovalDecision,
  broadcastWorkflowUpdate,
  broadcastNotification,
} from "../lib/sse";

const router = Router();

// Stage → which roles can approve/reject/resume
const STAGE_APPROVER_ROLES: Record<string, string[]> = {
  forecast_ready: ["sales", "admin"],
  finance_approval: ["finance", "admin"],
};

function getRequiredRoles(stage: string): string[] {
  return STAGE_APPROVER_ROLES[stage] ?? ["admin"];
}

function serializeWorkflow(wf: typeof productWorkflowsTable.$inferSelect) {
  return {
    ...wf,
    createdAt: wf.createdAt.toISOString(),
    lastUpdated: wf.lastUpdated.toISOString(),
    completedAt: wf.completedAt?.toISOString() ?? null,
  };
}

function serializeEvent(e: typeof productWorkflowEventsTable.$inferSelect) {
  return { ...e, createdAt: e.createdAt.toISOString() };
}

function serializeApproval(a: typeof productWorkflowApprovalsTable.$inferSelect) {
  return {
    ...a,
    requestedAt: a.requestedAt.toISOString(),
    decidedAt: a.decidedAt?.toISOString() ?? null,
  };
}

// GET full audit trail — all approval decisions across all workflows
router.get("/workflows/audit", async (_req, res) => {
  try {
    const approvals = await db
      .select()
      .from(productWorkflowApprovalsTable)
      .orderBy(desc(productWorkflowApprovalsTable.requestedAt));

    // For each approval, attach workflow context + attempt number
    const workflowCache = new Map<number, typeof productWorkflowsTable.$inferSelect>();

    const result = await Promise.all(
      approvals.map(async (a) => {
        let wf = workflowCache.get(a.workflowId);
        if (!wf) {
          const rows = await db
            .select()
            .from(productWorkflowsTable)
            .where(eq(productWorkflowsTable.id, a.workflowId))
            .limit(1);
          if (rows[0]) {
            wf = rows[0];
            workflowCache.set(a.workflowId, wf);
          }
        }

        // Count prior approval attempts for same workflow+stage combo to get attempt number
        const priorAttempts = approvals.filter(
          (x) =>
            x.workflowId === a.workflowId &&
            x.stage === a.stage &&
            x.requestedAt <= a.requestedAt &&
            x.id < a.id
        ).length;

        return {
          ...serializeApproval(a),
          productName: wf?.productName ?? "Unknown",
          forecastStrategy: wf?.forecastStrategy ?? "",
          workflowStatus: wf?.status ?? "",
          attemptNumber: priorAttempts + 1,
        };
      })
    );

    return res.json(result);
  } catch (err) {
    logger.error(err, "Get audit trail error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// GET all workflows with their latest event and pending approval
router.get("/workflows", async (_req, res) => {
  try {
    const workflows = await db
      .select()
      .from(productWorkflowsTable)
      .orderBy(desc(productWorkflowsTable.createdAt));

    const result = await Promise.all(
      workflows.map(async (wf) => {
        const events = await db
          .select()
          .from(productWorkflowEventsTable)
          .where(eq(productWorkflowEventsTable.workflowId, wf.id))
          .orderBy(desc(productWorkflowEventsTable.createdAt))
          .limit(1);

        const pendingApproval = await db
          .select()
          .from(productWorkflowApprovalsTable)
          .where(eq(productWorkflowApprovalsTable.workflowId, wf.id))
          .orderBy(desc(productWorkflowApprovalsTable.requestedAt))
          .limit(1);

        return {
          ...serializeWorkflow(wf),
          latestEvent: events[0] ? serializeEvent(events[0]) : null,
          pendingApproval:
            pendingApproval[0]?.status === "pending"
              ? serializeApproval(pendingApproval[0])
              : null,
        };
      })
    );

    return res.json(result);
  } catch (err) {
    logger.error(err, "Get workflows error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// GET single workflow with full event log
router.get("/workflows/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    if (!rows.length) return res.status(404).json({ error: "Not found" });

    const events = await db
      .select()
      .from(productWorkflowEventsTable)
      .where(eq(productWorkflowEventsTable.workflowId, id))
      .orderBy(desc(productWorkflowEventsTable.createdAt));

    const approvals = await db
      .select()
      .from(productWorkflowApprovalsTable)
      .where(eq(productWorkflowApprovalsTable.workflowId, id))
      .orderBy(desc(productWorkflowApprovalsTable.requestedAt));

    return res.json({
      ...serializeWorkflow(rows[0]),
      events: events.map(serializeEvent),
      approvals: approvals.map(serializeApproval),
    });
  } catch (err) {
    logger.error(err, "Get workflow error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// GET all pending approvals across all workflows
router.get("/workflows/approvals/pending", async (_req, res) => {
  try {
    const pending = await db
      .select()
      .from(productWorkflowApprovalsTable)
      .where(eq(productWorkflowApprovalsTable.status, "pending"))
      .orderBy(desc(productWorkflowApprovalsTable.requestedAt));

    const result = await Promise.all(
      pending.map(async (a) => {
        const wf = await db
          .select()
          .from(productWorkflowsTable)
          .where(eq(productWorkflowsTable.id, a.workflowId))
          .limit(1);
        return {
          ...serializeApproval(a),
          workflow: wf[0] ? serializeWorkflow(wf[0]) : null,
        };
      })
    );

    return res.json(result);
  } catch (err) {
    logger.error(err, "Get pending approvals error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// POST approve a workflow stage
router.post("/workflows/:id/approve", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { reason } = req.body;

    const rows = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    const wf = rows[0];

    // Role-based authorization
    const userRole = req.session.role ?? "";
    const required = getRequiredRoles(wf.stage);
    if (!required.includes(userRole)) {
      return res.status(403).json({
        error: `Only ${required.join(" or ")} can approve at the ${wf.stage} stage`,
      });
    }
    const decidedBy = req.session.username ?? userRole;

    // Mark pending approval as approved
    const pendingApprovals = await db
      .select()
      .from(productWorkflowApprovalsTable)
      .where(eq(productWorkflowApprovalsTable.workflowId, id))
      .orderBy(desc(productWorkflowApprovalsTable.requestedAt))
      .limit(1);

    if (pendingApprovals.length > 0 && pendingApprovals[0].status === "pending") {
      await db
        .update(productWorkflowApprovalsTable)
        .set({ status: "approved", decidedAt: new Date(), decidedBy, reason })
        .where(eq(productWorkflowApprovalsTable.id, pendingApprovals[0].id));
    }

    broadcastApprovalDecision({
      workflowId: id,
      productName: wf.productName,
      stage: wf.stage,
      decision: "approved",
      decidedBy,
      reason,
      nextAction: "Workflow advancing automatically",
    });

    broadcastNotification({
      fromModule: "Admin",
      toModule: "all",
      type: "approval_decision",
      message: `APPROVED: ${wf.productName} at ${wf.stage} by ${decidedBy}${reason ? ` — "${reason}"` : ""}`,
      workflowId: id,
      productName: wf.productName,
      reason,
    });

    if (wf.stage === "forecast_ready") {
      // Update product forecast data
      await db
        .update(productSalesDataTable)
        .set({ forecastedAt: new Date() })
        .where(eq(productSalesDataTable.id, wf.productId));

      await db
        .update(productWorkflowsTable)
        .set({ stage: "forecast_approved", status: "in_progress", lastUpdated: new Date() })
        .where(eq(productWorkflowsTable.id, id));

      broadcastWorkflowUpdate(id, wf.productName, "forecast_approved", "in_progress", `Forecast approved by ${decidedBy} — automation pipeline starting`);

      // Fire and forget auto-progression
      advanceWorkflow(id).catch((err) => logger.error(err, "Auto-advance error"));
    } else if (wf.stage === "finance_approval") {
      // Budget approval — allocate funds and continue
      const pendingPOs = await db
        .select()
        .from(purchaseOrdersTable)
        .where(eq(purchaseOrdersTable.status, "pending_approval"));

      let totalAllocated = 0;
      for (const po of pendingPOs) {
        await db
          .update(purchaseOrdersTable)
          .set({ status: "approved" })
          .where(eq(purchaseOrdersTable.id, po.id));
        totalAllocated += po.totalCost;
      }

      if (totalAllocated > 0) {
        const budgets = await db.select().from(budgetTable).limit(1);
        if (budgets.length > 0) {
          const b = budgets[0];
          await db
            .update(budgetTable)
            .set({
              allocatedFunds: b.allocatedFunds + totalAllocated,
              availableFunds: b.availableFunds - totalAllocated,
              lastUpdated: new Date(),
            })
            .where(eq(budgetTable.id, b.id));
        }
        await db.insert(transactionsTable).values({
          type: "allocation",
          amount: totalAllocated,
          description: `Budget allocated for ${wf.productName} procurement`,
          relatedPO: `WF-${id}`,
        });
      }

      await db
        .update(productWorkflowsTable)
        .set({ stage: "budget_approved", status: "in_progress", lastUpdated: new Date() })
        .where(eq(productWorkflowsTable.id, id));

      broadcastWorkflowUpdate(id, wf.productName, "budget_approved", "in_progress", `Finance approved $${totalAllocated.toLocaleString()} — procurement underway`);

      continueToProduction(id, wf.productName, wf.forecastedUnits).catch((err) =>
        logger.error(err, "Continue to production error")
      );
    }

    const updated = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    return res.json(serializeWorkflow(updated[0]));
  } catch (err) {
    logger.error(err, "Approve workflow error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// POST reject a workflow stage
router.post("/workflows/:id/reject", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { reason = "No reason provided", onReject = "hold" } = req.body;

    const rows = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    const wf = rows[0];

    // Role-based authorization
    const userRole = req.session.role ?? "";
    const required = getRequiredRoles(wf.stage);
    if (!required.includes(userRole)) {
      return res.status(403).json({
        error: `Only ${required.join(" or ")} can reject at the ${wf.stage} stage`,
      });
    }
    const decidedBy = req.session.username ?? userRole;

    const pendingApprovals = await db
      .select()
      .from(productWorkflowApprovalsTable)
      .where(eq(productWorkflowApprovalsTable.workflowId, id))
      .orderBy(desc(productWorkflowApprovalsTable.requestedAt))
      .limit(1);

    if (pendingApprovals.length > 0 && pendingApprovals[0].status === "pending") {
      await db
        .update(productWorkflowApprovalsTable)
        .set({ status: "rejected", decidedAt: new Date(), decidedBy, reason, onReject })
        .where(eq(productWorkflowApprovalsTable.id, pendingApprovals[0].id));
    }

    const isCancelled = onReject === "cancel";
    await db
      .update(productWorkflowsTable)
      .set({
        status: isCancelled ? "cancelled" : "on_hold",
        isPaused: !isCancelled,
        isCancelled,
        lastUpdated: new Date(),
      })
      .where(eq(productWorkflowsTable.id, id));

    broadcastApprovalDecision({
      workflowId: id,
      productName: wf.productName,
      stage: wf.stage,
      decision: "rejected",
      decidedBy,
      reason,
      nextAction: isCancelled ? "Workflow cancelled" : "Workflow placed on hold — can be resumed",
    });

    broadcastNotification({
      fromModule: "Admin",
      toModule: "all",
      type: "approval_decision",
      message: `REJECTED: ${wf.productName} at ${wf.stage} by ${decidedBy} — "${reason}" [${isCancelled ? "CANCELLED" : "ON HOLD"}]`,
      workflowId: id,
      productName: wf.productName,
      reason,
    });

    broadcastWorkflowUpdate(id, wf.productName, wf.stage, isCancelled ? "cancelled" : "on_hold",
      `Rejected by ${decidedBy}: ${reason}`);

    const updated = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    return res.json(serializeWorkflow(updated[0]));
  } catch (err) {
    logger.error(err, "Reject workflow error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// POST resume a paused/held workflow
router.post("/workflows/:id/resume", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { reason = "Resumed" } = req.body;

    const rows = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    const wf = rows[0];

    if (wf.isCancelled) {
      return res.status(400).json({ error: "Cannot resume a cancelled workflow" });
    }

    // Role-based authorization — same dept that owns the stage
    const userRole = req.session.role ?? "";
    const required = getRequiredRoles(wf.stage);
    if (!required.includes(userRole)) {
      return res.status(403).json({
        error: `Only ${required.join(" or ")} can resume at the ${wf.stage} stage`,
      });
    }
    const decidedBy = req.session.username ?? userRole;
    const resumeReason = `${reason} by ${decidedBy}`;

    await db
      .update(productWorkflowsTable)
      .set({ isPaused: false, status: "awaiting_approval", lastUpdated: new Date() })
      .where(eq(productWorkflowsTable.id, id));

    // Create a new approval request for the same stage
    await db.insert(productWorkflowApprovalsTable).values({
      workflowId: id,
      stage: wf.stage,
      type: wf.stage === "forecast_ready" ? "forecast_approval" : "budget_approval",
      status: "pending",
    });

    broadcastWorkflowUpdate(id, wf.productName, wf.stage, "awaiting_approval",
      `Workflow resumed — ${resumeReason}`);

    broadcastNotification({
      fromModule: decidedBy,
      toModule: "all",
      type: "info",
      message: `RESUMED: ${wf.productName} workflow — ${resumeReason}`,
      workflowId: id,
      productName: wf.productName,
    });

    const updated = await db
      .select()
      .from(productWorkflowsTable)
      .where(eq(productWorkflowsTable.id, id))
      .limit(1);
    return res.json(serializeWorkflow(updated[0]));
  } catch (err) {
    logger.error(err, "Resume workflow error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// GET workflow events
router.get("/workflows/:id/events", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const events = await db
      .select()
      .from(productWorkflowEventsTable)
      .where(eq(productWorkflowEventsTable.workflowId, id))
      .orderBy(desc(productWorkflowEventsTable.createdAt));
    return res.json(events.map(serializeEvent));
  } catch (err) {
    logger.error(err, "Get workflow events error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

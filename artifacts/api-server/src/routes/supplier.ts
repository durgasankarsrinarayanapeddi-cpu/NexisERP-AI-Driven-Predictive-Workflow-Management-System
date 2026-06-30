import { Router } from "express";
import { db } from "@workspace/db";
import {
  suppliersTable,
  purchaseOrdersTable,
  procurementRequestsTable,
  approvalsTable,
  workflowStateTable,
  workflowEventsTable,
  materialsTable,
  inventoryMovementsTable,
  notificationsTable,
  bomItemsTable,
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
  return "critical";
}

function serializePO(po: typeof purchaseOrdersTable.$inferSelect) {
  return {
    ...po,
    createdAt: po.createdAt.toISOString(),
    deliveredAt: po.deliveredAt?.toISOString() ?? null,
  };
}

router.get("/supplier/suppliers", async (_req, res) => {
  try {
    const suppliers = await db.select().from(suppliersTable);
    return res.json(suppliers);
  } catch (err) {
    logger.error(err, "Get suppliers error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/supplier/purchase-orders", async (_req, res) => {
  try {
    const pos = await db.select().from(purchaseOrdersTable).orderBy(desc(purchaseOrdersTable.createdAt));
    return res.json(pos.map(serializePO));
  } catch (err) {
    logger.error(err, "Get POs error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// Must be before /:id routes
router.post("/supplier/purchase-orders/bulk-generate", async (_req, res) => {
  try {
    const states = await db.select().from(workflowStateTable).limit(1);
    const state = states[0];
    const currentStage = state?.stage ?? "Awaiting Forecast";

    // Stage gate: must be at Shortage Detected or Procurement Pending
    const allowedStages = ["Shortage Detected", "Procurement Pending"];
    if (!allowedStages.includes(currentStage)) {
      const idx = stageIndex(currentStage);
      if (idx < stageIndex("Shortage Detected")) {
        return res.status(400).json({
          error: `Cannot generate POs: workflow is at "${currentStage}". Shortage must first be detected by Inventory Management.`,
          currentStage,
          requiredStage: "Shortage Detected",
        });
      }
      if (idx > stageIndex("Procurement Pending")) {
        return res.status(400).json({
          error: `Purchase orders already generated for this cycle (stage: ${currentStage}).`,
          currentStage,
        });
      }
    }

    const pendingRequests = await db.select().from(procurementRequestsTable)
      .where(eq(procurementRequestsTable.status, "pending"));

    if (pendingRequests.length === 0) {
      return res.json({ created: 0, skipped: 0, purchaseOrders: [] });
    }

    const suppliers = await db.select().from(suppliersTable);
    const bomAll = await db.select().from(bomItemsTable);
    const bom = bomAll.length > 0 ? bomAll : await db.select().from(bomItemsTable).limit(1);
    const productName = bom[0]?.productName ?? "NexPhone X1";
    const created: (typeof purchaseOrdersTable.$inferSelect)[] = [];
    let skipped = 0;

    for (const req of pendingRequests) {
      const matchingSuppliers = suppliers
        .filter(s =>
          s.material.toLowerCase().includes(req.material.toLowerCase()) ||
          req.material.toLowerCase().includes(s.material.toLowerCase())
        )
        .sort((a, b) => {
          const order: Record<string, number> = { preferred: 0, standard: 1, backup: 2 };
          return (order[a.rating] ?? 3) - (order[b.rating] ?? 3);
        });

      if (matchingSuppliers.length === 0) {
        skipped++;
        continue;
      }

      const supplier = matchingSuppliers[0];
      const totalCost = supplier.unitCost * req.requiredQuantity;
      const poNumber = `PO-${Date.now().toString(36).toUpperCase()}-${req.id}`;

      const inserted = await db.insert(purchaseOrdersTable).values({
        poNumber,
        supplierId: supplier.id,
        supplierName: supplier.name,
        material: req.material,
        quantity: req.requiredQuantity,
        unitCost: supplier.unitCost,
        totalCost,
        leadTimeDays: supplier.leadTimeDays,
        status: "draft",
      }).returning();

      await db.update(procurementRequestsTable)
        .set({ status: "in_progress" })
        .where(eq(procurementRequestsTable.id, req.id));

      created.push(inserted[0]);
    }

    if (created.length > 0 && state) {
      for (const po of created) {
        await db.update(purchaseOrdersTable)
          .set({ status: "delivered", deliveredAt: new Date() })
          .where(eq(purchaseOrdersTable.id, po.id));

        const mats = await db.select().from(materialsTable)
          .where(eq(materialsTable.name, po.material)).limit(1);
        if (mats.length > 0) {
          const mat = mats[0];
          const newQty = mat.availableQuantity + po.quantity;
          const newStatus = computeStatus(newQty, mat.requiredQuantity, mat.safetyStock);
          await db.update(materialsTable)
            .set({ availableQuantity: newQty, status: newStatus, lastUpdated: new Date() })
            .where(eq(materialsTable.id, mat.id));
          await db.insert(inventoryMovementsTable).values({
            type: "receipt",
            materialName: po.material,
            quantity: po.quantity,
            description: `Auto-received via PO ${po.poNumber} from ${po.supplierName}: ${po.quantity.toLocaleString()} ${mat.unit} of ${po.material}`,
          });
        }

        await db.update(procurementRequestsTable)
          .set({ status: "fulfilled" })
          .where(eq(procurementRequestsTable.material, po.material));
      }

      const allMats = await db.select().from(materialsTable);
      const remainingShortages = bom.filter(item => {
        const required = item.quantityPerUnit * (state?.forecastTarget ?? 0);
        const m = allMats.find(x => x.name === item.materialName);
        return (m?.availableQuantity ?? 0) < required;
      });

      const nextStage = remainingShortages.length === 0 ? "Ready for Production" : "Awaiting Delivery";
      await db.update(workflowStateTable).set({
        stage: nextStage,
        procurementStatus: "delivered",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, state.id));

      const totalValue = created.reduce((s, po) => s + po.totalCost, 0);
      await db.insert(workflowEventsTable).values({
        module: "Supplier & Procurement",
        eventType: "BULK_PO_GENERATED",
        description: `${created.length} PO(s) auto-generated for ${productName} shortages — total value $${totalValue.toLocaleString()}${skipped > 0 ? ` (${skipped} skipped — no supplier)` : ""}. All POs auto-delivered and inventory updated.${remainingShortages.length === 0 ? " All shortages resolved." : ` ${remainingShortages.length} shortage(s) still pending.`}`,
      });

      if (remainingShortages.length === 0) {
        await db.insert(notificationsTable).values({
          toModule: "Production Planning",
          fromModule: "Supplier & Procurement",
          type: "completion",
          message: `All materials received for ${productName}. Production is now cleared to start.`,
        });
      }
    }

    return res.json({ created: created.length, skipped, purchaseOrders: created.map(serializePO) });
  } catch (err) {
    logger.error(err, "Bulk generate POs error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/supplier/purchase-orders", async (req, res) => {
  try {
    const { supplierId, material, quantity } = req.body;
    const suppliers = await db.select().from(suppliersTable).where(eq(suppliersTable.id, supplierId)).limit(1);
    if (suppliers.length === 0) return res.status(404).json({ error: "Supplier not found" });

    const supplier = suppliers[0];
    const totalCost = supplier.unitCost * quantity;
    const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;

    const inserted = await db.insert(purchaseOrdersTable).values({
      poNumber,
      supplierId,
      supplierName: supplier.name,
      material,
      quantity,
      unitCost: supplier.unitCost,
      totalCost,
      leadTimeDays: supplier.leadTimeDays,
      status: "draft",
    }).returning();

    await db.insert(workflowEventsTable).values({
      module: "Supplier & Procurement",
      eventType: "PO_CREATED",
      description: `PO ${poNumber} created for ${quantity} units of ${material} from ${supplier.name} — $${totalCost.toLocaleString()}`,
    });

    const states = await db.select().from(workflowStateTable).limit(1);
    if (states.length > 0) {
      await db.update(workflowStateTable).set({ stage: "Procurement Pending", procurementStatus: "active", lastUpdated: new Date() })
        .where(eq(workflowStateTable.id, states[0].id));
    }

    return res.status(201).json(serializePO(inserted[0]));
  } catch (err) {
    logger.error(err, "Create PO error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/supplier/purchase-orders/:id/submit", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const states = await db.select().from(workflowStateTable).limit(1);
    const currentStage = states[0]?.stage ?? "";

    // Stage gate: must be in Procurement Pending
    if (!["Procurement Pending", "Shortage Detected"].includes(currentStage)) {
      return res.status(400).json({
        error: `Cannot submit PO: workflow is at "${currentStage}". Generate purchase orders from shortage requests first.`,
        currentStage,
        requiredStage: "Procurement Pending",
      });
    }

    const pos = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.id, id)).limit(1);
    if (pos.length === 0) return res.status(404).json({ error: "PO not found" });

    const updated = await db.update(purchaseOrdersTable).set({ status: "pending_approval" })
      .where(eq(purchaseOrdersTable.id, id)).returning();

    await db.insert(approvalsTable).values({
      type: "purchase_order",
      description: `PO ${pos[0].poNumber} — ${pos[0].material} x${pos[0].quantity.toLocaleString()} from ${pos[0].supplierName} — $${pos[0].totalCost.toLocaleString()}`,
      relatedId: id,
      status: "pending",
    });

    if (states.length > 0) {
      await db.update(workflowStateTable).set({ stage: "PO Pending Approval", lastUpdated: new Date() })
        .where(eq(workflowStateTable.id, states[0].id));
    }

    await db.insert(workflowEventsTable).values({
      module: "Supplier & Procurement",
      eventType: "PO_SUBMITTED",
      description: `PO ${pos[0].poNumber} submitted to Finance for approval — $${pos[0].totalCost.toLocaleString()}. Finance must now approve the budget.`,
    });

    await db.insert(notificationsTable).values({
      toModule: "Finance",
      fromModule: "Supplier & Procurement",
      type: "approval",
      message: `PO ${pos[0].poNumber} requires budget approval — ${pos[0].material} x${pos[0].quantity} from ${pos[0].supplierName} ($${pos[0].totalCost.toLocaleString()})`,
    });

    return res.json(serializePO(updated[0]));
  } catch (err) {
    logger.error(err, "Submit PO error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/supplier/purchase-orders/:id/deliver", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const states = await db.select().from(workflowStateTable).limit(1);
    const currentStage = states[0]?.stage ?? "";

    // Stage gate: must be Awaiting Delivery or Budget Approved
    if (!["Awaiting Delivery", "Budget Approved"].includes(currentStage)) {
      if (stageIndex(currentStage) < stageIndex("Budget Approved")) {
        return res.status(400).json({
          error: `Cannot confirm delivery: workflow is at "${currentStage}". Finance must approve the purchase order budget first.`,
          currentStage,
          requiredStage: "Awaiting Delivery",
        });
      }
    }

    const pos = await db.select().from(purchaseOrdersTable).where(eq(purchaseOrdersTable.id, id)).limit(1);
    if (pos.length === 0) return res.status(404).json({ error: "PO not found" });
    if (pos[0].status === "delivered") return res.status(400).json({ error: "This PO is already delivered." });

    const updated = await db.update(purchaseOrdersTable)
      .set({ status: "delivered", deliveredAt: new Date() })
      .where(eq(purchaseOrdersTable.id, id))
      .returning();

    const po = updated[0];

    // Atomically receive inventory
    const mats = await db.select().from(materialsTable).where(eq(materialsTable.name, po.material)).limit(1);
    if (mats.length > 0) {
      const mat = mats[0];
      const newQty = mat.availableQuantity + po.quantity;
      const newStatus = computeStatus(newQty, mat.requiredQuantity, mat.safetyStock);
      await db.update(materialsTable).set({ availableQuantity: newQty, status: newStatus, lastUpdated: new Date() })
        .where(eq(materialsTable.id, mat.id));
      await db.insert(inventoryMovementsTable).values({
        type: "receipt",
        materialName: po.material,
        quantity: po.quantity,
        description: `Auto-received via PO ${po.poNumber} from ${po.supplierName}: ${po.quantity.toLocaleString()} ${mat.unit} of ${po.material}`,
      });
    }

    // Mark procurement request as fulfilled
    await db.update(procurementRequestsTable)
      .set({ status: "fulfilled" })
      .where(eq(procurementRequestsTable.material, po.material));

    // Check if all shortages resolved
    const bom = await db.select().from(bomItemsTable);
    const productName = bom[0]?.productName ?? "NexPhone X1";
    const allMats = await db.select().from(materialsTable);
    const target = states[0]?.forecastTarget ?? 0;

    const remainingShortages = bom.filter(item => {
      const required = item.quantityPerUnit * target;
      const m = allMats.find(x => x.name === item.materialName);
      return (m?.availableQuantity ?? 0) < required;
    });

    if (states[0]) {
      const nextStage = remainingShortages.length === 0 ? "Ready for Production" : "Awaiting Delivery";
      await db.update(workflowStateTable).set({
        stage: nextStage,
        procurementStatus: "delivered",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, states[0].id));
    }

    await db.insert(workflowEventsTable).values({
      module: "Supplier & Procurement",
      eventType: "DELIVERY_CONFIRMED",
      description: `PO ${po.poNumber} delivered — ${po.quantity.toLocaleString()} units of ${po.material} auto-received into inventory for ${productName}${remainingShortages.length === 0 ? " — all shortages resolved, production cleared" : ` — ${remainingShortages.length} shortage(s) still pending`}`,
    });

    if (remainingShortages.length === 0) {
      await db.insert(notificationsTable).values({
        toModule: "Production Planning",
        fromModule: "Supplier & Procurement",
        type: "completion",
        message: `All materials received for ${productName}. Production is now cleared to start.`,
      });
    }

    return res.json(serializePO(po));
  } catch (err) {
    logger.error(err, "Confirm delivery error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/supplier/procurement-requests", async (_req, res) => {
  try {
    const requests = await db.select().from(procurementRequestsTable).orderBy(desc(procurementRequestsTable.createdAt));
    return res.json(requests.map(r => ({ ...r, createdAt: r.createdAt.toISOString() })));
  } catch (err) {
    logger.error(err, "Get procurement requests error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/supplier/summary", async (_req, res) => {
  try {
    const suppliers = await db.select().from(suppliersTable);
    const pos = await db.select().from(purchaseOrdersTable);
    const pending = pos.filter(p => ["draft", "submitted", "pending_approval"].includes(p.status));
    const awaiting = pos.filter(p => p.status === "approved");
    const approved = pos.filter(p => p.status === "approved" || p.status === "delivered");
    const totalCost = pos.filter(p => p.status !== "rejected").reduce((s, p) => s + p.totalCost, 0);
    const lastDelivery = pos.filter(p => p.deliveredAt != null).sort((a, b) =>
      new Date(b.deliveredAt!).getTime() - new Date(a.deliveredAt!).getTime()
    )[0];

    const spendBySupplier = suppliers.map(s => {
      const supplierPOs = pos.filter(p => p.supplierId === s.id && p.status !== "rejected");
      return {
        name: s.name,
        material: s.material,
        totalSpend: supplierPOs.reduce((sum, p) => sum + p.totalCost, 0),
        poCount: supplierPOs.length,
        rating: s.rating,
      };
    }).filter(s => s.poCount > 0);

    return res.json({
      totalSuppliers: suppliers.length,
      pendingPOs: pending.length,
      awaitingDelivery: awaiting.length,
      totalProcurementCost: totalCost,
      approvedOrders: approved.length,
      lastDelivery: lastDelivery?.deliveredAt?.toISOString() ?? "No deliveries yet",
      spendBySupplier,
    });
  } catch (err) {
    logger.error(err, "Get supplier summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

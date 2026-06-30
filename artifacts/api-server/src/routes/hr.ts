import { Router } from "express";
import { db } from "@workspace/db";
import { employeesTable, workflowEventsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.get("/hr/employees", async (_req, res) => {
  try {
    const employees = await db.select().from(employeesTable);
    return res.json(employees);
  } catch (err) {
    logger.error(err, "Get employees error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/hr/workforce-allocation", async (_req, res) => {
  try {
    const employees = await db.select().from(employeesTable);
    const total = employees.length;
    const assigned = employees.filter(e => e.availability === "assigned").length;
    const available = employees.filter(e => e.availability === "available").length;
    const utilization = total > 0 ? parseFloat(((assigned / total) * 100).toFixed(1)) : 0;

    return res.json({
      totalEmployees: total,
      availableEmployees: available,
      assignedEmployees: assigned,
      utilizationPercent: utilization,
      status: utilization >= 80 ? "fully_allocated" : utilization >= 50 ? "partially_allocated" : "available",
    });
  } catch (err) {
    logger.error(err, "Get workforce allocation error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/hr/workforce-allocation", async (_req, res) => {
  try {
    const employees = await db.select().from(employeesTable).where(eq(employeesTable.availability, "available"));
    const productionEmployees = employees.filter(e => e.department === "Production");

    for (const emp of productionEmployees) {
      await db.update(employeesTable).set({ availability: "assigned" }).where(eq(employeesTable.id, emp.id));
    }

    await db.insert(workflowEventsTable).values({
      module: "HR",
      eventType: "WORKFORCE_ALLOCATED",
      description: `${productionEmployees.length} production staff allocated to current manufacturing run`,
    });

    const allEmployees = await db.select().from(employeesTable);
    const total = allEmployees.length;
    const assigned = allEmployees.filter(e => e.availability === "assigned").length;
    const available = allEmployees.filter(e => e.availability === "available").length;
    const utilization = parseFloat(((assigned / total) * 100).toFixed(1));

    return res.json({
      totalEmployees: total,
      availableEmployees: available,
      assignedEmployees: assigned,
      utilizationPercent: utilization,
      status: utilization >= 80 ? "fully_allocated" : "partially_allocated",
    });
  } catch (err) {
    logger.error(err, "Allocate workforce error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/hr/summary", async (_req, res) => {
  try {
    const employees = await db.select().from(employeesTable);
    const total = employees.length;
    const assigned = employees.filter(e => e.availability === "assigned").length;
    const available = employees.filter(e => e.availability === "available").length;
    const utilization = total > 0 ? parseFloat(((assigned / total) * 100).toFixed(1)) : 0;

    return res.json({
      totalEmployees: total,
      availableEmployees: available,
      assignedEmployees: assigned,
      utilizationPercent: utilization,
      staffingRequests: 0,
      productionWorkforceStatus: utilization >= 80 ? "Fully Staffed" : "Available",
    });
  } catch (err) {
    logger.error(err, "Get HR summary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

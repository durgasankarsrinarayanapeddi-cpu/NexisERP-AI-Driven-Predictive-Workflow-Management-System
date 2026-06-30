import { db } from "@workspace/db";
import {
  usersTable,
  workflowStateTable,
  forecastModelsTable,
  salesHistoryTable,
  bomItemsTable,
  materialsTable,
  finishedGoodsTable,
  suppliersTable,
  budgetTable,
  employeesTable,
  workflowEventsTable,
} from "@workspace/db/schema";

async function seed() {
  console.log("Seeding NexisERP database...");

  // Users
  const existingUsers = await db.select().from(usersTable);
  if (existingUsers.length === 0) {
    await db.insert(usersTable).values([
      { username: "admin", passwordHash: "admin123", name: "Alex Morgan", role: "admin" },
      { username: "sales", passwordHash: "sales123", name: "Sarah Chen", role: "sales" },
      { username: "production", passwordHash: "prod123", name: "Marcus Rivera", role: "production" },
      { username: "inventory", passwordHash: "inv123", name: "Diana Foster", role: "inventory" },
      { username: "procurement", passwordHash: "proc123", name: "James Nakamura", role: "procurement" },
      { username: "finance", passwordHash: "fin123", name: "Elena Vasquez", role: "finance" },
      { username: "hr", passwordHash: "hr123", name: "Thomas Osei", role: "hr" },
    ]);
    console.log("Users seeded.");
  }

  // Workflow state
  const existingState = await db.select().from(workflowStateTable);
  if (existingState.length === 0) {
    await db.insert(workflowStateTable).values({
      stage: "Awaiting Forecast",
      forecastApproved: false,
      productionStatus: "idle",
      procurementStatus: "idle",
      financeStatus: "idle",
      inventoryStatus: "idle",
      isPaused: false,
    });
    console.log("Workflow state seeded.");
  }

  // Forecast models
  const existingModels = await db.select().from(forecastModelsTable);
  if (existingModels.length === 0) {
    await db.insert(forecastModelsTable).values([
      { name: "XGBoost", rmse: 1842.3, mae: 1204.7, r2Score: 0.934, status: "selected" },
      { name: "LSTM Neural Net", rmse: 2103.8, mae: 1467.2, r2Score: 0.912, status: "rejected" },
      { name: "Prophet", rmse: 2456.1, mae: 1823.4, r2Score: 0.889, status: "rejected" },
      { name: "Linear Regression", rmse: 3812.5, mae: 2934.8, r2Score: 0.782, status: "rejected" },
      { name: "Random Forest", rmse: 2234.9, mae: 1589.3, r2Score: 0.906, status: "rejected" },
    ]);
    console.log("Forecast models seeded.");
  }

  // Sales history
  const existingHistory = await db.select().from(salesHistoryTable);
  if (existingHistory.length === 0) {
    await db.insert(salesHistoryTable).values([
      { period: "Q1 2024", sales: 42500, type: "historical" },
      { period: "Q2 2024", sales: 48200, type: "historical" },
      { period: "Q3 2024", sales: 51800, type: "historical" },
      { period: "Q4 2024", sales: 56400, type: "historical" },
      { period: "Q1 2025", sales: 59200, type: "historical" },
      { period: "Q2 2025", sales: 63800, type: "historical" },
      { period: "Q3 2025", sales: 67500, type: "historical" },
      { period: "Q4 2025", sales: 72100, type: "historical" },
    ]);
    console.log("Sales history seeded.");
  }

  // BOM items (smartphone components)
  const existingBOM = await db.select().from(bomItemsTable);
  if (existingBOM.length === 0) {
    await db.insert(bomItemsTable).values([
      { productName: "NexPhone X1", materialName: "Display Assembly", quantityPerUnit: 1, unit: "units" },
      { productName: "NexPhone X1", materialName: "Processor Chip (A18)", quantityPerUnit: 1, unit: "units" },
      { productName: "NexPhone X1", materialName: "Battery Cell (5000mAh)", quantityPerUnit: 1, unit: "units" },
      { productName: "NexPhone X1", materialName: "Memory Module (256GB)", quantityPerUnit: 1, unit: "units" },
      { productName: "NexPhone X1", materialName: "Camera Module", quantityPerUnit: 2, unit: "units" },
      { productName: "NexPhone X1", materialName: "Aluminum Chassis", quantityPerUnit: 1, unit: "units" },
      { productName: "NexPhone X1", materialName: "PCB Board", quantityPerUnit: 1, unit: "units" },
      { productName: "NexPhone X1", materialName: "Packaging Kit", quantityPerUnit: 1, unit: "units" },
    ]);
    console.log("BOM seeded.");
  }

  // Raw materials inventory
  const existingMaterials = await db.select().from(materialsTable);
  if (existingMaterials.length === 0) {
    await db.insert(materialsTable).values([
      { name: "Display Assembly", availableQuantity: 45000, requiredQuantity: 72000, safetyStock: 5000, unit: "units", status: "low" },
      { name: "Processor Chip (A18)", availableQuantity: 68000, requiredQuantity: 72000, safetyStock: 8000, unit: "units", status: "low" },
      { name: "Battery Cell (5000mAh)", availableQuantity: 72000, requiredQuantity: 72000, safetyStock: 7000, unit: "units", status: "sufficient" },
      { name: "Memory Module (256GB)", availableQuantity: 15000, requiredQuantity: 72000, safetyStock: 6000, unit: "units", status: "critical" },
      { name: "Camera Module", availableQuantity: 144000, requiredQuantity: 144000, safetyStock: 12000, unit: "units", status: "sufficient" },
      { name: "Aluminum Chassis", availableQuantity: 80000, requiredQuantity: 72000, safetyStock: 5000, unit: "units", status: "sufficient" },
      { name: "PCB Board", availableQuantity: 65000, requiredQuantity: 72000, safetyStock: 6000, unit: "units", status: "low" },
      { name: "Packaging Kit", availableQuantity: 72000, requiredQuantity: 72000, safetyStock: 4000, unit: "units", status: "sufficient" },
    ]);
    console.log("Materials seeded.");
  }

  // Finished goods
  const existingGoods = await db.select().from(finishedGoodsTable);
  if (existingGoods.length === 0) {
    await db.insert(finishedGoodsTable).values([
      { name: "NexPhone X1 (128GB)", quantity: 8500, unit: "units" },
      { name: "NexPhone X1 (256GB)", quantity: 12300, unit: "units" },
      { name: "NexPhone X1 Pro (256GB)", quantity: 4200, unit: "units" },
    ]);
    console.log("Finished goods seeded.");
  }

  // Suppliers
  const existingSuppliers = await db.select().from(suppliersTable);
  if (existingSuppliers.length === 0) {
    await db.insert(suppliersTable).values([
      { name: "Samsung Display Co.", material: "Display Assembly", unitCost: 42.50, leadTimeDays: 21, rating: "preferred", currency: "USD" },
      { name: "TSMC Advanced Nodes", material: "Processor Chip (A18)", unitCost: 38.00, leadTimeDays: 45, rating: "preferred", currency: "USD" },
      { name: "CATL Energy Solutions", material: "Battery Cell (5000mAh)", unitCost: 8.75, leadTimeDays: 14, rating: "preferred", currency: "USD" },
      { name: "Micron Technology", material: "Memory Module (256GB)", unitCost: 22.00, leadTimeDays: 30, rating: "preferred", currency: "USD" },
      { name: "Sony Semiconductor", material: "Camera Module", unitCost: 31.00, leadTimeDays: 28, rating: "standard", currency: "USD" },
      { name: "Foxconn Precision", material: "Aluminum Chassis", unitCost: 15.50, leadTimeDays: 18, rating: "preferred", currency: "USD" },
      { name: "TTM Technologies", material: "PCB Board", unitCost: 12.25, leadTimeDays: 21, rating: "standard", currency: "USD" },
      { name: "DS Retail Pack", material: "Packaging Kit", unitCost: 2.80, leadTimeDays: 7, rating: "standard", currency: "USD" },
      { name: "LG Display Ltd.", material: "Display Assembly", unitCost: 39.00, leadTimeDays: 28, rating: "backup", currency: "USD" },
      { name: "Kingston Tech", material: "Memory Module (256GB)", unitCost: 24.50, leadTimeDays: 21, rating: "backup", currency: "USD" },
    ]);
    console.log("Suppliers seeded.");
  }

  // Budget
  const existingBudget = await db.select().from(budgetTable);
  if (existingBudget.length === 0) {
    await db.insert(budgetTable).values({
      totalBudget: 5000000,
      allocatedFunds: 0,
      availableFunds: 5000000,
      currency: "USD",
    });
    console.log("Budget seeded.");
  }

  // Employees
  const existingEmployees = await db.select().from(employeesTable);
  if (existingEmployees.length === 0) {
    await db.insert(employeesTable).values([
      { name: "Carlos Mendez", role: "Line Supervisor", department: "Production", availability: "available" },
      { name: "Aisha Patel", role: "Quality Engineer", department: "Production", availability: "available" },
      { name: "Kevin Wu", role: "Assembly Technician", department: "Production", availability: "available" },
      { name: "Sophie Laurent", role: "Assembly Technician", department: "Production", availability: "available" },
      { name: "Yusuf Adeyemi", role: "Maintenance Engineer", department: "Production", availability: "available" },
      { name: "Priya Sharma", role: "Warehouse Manager", department: "Inventory", availability: "available" },
      { name: "Robert Kowalski", role: "Logistics Coordinator", department: "Supply Chain", availability: "available" },
      { name: "Nina Johansson", role: "Procurement Analyst", department: "Procurement", availability: "available" },
      { name: "David Kim", role: "Financial Analyst", department: "Finance", availability: "available" },
      { name: "Maria Santos", role: "Data Scientist", department: "Sales", availability: "available" },
      { name: "Omar Abdullah", role: "ERP Administrator", department: "IT", availability: "available" },
      { name: "Fatima Al-Rashid", role: "HR Specialist", department: "HR", availability: "available" },
    ]);
    console.log("Employees seeded.");
  }

  // Initial workflow event
  const existingEvents = await db.select().from(workflowEventsTable);
  if (existingEvents.length === 0) {
    await db.insert(workflowEventsTable).values([
      { module: "Orchestrator", eventType: "SYSTEM_INITIALIZED", description: "NexisERP system initialized. All modules online." },
      { module: "Sales Intelligence", eventType: "MODULE_READY", description: "Sales forecasting engine loaded. 8 quarters of historical data available." },
      { module: "Production Planning", eventType: "MODULE_READY", description: "BOM loaded for NexPhone X1. 8 materials tracked." },
      { module: "Inventory Management", eventType: "STOCK_AUDIT", description: "Initial stock audit complete. 3 materials at low/critical levels." },
      { module: "Supplier & Procurement", eventType: "MODULE_READY", description: "Supplier directory loaded. 10 vendors registered across 8 material categories." },
      { module: "Finance", eventType: "BUDGET_LOADED", description: "Operating budget of $5,000,000 loaded for current planning cycle." },
      { module: "HR", eventType: "WORKFORCE_READY", description: "12 staff members registered across Production, Inventory, Supply Chain, and IT." },
    ]);
    console.log("Initial events seeded.");
  }

  console.log("Seeding complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});

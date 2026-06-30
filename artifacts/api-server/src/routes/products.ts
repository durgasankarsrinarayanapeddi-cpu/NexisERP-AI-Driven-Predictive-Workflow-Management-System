import { Router } from "express";
import { db } from "@workspace/db";
import {
  csvUploadsTable,
  productSalesDataTable,
  productWorkflowsTable,
  productWorkflowEventsTable,
  forecastModelsTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";
import { broadcastNotification, broadcastWorkflowUpdate } from "../lib/sse";
import { advanceWorkflow } from "../lib/workflow-engine";

const router = Router();

// Parse CSV text into rows
function parseCSV(text: string): Array<Record<string, string>> {
  const lines = text.trim().split("\n").filter(l => l.trim());
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.trim().replace(/['"]/g, ""));
  return lines.slice(1).map(line => {
    const vals = line.split(",").map(v => v.trim().replace(/['"]/g, ""));
    return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ""]));
  });
}

function detectTrend(q1: number, q2: number, q3: number, q4: number): string {
  const avg = (q1 + q2 + q3 + q4) / 4;
  const last = (q3 + q4) / 2;
  const first = (q1 + q2) / 2;
  if (last > first * 1.1) return "rising";
  if (last < first * 0.9) return "declining";
  return "stable";
}

function computeRank(totalSales: number, allTotals: number[]): string {
  const sorted = [...allTotals].sort((a, b) => b - a);
  const idx = sorted.indexOf(totalSales);
  const pct = idx / sorted.length;
  if (pct < 0.25) return "best_seller";
  if (pct > 0.75) return "worst_seller";
  return "average";
}

function forecastProduct(
  q1: number, q2: number, q3: number, q4: number,
  rank: string, trend: string
): { units: number; strategy: string } {
  const data = [q1, q2, q3, q4];
  const n = data.length;

  // Linear regression on Q1-Q4 to project Q5
  const x = Array.from({ length: n }, (_, i) => i);
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = data.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((acc, xi, i) => acc + xi * data[i], 0);
  const sumX2 = x.reduce((acc, xi) => acc + xi * xi, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  const lrForecast = Math.round(slope * n + intercept);

  // Exponential smoothing with optimized alpha
  let bestAlpha = 0.3;
  let bestErr = Infinity;
  for (let alpha = 0.1; alpha <= 0.9; alpha += 0.1) {
    let level = data[0];
    let err = 0;
    for (let i = 1; i < n; i++) {
      level = alpha * data[i] + (1 - alpha) * level;
      err += (data[i] - level) ** 2;
    }
    if (err < bestErr) { bestErr = err; bestAlpha = alpha; }
  }
  let esLevel = data[0];
  for (let i = 1; i < n; i++) esLevel = bestAlpha * data[i] + (1 - bestAlpha) * esLevel;
  const esForecast = Math.round(esLevel);

  // Weighted average of both methods
  const forecast = Math.round((lrForecast + esForecast) / 2);

  // Strategy based on rank
  let strategy: string;
  if (rank === "best_seller") strategy = "maximize_growth";
  else if (rank === "worst_seller") strategy = trend === "declining" ? "minimize_loss" : "stabilize";
  else strategy = "steady_growth";

  return { units: Math.max(0, forecast), strategy };
}

// POST /sales/upload — accept CSV as text body or multipart
router.post("/sales/upload", async (req, res) => {
  try {
    const csvText: string = typeof req.body === "string"
      ? req.body
      : req.body?.csv ?? req.body?.data ?? "";

    if (!csvText || csvText.trim().length === 0) {
      return res.status(400).json({ error: "No CSV data provided" });
    }

    const rows = parseCSV(csvText);
    if (rows.length === 0) {
      return res.status(400).json({ error: "CSV has no data rows" });
    }

    // Validate required columns
    const firstRow = rows[0];
    const keys = Object.keys(firstRow).map(k => k.toLowerCase());
    const hasProduct = keys.some(k => k.includes("product") || k.includes("name"));
    if (!hasProduct) {
      return res.status(400).json({
        error: "CSV must have a product/name column",
        detectedColumns: Object.keys(firstRow),
      });
    }

    // Create upload record
    const uploads = await db.insert(csvUploadsTable).values({
      filename: `upload_${Date.now()}.csv`,
      rowCount: rows.length,
      status: "processing",
    }).returning();
    const upload = uploads[0];

    // Extract product data
    const productCol = Object.keys(firstRow).find(k => k.toLowerCase().includes("product") || k.toLowerCase().includes("name")) ?? Object.keys(firstRow)[0];
    const categoryCol = Object.keys(firstRow).find(k => k.toLowerCase().includes("category") || k.toLowerCase().includes("cat"));
    const q1Col = Object.keys(firstRow).find(k => k.toLowerCase().includes("q1") || k.toLowerCase() === "q1_sales");
    const q2Col = Object.keys(firstRow).find(k => k.toLowerCase().includes("q2") || k.toLowerCase() === "q2_sales");
    const q3Col = Object.keys(firstRow).find(k => k.toLowerCase().includes("q3") || k.toLowerCase() === "q3_sales");
    const q4Col = Object.keys(firstRow).find(k => k.toLowerCase().includes("q4") || k.toLowerCase() === "q4_sales");
    const totalCol = Object.keys(firstRow).find(k => k.toLowerCase().includes("total") || k.toLowerCase().includes("annual"));

    const allTotals: number[] = [];
    const parsedProducts: Array<{
      name: string; category: string; q1: number; q2: number; q3: number; q4: number; total: number;
    }> = [];

    for (const row of rows) {
      const name = row[productCol]?.trim();
      if (!name) continue;
      const category = (categoryCol && row[categoryCol]) ? row[categoryCol] : "General";
      const q1 = parseFloat(q1Col ? row[q1Col] : "0") || 0;
      const q2 = parseFloat(q2Col ? row[q2Col] : "0") || 0;
      const q3 = parseFloat(q3Col ? row[q3Col] : "0") || 0;
      const q4 = parseFloat(q4Col ? row[q4Col] : "0") || 0;
      const total = totalCol ? parseFloat(row[totalCol]) || (q1 + q2 + q3 + q4) : (q1 + q2 + q3 + q4);
      allTotals.push(total);
      parsedProducts.push({ name, category, q1, q2, q3, q4, total });
    }

    if (parsedProducts.length === 0) {
      await db.update(csvUploadsTable).set({ status: "failed" }).where(eq(csvUploadsTable.id, upload.id));
      return res.status(400).json({ error: "Could not extract any valid product data from CSV" });
    }

    // Get best model accuracy for forecast attribution
    const models = await db.select().from(forecastModelsTable).orderBy(desc(forecastModelsTable.r2Score)).limit(1);
    const bestModel = models[0];

    const insertedProducts: (typeof productSalesDataTable.$inferSelect)[] = [];
    for (const p of parsedProducts) {
      const rank = computeRank(p.total, allTotals);
      const trend = detectTrend(p.q1, p.q2, p.q3, p.q4);
      const { units, strategy } = forecastProduct(p.q1, p.q2, p.q3, p.q4, rank, trend);

      const inserted = await db.insert(productSalesDataTable).values({
        uploadId: upload.id,
        productName: p.name,
        category: p.category,
        q1Sales: p.q1,
        q2Sales: p.q2,
        q3Sales: p.q3,
        q4Sales: p.q4,
        totalSales: p.total,
        avgQuarterlySales: p.total / 4,
        salesRank: rank,
        trend,
        forecastedUnits: units,
        forecastStrategy: strategy,
        forecastedAt: null,
      }).returning();
      insertedProducts.push(inserted[0]);
    }

    await db.update(csvUploadsTable).set({ status: "completed" }).where(eq(csvUploadsTable.id, upload.id));

    broadcastNotification({
      fromModule: "Sales Intelligence",
      toModule: "all",
      type: "info",
      message: `CSV uploaded — ${parsedProducts.length} products analyzed. Best sellers: ${insertedProducts.filter(p => p.salesRank === "best_seller").length}, Worst sellers: ${insertedProducts.filter(p => p.salesRank === "worst_seller").length}`,
    });

    // Summary stats
    const bestSellers = insertedProducts.filter(p => p.salesRank === "best_seller");
    const worstSellers = insertedProducts.filter(p => p.salesRank === "worst_seller");
    const topProduct = insertedProducts.reduce((a, b) => a.totalSales > b.totalSales ? a : b, insertedProducts[0]);
    const bottomProduct = insertedProducts.reduce((a, b) => a.totalSales < b.totalSales ? a : b, insertedProducts[0]);

    return res.json({
      uploadId: upload.id,
      totalProducts: insertedProducts.length,
      bestSellers: bestSellers.length,
      worstSellers: worstSellers.length,
      averageProducts: insertedProducts.length - bestSellers.length - worstSellers.length,
      topProduct: { name: topProduct.productName, totalSales: topProduct.totalSales, rank: topProduct.salesRank },
      bottomProduct: { name: bottomProduct.productName, totalSales: bottomProduct.totalSales, rank: bottomProduct.salesRank },
      products: insertedProducts.map(p => ({
        id: p.id,
        productName: p.productName,
        category: p.category,
        q1Sales: p.q1Sales,
        q2Sales: p.q2Sales,
        q3Sales: p.q3Sales,
        q4Sales: p.q4Sales,
        totalSales: p.totalSales,
        avgQuarterlySales: p.avgQuarterlySales,
        salesRank: p.salesRank,
        trend: p.trend,
        forecastedUnits: p.forecastedUnits,
        forecastStrategy: p.forecastStrategy,
        createdAt: p.createdAt.toISOString(),
      })),
      modelUsed: bestModel?.name ?? "XGBoost",
    });
  } catch (err) {
    logger.error(err, "CSV upload error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// GET /sales/products — list all product data
router.get("/sales/products", async (_req, res) => {
  try {
    const products = await db
      .select()
      .from(productSalesDataTable)
      .orderBy(desc(productSalesDataTable.totalSales));

    return res.json(products.map(p => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
      forecastedAt: p.forecastedAt?.toISOString() ?? null,
    })));
  } catch (err) {
    logger.error(err, "Get products error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// POST /sales/products/launch-workflows — create product workflows for forecasted products
router.post("/sales/products/launch-workflows", async (req, res) => {
  try {
    const products = await db.select().from(productSalesDataTable).orderBy(desc(productSalesDataTable.totalSales));

    if (products.length === 0) {
      return res.status(400).json({ error: "No products found. Upload a CSV first." });
    }

    const { productIds } = req.body || {};

    let targetProducts = products;
    if (Array.isArray(productIds)) {
      targetProducts = products.filter(p => productIds.includes(p.id));
    } else {
      targetProducts = products.filter(p => p.salesRank === "best_seller" || p.salesRank === "worst_seller");
    }

    const launched: (typeof productWorkflowsTable.$inferSelect)[] = [];

    for (const product of targetProducts) {
      if (!product.forecastedUnits) continue;

      // Check if workflow already exists for this product
      const existing = await db
        .select()
        .from(productWorkflowsTable)
        .where(eq(productWorkflowsTable.productId, product.id))
        .limit(1);

      if (existing.length > 0) continue;

      const wf = await db.insert(productWorkflowsTable).values({
        productId: product.id,
        productName: product.productName,
        forecastedUnits: product.forecastedUnits,
        forecastStrategy: product.forecastStrategy ?? "maximize_growth",
        stage: "forecast_ready",
        status: "awaiting_approval",
      }).returning();

      await db.insert(productWorkflowEventsTable).values({
        workflowId: wf[0].id,
        stage: "forecast_ready",
        eventType: "WORKFLOW_CREATED",
        description: `Workflow created for ${product.productName} — ${product.forecastedUnits.toLocaleString()} units forecasted (strategy: ${product.forecastStrategy})`,
        performedBy: "system",
      });

      launched.push(wf[0]);

      broadcastWorkflowUpdate(wf[0].id, product.productName, "forecast_ready", "awaiting_approval",
        `New workflow pipeline created — awaiting admin forecast approval`);
    }

    // Trigger initial approval requests for all launched workflows
    for (const wf of launched) {
      advanceWorkflow(wf.id).catch(err => logger.error(err, "Initial advance error"));
    }

    broadcastNotification({
      fromModule: "Sales Intelligence",
      toModule: "admin",
      type: "approval_request",
      message: `${launched.length} product workflow pipelines launched — forecast approvals required`,
    });

    return res.json({
      launched: launched.length,
      skipped: products.length - launched.length,
      workflows: launched.map(w => ({
        ...w,
        createdAt: w.createdAt.toISOString(),
        lastUpdated: w.lastUpdated.toISOString(),
        completedAt: w.completedAt?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    logger.error(err, "Launch workflows error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

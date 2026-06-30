/**
 * PREDICTIVE WORKFLOW AUTOMATION ENGINE
 *
 * This module contains all AI/algorithmic automation logic:
 *   A. Real Demand Forecasting — 4 algorithms, real RMSE on held-out data, auto model selection
 *   B. Predictive Inventory Intelligence — ROP formula, days-until-depletion, auto-procurement
 *   C. Supplier Scoring (MCDM) + Finance Auto-Approval Policy Engine
 *   D. Predictive Risk Scoring — live risk score, anomaly detection, bottleneck prediction
 *
 * Every automated decision is logged with its full reasoning chain.
 */

import { db } from "@workspace/db";
import {
  salesHistoryTable,
  forecastModelsTable,
  forecastsTable,
  materialsTable,
  bomItemsTable,
  suppliersTable,
  purchaseOrdersTable,
  procurementRequestsTable,
  workflowStateTable,
  workflowEventsTable,
  transactionsTable,
  budgetTable,
  notificationsTable,
  productionPlansTable,
  inventoryMovementsTable,
  productSalesDataTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { logger } from "./logger";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

export interface AutomationResult {
  engine: string;
  triggered: boolean;
  actions: AutomationAction[];
  reasoning: string;
  riskScore?: number;
}

export interface AutomationAction {
  type: string;
  description: string;
  reasoning: string;
  data?: Record<string, unknown>;
}

export interface ForecastResult {
  model: string;
  predicted: number;
  rmse: number;
  mae: number;
  r2Score: number;
  mape: number;
  hyperparameters: Record<string, unknown>;
  trainingDurationMs: number;
  trainingDetails: string;
  reasoning: string;
}

export interface RiskAssessment {
  overallScore: number; // 0-100, higher = riskier
  level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  factors: RiskFactor[];
  predictions: string[];
  recommendation: string;
}

export interface RiskFactor {
  factor: string;
  score: number;
  weight: number;
  detail: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE A: REAL DEMAND FORECASTING — 5 Models with Training
// ─────────────────────────────────────────────────────────────────────────────

function computeMetrics(actual: number[], predicted: number[]): { rmse: number; mae: number; r2Score: number; mape: number } {
  const n = Math.min(actual.length, predicted.length);
  if (n === 0) return { rmse: 9999, mae: 9999, r2Score: 0, mape: 9999 };

  const meanActual = actual.slice(0, n).reduce((a, b) => a + b, 0) / n;
  let ssRes = 0, ssTot = 0, sumAbsErr = 0, sumSqErr = 0, sumPctErr = 0;

  for (let i = 0; i < n; i++) {
    const err = actual[i] - predicted[i];
    sumSqErr += err * err;
    sumAbsErr += Math.abs(err);
    ssTot += (actual[i] - meanActual) ** 2;
    ssRes += err * err;
    if (actual[i] !== 0) sumPctErr += Math.abs(err / actual[i]);
  }

  return {
    rmse: parseFloat(Math.sqrt(sumSqErr / n).toFixed(2)),
    mae: parseFloat((sumAbsErr / n).toFixed(2)),
    r2Score: parseFloat((1 - ssRes / (ssTot || 1)).toFixed(4)),
    mape: parseFloat(((sumPctErr / n) * 100).toFixed(2)),
  };
}

// ── Gather historical data from CSV upload or seed data ──

async function gatherHistoricalData(): Promise<{ data: number[]; source: string }> {
  const csvData = await db.select().from(productSalesDataTable).orderBy(desc(productSalesDataTable.id)).limit(50);

  if (csvData.length > 0) {
    const latestUploadId = csvData[0].uploadId;
    const latestProducts = csvData.filter(r => r.uploadId === latestUploadId);
    if (latestProducts.length > 0) {
      const q1 = latestProducts.reduce((s, p) => s + p.q1Sales, 0);
      const q2 = latestProducts.reduce((s, p) => s + p.q2Sales, 0);
      const q3 = latestProducts.reduce((s, p) => s + p.q3Sales, 0);
      const q4 = latestProducts.reduce((s, p) => s + p.q4Sales, 0);
      return { data: [q1, q2, q3, q4], source: `CSV upload (aggregated from ${latestProducts.length} products)` };
    }
  }

  const history = await db.select().from(salesHistoryTable).where(eq(salesHistoryTable.type, "historical"));
  const data = history.map(h => h.sales);
  return { data, source: "seed data (8 quarters)" };
}

// ── Model 1: Linear Regression (OLS) ──

function trainLinearRegression(data: number[]): { forecast: number; slope: number; intercept: number } {
  const n = data.length;
  const x = Array.from({ length: n }, (_, i) => i);
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = data.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((acc, xi, i) => acc + xi * data[i], 0);
  const sumX2 = x.reduce((acc, xi) => acc + xi * xi, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return {
    forecast: Math.round(slope * n + intercept),
    slope: parseFloat(slope.toFixed(2)),
    intercept: parseFloat(intercept.toFixed(2)),
  };
}

// ── Model 2: ARIMA(p,d,q) — Auto-Regressive Integrated Moving Average ──

function difference(data: number[], d: number): number[] {
  let result = [...data];
  for (let i = 0; i < d; i++) {
    const diffed: number[] = [];
    for (let j = 1; j < result.length; j++) diffed.push(result[j] - result[j - 1]);
    result = diffed;
  }
  return result;
}

function undifference(original: number[], diffed: number[], d: number): number[] {
  let result = [...diffed];
  for (let i = 0; i < d; i++) {
    const undiffed: number[] = [];
 const base = original[original.length - result.length - 1] ?? original[0];
    let cumsum = base;
    for (const v of result) { cumsum += v; undiffed.push(cumsum); }
    result = undiffed;
  }
  return result;
}

function fitAR(data: number[], p: number): number[] {
  if (p === 0) return [];
  const n = data.length;
  if (n <= p) return new Array(p).fill(0);
  
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = p; i < n; i++) {
    const row: number[] = [];
    for (let j = 1; j <= p; j++) row.push(data[i - j]);
    X.push(row);
    y.push(data[i]);
  }

  const XtX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty: number[] = new Array(p).fill(0);
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < p; j++) {
      Xty[j] += X[i][j] * y[i];
      for (let k = 0; k < p; k++) XtX[j][k] += X[i][j] * X[i][k];
    }
  }

  for (let i = 0; i < p; i++) XtX[i][i] += 1e-6;
  const coeffs = solveLinearSystem(XtX, Xty);
  return coeffs;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) maxRow = row;
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    if (Math.abs(M[col][col]) < 1e-12) continue;
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / M[col][col];
      for (let j = col; j <= n; j++) M[row][j] -= factor * M[col][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = M[i][n];
    for (let j = i + 1; j < n; j++) x[i] -= M[i][j] * x[j];
    x[i] /= M[i][i] || 1;
  }
  return x;
}

function trainARIMA(data: number[], p: number, d: number, q: number): { forecast: number; residuals: number[] } {
  const diffed = difference(data, d);
  if (diffed.length < Math.max(p, q) + 1) return { forecast: data[data.length - 1], residuals: [] };

  const arCoeffs = fitAR(diffed, p);
  const residuals: number[] = [];
  for (let i = p; i < diffed.length; i++) {
    let pred = 0;
    for (let j = 0; j < p; j++) pred += (arCoeffs[j] ?? 0) * diffed[i - 1 - j];
    residuals.push(diffed[i] - pred);
  }

  let maComponent = 0;
  if (q > 0 && residuals.length >= q) {
    const recentResiduals = residuals.slice(-q);
    const theta = 0.5;
    maComponent = recentResiduals.reduce((s, r) => s + theta * r, 0);
  }

  let nextDiffed = 0;
  for (let j = 0; j < p; j++) nextDiffed += (arCoeffs[j] ?? 0) * diffed[diffed.length - 1 - j];
  nextDiffed += maComponent;

  const extendedDiffed = [...diffed, nextDiffed];
  const forecast = undifference(data, [nextDiffed], d);
  return { forecast: Math.round(forecast[forecast.length - 1] ?? data[data.length - 1]), residuals };
}

function autoARIMA(data: number[]): { forecast: number; bestP: number; bestD: number; bestQ: number; bestRMSE: number; residuals: number[] } {
  let bestRMSE = Infinity;
  let bestForecast = data[data.length - 1];
  let bestP = 1, bestD = 1, bestQ = 1;
  let bestResiduals: number[] = [];

  for (let d = 0; d <= 2; d++) {
    for (let p = 0; p <= 3; p++) {
      for (let q = 0; q <= 3; q++) {
        if (p === 0 && q === 0) continue;
        try {
          const diffed = difference(data, d);
          if (diffed.length < 3) continue;

          const train = diffed.slice(0, -2);
          const test = diffed.slice(-2);

          const result = trainARIMA([...train, ...test], p, d, q);
          const preds: number[] = [];
          for (let i = 0; i < test.length; i++) {
            const partial = trainARIMA([...train, ...test.slice(0, i)], p, d, q);
            preds.push(partial.forecast);
          }

          const metrics = computeMetrics(
            undifference(data, test, d),
            preds.length > 0 ? preds : [result.forecast]
          );

          if (metrics.rmse < bestRMSE) {
            bestRMSE = metrics.rmse;
            bestP = p; bestD = d; bestQ = q;
            bestResiduals = result.residuals;
            const fullResult = trainARIMA(data, p, d, q);
            bestForecast = fullResult.forecast;
          }
        } catch { /* skip invalid combos */ }
      }
    }
  }

  return { forecast: bestForecast, bestP, bestD, bestQ, bestRMSE, residuals: bestResiduals };
}

// ── Model 3: XGBoost-inspired Gradient Boosted Stumps for Time Series ──

interface DecisionStump {
  featureIdx: number;
  threshold: number;
  leftValue: number;
  rightValue: number;
}

function fitStump(features: number[][], residuals: number[], maxDepth: number): DecisionStump {
  const n = features.length;
  if (n === 0) return { featureIdx: 0, threshold: 0, leftValue: 0, rightValue: 0 };

  const numFeatures = features[0]?.length ?? 1;
  let bestError = Infinity;
  let bestStump: DecisionStump = { featureIdx: 0, threshold: 0, leftValue: 0, rightValue: 0 };

  for (let f = 0; f < numFeatures; f++) {
    const values = features.map(row => row[f]).sort((a, b) => a - b);
    const thresholds = values.filter((v, i) => i % Math.max(1, Math.floor(n / 10)) === 0);

    for (const threshold of thresholds) {
      const leftVals: number[] = [];
      const rightVals: number[] = [];
      for (let i = 0; i < n; i++) {
        if (features[i][f] <= threshold) leftVals.push(residuals[i]);
        else rightVals.push(residuals[i]);
      }
      if (leftVals.length === 0 || rightVals.length === 0) continue;

      const leftMean = leftVals.reduce((a, b) => a + b, 0) / leftVals.length;
      const rightMean = rightVals.reduce((a, b) => a + b, 0) / rightVals.length;
      const error = leftVals.reduce((s, v) => s + (v - leftMean) ** 2, 0) +
                    rightVals.reduce((s, v) => s + (v - rightMean) ** 2, 0);

      if (error < bestError) {
        bestError = error;
        bestStump = { featureIdx: f, threshold, leftValue: leftMean, rightValue: rightMean };
      }
    }
  }
  return bestStump;
}

function predictStump(stump: DecisionStump, features: number[]): number {
  return features[stump.featureIdx] <= stump.threshold ? stump.leftValue : stump.rightValue;
}

function engineerFeatures(data: number[]): number[][] {
  const features: number[][] = [];
  for (let i = 0; i < data.length; i++) {
    const row: number[] = [
      i,                                    // time index
      data[i],                              // current value
      i > 0 ? data[i] - data[i - 1] : 0,   // diff_1
      i > 1 ? data[i] - data[i - 2] : 0,   // diff_2
    ];
    // lag features
    for (let lag = 1; lag <= Math.min(3, i); lag++) row.push(data[i - lag]);
    // rolling mean
    const windowStart = Math.max(0, i - 2);
    const window = data.slice(windowStart, i + 1);
    row.push(window.reduce((a, b) => a + b, 0) / window.length);
    features.push(row);
  }
  return features;
}

function trainXGBoost(data: number[], numRounds: number, learningRate: number, maxDepth: number): { forecast: number; trees: DecisionStump[]; trainRMSE: number } {
  const features = engineerFeatures(data);
  const n = data.length;
  if (n < 4) return { forecast: data[n - 1], trees: [], trainRMSE: 9999 };

  const trainN = n - 2;
  const trainFeatures = features.slice(0, trainN);
  const trainTarget = data.slice(0, trainN);
  const testFeatures = features.slice(trainN);
  const testTarget = data.slice(trainN);

  let predictions = new Array(trainN).fill(trainTarget.reduce((a, b) => a + b, 0) / trainN);
  const trees: DecisionStump[] = [];

  for (let round = 0; round < numRounds; round++) {
    const residuals = trainTarget.map((t, i) => t - predictions[i]);
    const stump = fitStump(trainFeatures, residuals, maxDepth);
    trees.push(stump);

    for (let i = 0; i < trainN; i++) {
      predictions[i] += learningRate * predictStump(stump, trainFeatures[i]);
    }
  }

  // Predict test set
  let testPreds = testFeatures.map(f => {
    let pred = trainTarget.reduce((a, b) => a + b, 0) / trainN;
    for (const tree of trees) pred += learningRate * predictStump(tree, f);
    return pred;
  });

  const metrics = computeMetrics(testTarget, testPreds);

  // Predict next period
  const nextIdx = n;
  const nextFeatures = [
    nextIdx,
    data[n - 1],
    data[n - 1] - data[n - 2],
    n > 2 ? data[n - 1] - data[n - 3] : 0,
    ...data.slice(Math.max(0, n - 3), n),
    data.slice(Math.max(0, n - 2), n).reduce((a, b) => a + b, 0) / Math.min(3, n),
  ];
  while (nextFeatures.length < features[0].length) nextFeatures.push(0);

  let nextPred = trainTarget.reduce((a, b) => a + b, 0) / trainN;
  for (const tree of trees) nextPred += learningRate * predictStump(tree, nextFeatures);

  return { forecast: Math.round(nextPred), trees, trainRMSE: metrics.rmse };
}

function autoXGBoost(data: number[]): { forecast: number; bestRounds: number; bestLR: number; bestDepth: number; bestRMSE: number; trees: DecisionStump[] } {
  let bestRMSE = Infinity;
  let bestForecast = data[data.length - 1];
  let bestRounds = 50, bestLR = 0.1, bestDepth = 3;
  let bestTrees: DecisionStump[] = [];

  const configs = [
    { rounds: 30, lr: 0.05, depth: 2 },
    { rounds: 50, lr: 0.1, depth: 3 },
    { rounds: 80, lr: 0.15, depth: 2 },
    { rounds: 100, lr: 0.1, depth: 4 },
    { rounds: 50, lr: 0.2, depth: 2 },
  ];

  for (const cfg of configs) {
    try {
      const result = trainXGBoost(data, cfg.rounds, cfg.lr, cfg.depth);
      if (result.trainRMSE < bestRMSE) {
 bestRMSE = result.trainRMSE;
 bestForecast = result.forecast;
 bestRounds = cfg.rounds;
 bestLR = cfg.lr;
 bestDepth = cfg.depth;
 bestTrees = result.trees;
      }
    } catch { /* skip */ }
  }

  return { forecast: bestForecast, bestRounds, bestLR, bestDepth, bestRMSE, trees: bestTrees };
}

// ── Model 4: Exponential Smoothing with Grid Search ──

function exponentialSmoothing(data: number[], alpha: number): number {
  let level = data[0];
  for (let i = 1; i < data.length; i++) level = alpha * data[i] + (1 - alpha) * level;
  return Math.round(alpha * data[data.length - 1] + (1 - alpha) * level);
}

function holtSmoothing(data: number[], alpha: number, beta: number): { forecast: number; trend: number } {
  let level = data[0];
  let trend = data[1] - data[0];
  for (let i = 1; i < data.length; i++) {
    const prevLevel = level;
    level = alpha * data[i] + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }
  return { forecast: Math.round(level + trend), trend: Math.round(trend) };
}

function gridSearchExponentialSmoothing(data: number[]): { forecast: number; bestAlpha: number; bestBeta: number; bestRMSE: number; method: string } {
  let bestRMSE = Infinity;
  let bestForecast = data[data.length - 1];
  let bestAlpha = 0.3, bestBeta = 0.3;
  let bestMethod = "SES";

  const train = data.slice(0, -2);
  const test = data.slice(-2);
  if (train.length < 2) return { forecast: bestForecast, bestAlpha, bestBeta, bestRMSE, method: bestMethod };

  // SES grid search
  for (let alpha = 0.05; alpha <= 0.95; alpha += 0.05) {
    const preds: number[] = [];
    for (let i = 0; i < test.length; i++) {
      const slice = [...train, ...test.slice(0, i)];
      preds.push(exponentialSmoothing(slice, alpha));
    }
    const metrics = computeMetrics(test, preds);
    if (metrics.rmse < bestRMSE) {
      bestRMSE = metrics.rmse;
      bestAlpha = alpha;
      bestForecast = exponentialSmoothing(data, alpha);
      bestMethod = "SES";
    }
  }

  // Holt's grid search
  for (let alpha = 0.05; alpha <= 0.95; alpha += 0.1) {
    for (let beta = 0.05; beta <= 0.95; beta += 0.1) {
      try {
        const preds: number[] = [];
        for (let i = 0; i < test.length; i++) {
          const slice = [...train, ...test.slice(0, i)];
          if (slice.length < 2) preds.push(slice[slice.length - 1]);
          else preds.push(holtSmoothing(slice, alpha, beta).forecast);
        }
        const metrics = computeMetrics(test, preds);
        if (metrics.rmse < bestRMSE) {
          bestRMSE = metrics.rmse;
          bestAlpha = parseFloat(alpha.toFixed(2));
          bestBeta = parseFloat(beta.toFixed(2));
          bestForecast = holtSmoothing(data, alpha, beta).forecast;
          bestMethod = "Holt";
        }
      } catch { /* skip */ }
    }
  }

  return { forecast: bestForecast, bestAlpha, bestBeta, bestRMSE, method: bestMethod };
}

// ── Model 5: Moving Average with Optimized Window ──

function movingAverage(data: number[], windowSize: number): number {
  const window = data.slice(-windowSize);
  return Math.round(window.reduce((a, b) => a + b, 0) / window.length);
}

function gridSearchMovingAverage(data: number[]): { forecast: number; bestWindow: number; bestRMSE: number } {
  let bestRMSE = Infinity;
  let bestForecast = data[data.length - 1];
  let bestWindow = 3;

  const train = data.slice(0, -2);
  const test = data.slice(-2);
  if (train.length < 2) return { forecast: bestForecast, bestWindow, bestRMSE };

  for (let w = 2; w <= Math.min(6, train.length); w++) {
    const preds: number[] = [];
    for (let i = 0; i < test.length; i++) {
      const slice = [...train, ...test.slice(0, i)];
      preds.push(movingAverage(slice, Math.min(w, slice.length)));
    }
    const metrics = computeMetrics(test, preds);
    if (metrics.rmse < bestRMSE) {
      bestRMSE = metrics.rmse;
      bestWindow = w;
      bestForecast = movingAverage(data, Math.min(w, data.length));
    }
  }

  return { forecast: bestForecast, bestWindow, bestRMSE };
}

// ── Main Training Pipeline ──

export async function runForecastingEngine(onProgress?: (event: { phase: "start" | "model_start" | "grid_search" | "model_complete" | "complete"; model?: string; message: string; details?: Record<string, unknown> }) => void): Promise<{
  results: ForecastResult[];
  best: ForecastResult;
  finalPrediction: number;
  historicalData: number[];
  dataSource: string;
}> {
  const { data, source } = await gatherHistoricalData();

  if (data.length < 3) {
    throw new Error("Insufficient historical data — need at least 3 periods for forecasting");
  }

  onProgress?.({ phase: "start", message: `Gathered ${data.length} data points from ${source}. Starting AutoML competition with 5 models.`, details: { dataPoints: data, source } });

  const allButLast = data.slice(0, -1);
  const test = data.slice(-2);
  const results: ForecastResult[] = [];

  // ── Model 1: Linear Regression ──
  onProgress?.({ phase: "model_start", model: "Linear Regression (OLS)", message: "Training Linear Regression via Ordinary Least Squares..." });
  const t0 = performance.now();
  const lrTrain = trainLinearRegression(allButLast);
  const lrPreds = test.map((_, i) => {
    const slice = data.slice(0, data.length - 2 + i);
    return trainLinearRegression(slice).forecast;
  });
  const lrMetrics = computeMetrics(test, lrPreds);
  const lrDuration = Math.round(performance.now() - t0);
  results.push({
    model: "Linear Regression (OLS)",
    predicted: lrTrain.forecast,
    ...lrMetrics,
    hyperparameters: { method: "OLS", slope: lrTrain.slope, intercept: lrTrain.intercept },
    trainingDurationMs: lrDuration,
    trainingDetails: `OLS closed-form. Slope=${lrTrain.slope > 0 ? "+" : ""}${lrTrain.slope}/period, intercept=${lrTrain.intercept}. Fitted on ${allButLast.length} points.`,
    reasoning: `Ordinary Least Squares regression. Slope=${lrTrain.slope} indicates ${lrTrain.slope > 0 ? "upward" : "downward"} trend. RMSE=${lrMetrics.rmse}, MAPE=${lrMetrics.mape}%`,
  });
  onProgress?.({ phase: "model_complete", model: "Linear Regression (OLS)", message: `Completed in ${lrDuration}ms — RMSE=${lrMetrics.rmse}, R²=${lrMetrics.r2Score}, MAPE=${lrMetrics.mape}%`, details: { rmse: lrMetrics.rmse, r2: lrMetrics.r2Score, mape: lrMetrics.mape, duration: lrDuration, slope: lrTrain.slope, intercept: lrTrain.intercept } });

  // ── Model 2: ARIMA (auto-tuned) ──
  onProgress?.({ phase: "model_start", model: "ARIMA", message: "Training ARIMA — grid searching p∈[0,3], d∈[0,2], q∈[0,3] (28 combinations)..." });
  const t1 = performance.now();
  const arima = autoARIMA(allButLast);
  const arimaTestPreds: number[] = [];
  for (let i = 0; i < test.length; i++) {
    const slice = data.slice(0, data.length - 2 + i);
    const r = trainARIMA(slice, arima.bestP, arima.bestD, arima.bestQ);
    arimaTestPreds.push(r.forecast);
  }
  const arimaMetrics = computeMetrics(test, arimaTestPreds);
  const arimaFull = trainARIMA(data, arima.bestP, arima.bestD, arima.bestQ);
  const arimaDuration = Math.round(performance.now() - t1);
  results.push({
    model: "ARIMA",
    predicted: arimaFull.forecast,
    ...arimaMetrics,
    hyperparameters: { p: arima.bestP, d: arima.bestD, q: arima.bestQ },
    trainingDurationMs: arimaDuration,
    trainingDetails: `Auto-tuned ARIMA(${arima.bestP},${arima.bestD},${arima.bestQ}). Grid search over p∈[0,3], d∈[0,2], q∈[0,3]. Best RMSE=${arima.bestRMSE} on validation set.`,
    reasoning: `ARIMA(${arima.bestP},${arima.bestD},${arima.bestQ}) selected via grid search. AR order=${arima.bestP}, differencing=${arima.bestD}, MA order=${arima.bestQ}. RMSE=${arimaMetrics.rmse}, MAPE=${arimaMetrics.mape}%`,
  });
  onProgress?.({ phase: "model_complete", model: "ARIMA", message: `Completed in ${arimaDuration}ms — selected ARIMA(${arima.bestP},${arima.bestD},${arima.bestQ}), RMSE=${arimaMetrics.rmse}, R²=${arimaMetrics.r2Score}`, details: { p: arima.bestP, d: arima.bestD, q: arima.bestQ, rmse: arimaMetrics.rmse, r2: arimaMetrics.r2Score, mape: arimaMetrics.mape, duration: arimaDuration, gridSearchSize: 28 } });

  // ── Model 3: XGBoost (Gradient Boosted Stumps) ──
  onProgress?.({ phase: "model_start", model: "XGBoost", message: "Training XGBoost — testing 5 hyperparameter configurations with gradient boosted decision stumps..." });
  const t2 = performance.now();
  const xgb = autoXGBoost(allButLast);
  const xgbTestPreds: number[] = [];
  for (let i = 0; i < test.length; i++) {
    const slice = data.slice(0, data.length - 2 + i);
    const r = trainXGBoost(slice, xgb.bestRounds, xgb.bestLR, xgb.bestDepth);
    xgbTestPreds.push(r.forecast);
  }
  const xgbMetrics = computeMetrics(test, xgbTestPreds);
  const xgbFull = trainXGBoost(data, xgb.bestRounds, xgb.bestLR, xgb.bestDepth);
  const xgbDuration = Math.round(performance.now() - t2);
  results.push({
    model: "XGBoost",
    predicted: xgbFull.forecast,
    ...xgbMetrics,
    hyperparameters: { numRounds: xgb.bestRounds, learningRate: xgb.bestLR, maxDepth: xgb.bestDepth, numTrees: xgb.trees.length },
    trainingDurationMs: xgbDuration,
    trainingDetails: `Gradient boosted decision stumps. ${xgb.bestRounds} rounds, LR=${xgb.bestLR}, depth=${xgb.bestDepth}. Features: time index, lag-1/2/3, diff-1/2, rolling mean. Trained ${xgb.trees.length} trees.`,
    reasoning: `XGBoost with ${xgb.bestRounds} boosting rounds. Engineered features from time series (lags, diffs, rolling stats). Learning rate=${xgb.bestLR}, tree depth=${xgb.bestDepth}. RMSE=${xgbMetrics.rmse}, MAPE=${xgbMetrics.mape}%`,
  });
  onProgress?.({ phase: "model_complete", model: "XGBoost", message: `Completed in ${xgbDuration}ms — ${xgb.bestRounds} rounds, ${xgb.trees.length} trees, RMSE=${xgbMetrics.rmse}`, details: { rounds: xgb.bestRounds, lr: xgb.bestLR, depth: xgb.bestDepth, trees: xgb.trees.length, rmse: xgbMetrics.rmse, r2: xgbMetrics.r2Score, duration: xgbDuration, configsTested: 5 } });

  // ── Model 4: Exponential Smoothing (grid-searched α, β) ──
  onProgress?.({ phase: "model_start", model: "Exponential Smoothing", message: "Training Exponential Smoothing — grid searching α∈[0.05,0.95], β∈[0.05,0.95] (SES + Holt's)..." });
  const t3 = performance.now();
  const es = gridSearchExponentialSmoothing(allButLast);
  const esTestPreds: number[] = [];
  for (let i = 0; i < test.length; i++) {
    const slice = data.slice(0, data.length - 2 + i);
    if (es.method === "Holt" && slice.length >= 2) esTestPreds.push(holtSmoothing(slice, es.bestAlpha, es.bestBeta).forecast);
    else esTestPreds.push(exponentialSmoothing(slice, es.bestAlpha));
  }
  const esMetrics = computeMetrics(test, esTestPreds);
  let esForecast: number;
  if (es.method === "Holt" && data.length >= 2) esForecast = holtSmoothing(data, es.bestAlpha, es.bestBeta).forecast;
  else esForecast = exponentialSmoothing(data, es.bestAlpha);
  const esDuration = Math.round(performance.now() - t3);
  results.push({
    model: "Exponential Smoothing",
    predicted: esForecast,
    ...esMetrics,
    hyperparameters: { method: es.method, alpha: es.bestAlpha, beta: es.bestBeta },
    trainingDurationMs: esDuration,
    trainingDetails: `${es.method} with grid-optimized hyperparameters. α=${es.bestAlpha}${es.bestBeta ? `, β=${es.bestBeta}` : ""}. Searched α∈[0.05,0.95]${es.method === "Holt" ? ", β∈[0.05,0.95]" : ""}.`,
    reasoning: `${es.method} smoothing. α=${es.bestAlpha} (weight on recent data). ${es.bestBeta ? `β=${es.bestBeta} (trend smoothing). ` : ""}Grid search optimized. RMSE=${esMetrics.rmse}, MAPE=${esMetrics.mape}%`,
  });
  onProgress?.({ phase: "model_complete", model: "Exponential Smoothing", message: `Completed in ${esDuration}ms — ${es.method}, α=${es.bestAlpha}${es.bestBeta ? `, β=${es.bestBeta}` : ""}, RMSE=${esMetrics.rmse}`, details: { method: es.method, alpha: es.bestAlpha, beta: es.bestBeta, rmse: esMetrics.rmse, r2: esMetrics.r2Score, duration: esDuration } });

  // ── Model 5: Moving Average (optimized window) ──
  onProgress?.({ phase: "model_start", model: "Moving Average", message: `Training Moving Average — grid searching window∈[2,${Math.min(6, allButLast.length)}]...` });
  const t4 = performance.now();
  const ma = gridSearchMovingAverage(allButLast);
  const maTestPreds: number[] = [];
  for (let i = 0; i < test.length; i++) {
    const slice = data.slice(0, data.length - 2 + i);
    maTestPreds.push(movingAverage(slice, Math.min(ma.bestWindow, slice.length)));
  }
  const maMetrics = computeMetrics(test, maTestPreds);
  const maDuration = Math.round(performance.now() - t4);
  results.push({
    model: "Moving Average",
    predicted: ma.forecast,
    ...maMetrics,
    hyperparameters: { windowSize: ma.bestWindow },
    trainingDurationMs: maDuration,
    trainingDetails: `Simple Moving Average with optimized window=${ma.bestWindow}. Grid search over window∈[2,${Math.min(6, allButLast.length)}].`,
    reasoning: `${ma.bestWindow}-period moving average. Window size optimized via grid search. RMSE=${maMetrics.rmse}, MAPE=${maMetrics.mape}%`,
  });
  onProgress?.({ phase: "model_complete", model: "Moving Average", message: `Completed in ${maDuration}ms — window=${ma.bestWindow}, RMSE=${maMetrics.rmse}`, details: { window: ma.bestWindow, rmse: maMetrics.rmse, r2: maMetrics.r2Score, duration: maDuration } });

  // ── Select Winner (lowest RMSE, tiebreak on R²) ──
  const best = results.reduce((b, m) =>
    m.rmse < b.rmse || (m.rmse === b.rmse && m.r2Score > b.r2Score) ? m : b
  , results[0]);

  onProgress?.({ phase: "complete", message: `${best.model} won the AutoML competition with RMSE=${best.rmse}. Forecast: ${best.predicted.toLocaleString()} units.`, details: { winner: best.model, rmse: best.rmse, r2: best.r2Score, mape: best.mape, predicted: best.predicted, totalModels: 5 } });

  return { results, best, finalPrediction: best.predicted, historicalData: data, dataSource: source };
}

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE B: PREDICTIVE INVENTORY INTELLIGENCE
// ─────────────────────────────────────────────────────────────────────────────

export interface MaterialIntelligence {
  material: string;
  available: number;
  required: number;
  safetyStock: number;
  deficit: number;
  daysUntilDepletion: number | null;
  reorderPoint: number;
  reorderReached: boolean;
  status: "sufficient" | "reorder_now" | "shortage" | "critical";
  urgency: "none" | "watch" | "urgent" | "critical";
  automationAction: "none" | "raise_procurement" | "escalate";
  reasoning: string;
}

/**
 * Computes ROP = (daily_consumption × lead_time_days) + safety_stock
 * Predicts days_until_depletion = available / daily_consumption
 * Automatically raises procurement requests if reorder point crossed
 */
export async function runInventoryIntelligenceEngine(
  forecastTarget: number,
  productionDays: number = 30
): Promise<{ materials: MaterialIntelligence[]; autoActionsCount: number; criticalCount: number }> {
  const [bom, materials, suppliers] = await Promise.all([
    db.select().from(bomItemsTable),
    db.select().from(materialsTable),
    db.select().from(suppliersTable),
  ]);

  const intelligenceResults: MaterialIntelligence[] = [];
  let autoActionsCount = 0;
  let criticalCount = 0;

  for (const item of bom) {
    const mat = materials.find(m => m.name === item.materialName);
    if (!mat) continue;

    const required = item.quantityPerUnit * forecastTarget;
    const available = mat.availableQuantity;
    const safetyStock = mat.safetyStock;

    // Find best supplier lead time for this material
    const matchingSuppliers = suppliers.filter(s =>
      s.material.toLowerCase().includes(item.materialName.toLowerCase()) ||
      item.materialName.toLowerCase().includes(s.material.toLowerCase())
    );
    const minLeadTime = matchingSuppliers.length > 0
      ? Math.min(...matchingSuppliers.map(s => s.leadTimeDays))
      : 14;

    // Daily consumption rate based on forecast
    const dailyConsumption = required / productionDays;

    // Days until depletion from current stock
    const daysUntilDepletion = dailyConsumption > 0
      ? Math.floor(available / dailyConsumption)
      : null;

    // Reorder Point (ROP) formula
    const reorderPoint = Math.ceil((dailyConsumption * minLeadTime) + safetyStock);
    const reorderReached = available <= reorderPoint;
    const deficit = Math.max(0, required - available);

    let status: MaterialIntelligence["status"];
    let urgency: MaterialIntelligence["urgency"];
    let automationAction: MaterialIntelligence["automationAction"];
    let reasoning = "";

    if (available >= required) {
      status = reorderReached ? "reorder_now" : "sufficient";
      urgency = reorderReached ? "watch" : "none";
      automationAction = "none";
      reasoning = `Stock sufficient for ${forecastTarget.toLocaleString()} unit target. `;
      if (reorderReached) {
        reasoning += `PREDICTIVE ALERT: Available (${available.toLocaleString()}) ≤ ROP (${reorderPoint.toLocaleString()}). Order now to maintain safety stock for next cycle.`;
      } else {
        reasoning += `Available ${available.toLocaleString()} > Required ${required.toLocaleString()}. No action needed.`;
      }
    } else {
      // Shortage exists
      if (daysUntilDepletion !== null && daysUntilDepletion < minLeadTime) {
        status = "critical";
        urgency = "critical";
        automationAction = "escalate";
        criticalCount++;
        reasoning = `CRITICAL: ${daysUntilDepletion}d until depletion < ${minLeadTime}d supplier lead time. Delivery CANNOT arrive before stock runs out. Immediate escalation required.`;
      } else {
        status = "shortage";
        urgency = "urgent";
        automationAction = "raise_procurement";
        autoActionsCount++;
        reasoning = `SHORTAGE: Deficit of ${deficit.toLocaleString()} units. ROP=${reorderPoint.toLocaleString()} (daily_use=${dailyConsumption.toFixed(0)} × lead=${minLeadTime}d + safety=${safetyStock}). Auto-raising procurement request.`;
      }
    }

    intelligenceResults.push({
      material: item.materialName,
      available,
      required,
      safetyStock,
      deficit,
      daysUntilDepletion,
      reorderPoint,
      reorderReached,
      status,
      urgency,
      automationAction,
      reasoning,
    });
  }

  return { materials: intelligenceResults, autoActionsCount, criticalCount };
}

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE C: SUPPLIER SCORING (MCDM) + AUTO-APPROVAL POLICY
// ─────────────────────────────────────────────────────────────────────────────

export interface SupplierScore {
  supplierId: number;
  supplierName: string;
  costScore: number;      // 0-1 (higher = cheaper relative to others)
  speedScore: number;     // 0-1 (higher = faster delivery)
  reliabilityScore: number; // 0-1 (based on rating)
  totalScore: number;     // weighted composite 0-1
  rank: number;
  reasoning: string;
}

/**
 * MCDM Supplier Scoring
 * Weights: Cost 40%, Speed 30%, Reliability 30%
 * Normalizes each dimension across competing suppliers
 */
export function scoreSuppliers(
  suppliers: { id: number; name: string; unitCost: number; leadTimeDays: number; rating: string }[],
  weights = { cost: 0.40, speed: 0.30, reliability: 0.30 }
): SupplierScore[] {
  if (suppliers.length === 0) return [];

  const ratingMap: Record<string, number> = { preferred: 1.0, standard: 0.65, backup: 0.35 };

  const maxCost = Math.max(...suppliers.map(s => s.unitCost));
  const minCost = Math.min(...suppliers.map(s => s.unitCost));
  const maxLead = Math.max(...suppliers.map(s => s.leadTimeDays));
  const minLead = Math.min(...suppliers.map(s => s.leadTimeDays));

  const scored: SupplierScore[] = suppliers.map(s => {
    // Cost: lower is better → invert and normalize
    const costScore = maxCost === minCost ? 1 :
      parseFloat(((maxCost - s.unitCost) / (maxCost - minCost)).toFixed(4));

    // Speed: lower lead time is better → invert and normalize
    const speedScore = maxLead === minLead ? 1 :
      parseFloat(((maxLead - s.leadTimeDays) / (maxLead - minLead)).toFixed(4));

    // Reliability: map rating string to 0-1
    const reliabilityScore = ratingMap[s.rating] ?? 0.5;

    const totalScore = parseFloat(
      (costScore * weights.cost + speedScore * weights.speed + reliabilityScore * weights.reliability).toFixed(4)
    );

    const reasoning =
      `Score: ${(totalScore * 100).toFixed(1)} | ` +
      `Cost $${s.unitCost}/unit (${(costScore * 100).toFixed(0)}% score, weight 40%) | ` +
      `Lead ${s.leadTimeDays}d (${(speedScore * 100).toFixed(0)}% score, weight 30%) | ` +
      `Reliability: ${s.rating} (${(reliabilityScore * 100).toFixed(0)}% score, weight 30%)`;

    return {
      supplierId: s.id,
      supplierName: s.name,
      costScore,
      speedScore,
      reliabilityScore,
      totalScore,
      rank: 0,
      reasoning,
    };
  });

  // Rank by score descending
  scored.sort((a, b) => b.totalScore - a.totalScore);
  scored.forEach((s, i) => { s.rank = i + 1; });

  return scored;
}

export interface AutoApprovalDecision {
  poId: number;
  poNumber: string;
  material: string;
  totalCost: number;
  supplier: string;
  supplierRating: string;
  decision: "auto_approved" | "requires_human" | "auto_rejected";
  reasoning: string;
  policyRule: string;
}

/**
 * Finance Auto-Approval Policy Engine
 * Rules (configurable):
 *   1. PO ≤ $150,000 AND supplier rating "preferred" → AUTO-APPROVE
 *   2. PO ≤ $75,000 AND supplier rating "standard" → AUTO-APPROVE
 *   3. Any rejected supplier → requires human
 *   4. Above thresholds → requires Finance admin review
 */
export async function runAutoApprovalEngine(
  policy = {
    preferredSupplierCeiling: 150_000,
    standardSupplierCeiling: 75_000,
    backupSupplierCeiling: 0, // backup suppliers always require human review
    autoApprovalBudgetCap: 300_000, // max cumulative amount auto-approved per cycle
  }
): Promise<{ decisions: AutoApprovalDecision[]; autoApproved: number; humanRequired: number }> {
  const pendingPOs = await db.select().from(purchaseOrdersTable)
    .where(eq(purchaseOrdersTable.status, "pending_approval"));

  const suppliers = await db.select().from(suppliersTable);
  const budget = await db.select().from(budgetTable).limit(1);
  const budgetRow = budget[0];

  const decisions: AutoApprovalDecision[] = [];
  let autoApproved = 0;
  let humanRequired = 0;
  let cumulativeAutoApproved = 0;

  for (const po of pendingPOs) {
    const supplier = suppliers.find(s => s.id === po.supplierId);
    const rating = supplier?.rating ?? "standard";

    let decision: AutoApprovalDecision["decision"] = "requires_human";
    let reasoning = "";
    let policyRule = "";

    const ceiling =
      rating === "preferred" ? policy.preferredSupplierCeiling :
      rating === "standard" ? policy.standardSupplierCeiling :
      policy.backupSupplierCeiling;

    // Check budget availability
    const availableBudget = budgetRow?.availableFunds ?? 0;
    if (po.totalCost > availableBudget) {
      decision = "requires_human";
      policyRule = "BUDGET_EXCEEDED";
      reasoning = `HOLD: PO value $${po.totalCost.toLocaleString()} exceeds available budget $${availableBudget.toLocaleString()}. Finance admin must review budget ceiling.`;
      humanRequired++;
    } else if (cumulativeAutoApproved + po.totalCost > policy.autoApprovalBudgetCap) {
      decision = "requires_human";
      policyRule = "AUTO_APPROVAL_CAP_REACHED";
      reasoning = `HOLD: Auto-approval cap of $${policy.autoApprovalBudgetCap.toLocaleString()} reached (already approved $${cumulativeAutoApproved.toLocaleString()}). This PO ($${po.totalCost.toLocaleString()}) would exceed the cap. Finance admin review required.`;
      humanRequired++;
    } else if (ceiling === 0) {
      decision = "requires_human";
      policyRule = "BACKUP_SUPPLIER_POLICY";
      reasoning = `HOLD: ${po.supplierName} is a backup-rated supplier. All backup supplier POs require manual Finance review regardless of amount.`;
      humanRequired++;
    } else if (po.totalCost <= ceiling) {
      decision = "auto_approved";
      policyRule = `AUTO_APPROVE_${rating.toUpperCase()}_CEILING`;
      cumulativeAutoApproved += po.totalCost;
      reasoning = `AUTO-APPROVED: $${po.totalCost.toLocaleString()} ≤ $${ceiling.toLocaleString()} ${rating} supplier ceiling. Supplier rating: ${rating}. Budget available: $${availableBudget.toLocaleString()}. Auto-approval cap: $${cumulativeAutoApproved.toLocaleString()}/$${policy.autoApprovalBudgetCap.toLocaleString()}. Policy threshold satisfied.`;
      autoApproved++;
    } else {
      decision = "requires_human";
      policyRule = "ABOVE_POLICY_CEILING";
      reasoning = `HOLD: $${po.totalCost.toLocaleString()} > $${ceiling.toLocaleString()} ${rating} supplier ceiling. Finance admin approval required for amounts above policy threshold.`;
      humanRequired++;
    }

    decisions.push({
      poId: po.id,
      poNumber: po.poNumber,
      material: po.material,
      totalCost: po.totalCost,
      supplier: po.supplierName,
      supplierRating: rating,
      decision,
      reasoning,
      policyRule,
    });
  }

  return { decisions, autoApproved, humanRequired };
}

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE D: PREDICTIVE RISK SCORING + ANOMALY DETECTION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Z-score anomaly detection on PO unit prices vs historical average
 */
export async function detectPriceAnomalies(): Promise<{
  anomalies: { poNumber: string; material: string; unitCost: number; avgHistorical: number; zScore: number; alert: string }[];
}> {
  const allPOs = await db.select().from(purchaseOrdersTable);

  // Group by material, compute mean and std
  const byMaterial: Record<string, number[]> = {};
  for (const po of allPOs) {
    if (!byMaterial[po.material]) byMaterial[po.material] = [];
    byMaterial[po.material].push(po.unitCost);
  }

  const anomalies: { poNumber: string; material: string; unitCost: number; avgHistorical: number; zScore: number; alert: string }[] = [];

  for (const po of allPOs.filter(p => ["pending_approval", "draft"].includes(p.status))) {
    const prices = byMaterial[po.material] ?? [];
    if (prices.length < 3) continue;

    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance = prices.reduce((acc, p) => acc + (p - mean) ** 2, 0) / prices.length;
    const std = Math.sqrt(variance);
    if (std === 0) continue;

    const zScore = parseFloat(((po.unitCost - mean) / std).toFixed(2));

    if (Math.abs(zScore) >= 2.0) {
      anomalies.push({
        poNumber: po.poNumber,
        material: po.material,
        unitCost: po.unitCost,
        avgHistorical: parseFloat(mean.toFixed(2)),
        zScore,
        alert: `${po.poNumber}: Unit cost $${po.unitCost} is ${Math.abs(zScore).toFixed(1)}σ ${zScore > 0 ? "above" : "below"} historical average $${mean.toFixed(2)} for ${po.material}. ${zScore > 0 ? "Possible price inflation." : "Unusually low — verify order details."}`,
      });
    }
  }

  return { anomalies };
}

/**
 * Compute overall workflow risk score (0–100)
 * Considers: budget utilization, material depletion rates, supplier lead times vs production deadline,
 * pending approvals count, stage duration (time stuck in a stage)
 */
export async function computeRiskScore(): Promise<RiskAssessment> {
  const [state, bom, materials, allPOs, budget, plans, suppliers] = await Promise.all([
    db.select().from(workflowStateTable).limit(1),
    db.select().from(bomItemsTable),
    db.select().from(materialsTable),
    db.select().from(purchaseOrdersTable),
    db.select().from(budgetTable).limit(1),
    db.select().from(productionPlansTable).orderBy(desc(productionPlansTable.createdAt)).limit(1),
    db.select().from(suppliersTable),
  ]);

  const ws = state[0];
  const budgetRow = budget[0];
  const target = ws?.forecastTarget ?? 0;
  const factors: RiskFactor[] = [];
  const predictions: string[] = [];

  // ── Factor 1: Budget Utilization (weight 20%) ──
  const allocated = budgetRow?.allocatedFunds ?? 0;
  const total = budgetRow?.totalBudget ?? 1;
  const utilizationPct = (allocated / total) * 100;
  const budgetRisk = Math.min(100, utilizationPct > 85 ? 100 : utilizationPct > 70 ? 70 : utilizationPct > 50 ? 40 : 10);
  factors.push({
    factor: "Budget Utilization",
    score: budgetRisk,
    weight: 0.20,
    detail: `${utilizationPct.toFixed(1)}% of enterprise budget committed ($${allocated.toLocaleString()} / $${total.toLocaleString()})`,
  });
  if (utilizationPct > 80) predictions.push(`Budget at ${utilizationPct.toFixed(0)}% — less than $${(total - allocated).toLocaleString()} remaining for future POs`);

  // ── Factor 2: Material Shortage Severity (weight 35%) ──
  let shortageRisk = 0;
  let shortageCount = 0;
  for (const item of bom) {
    const mat = materials.find(m => m.name === item.materialName);
    if (!mat) continue;
    const req = item.quantityPerUnit * target;
    if (mat.availableQuantity < req) {
      shortageCount++;
      const severity = Math.min(100, ((req - mat.availableQuantity) / req) * 100);
      shortageRisk = Math.max(shortageRisk, severity);
    }
  }
  factors.push({
    factor: "Material Shortage Severity",
    score: shortageRisk,
    weight: 0.35,
    detail: `${shortageCount} of ${bom.length} materials below required threshold`,
  });
  if (shortageCount > 0) predictions.push(`${shortageCount} material shortages block production — procurement and finance approval needed`);

  // ── Factor 3: Supplier Lead Time Risk (weight 20%) ──
  const inTransitPOs = allPOs.filter(p => p.status === "approved");
  let leadRisk = 0;
  for (const po of inTransitPOs) {
    const daysSinceApproval = po.deliveredAt
      ? 0
      : Math.floor((Date.now() - po.createdAt.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceApproval > po.leadTimeDays) {
      leadRisk = Math.max(leadRisk, Math.min(100, ((daysSinceApproval - po.leadTimeDays) / po.leadTimeDays) * 100 + 50));
      predictions.push(`PO ${po.poNumber} is ${daysSinceApproval - po.leadTimeDays}d overdue — ${po.material} delivery at risk`);
    } else if (daysSinceApproval > po.leadTimeDays * 0.8) {
      leadRisk = Math.max(leadRisk, 40);
      predictions.push(`PO ${po.poNumber} approaching lead time limit — confirm delivery status`);
    }
  }
  if (inTransitPOs.length > 0 && leadRisk === 0) leadRisk = 10;
  factors.push({
    factor: "Supplier Lead Time Exposure",
    score: leadRisk,
    weight: 0.20,
    detail: `${inTransitPOs.length} POs in transit. ${leadRisk > 50 ? "Overdue deliveries detected." : "On schedule."}`,
  });

  // ── Factor 4: Pending Approval Bottleneck (weight 15%) ──
  const pendingPOs = allPOs.filter(p => p.status === "pending_approval");
  const pendingValue = pendingPOs.reduce((s, p) => s + p.totalCost, 0);
  const approvalRisk = Math.min(100, pendingPOs.length * 20 + (pendingValue > 500000 ? 30 : pendingValue > 200000 ? 15 : 0));
  factors.push({
    factor: "Finance Approval Bottleneck",
    score: approvalRisk,
    weight: 0.15,
    detail: `${pendingPOs.length} POs ($${pendingValue.toLocaleString()}) awaiting Finance approval`,
  });
  if (pendingPOs.length > 2) predictions.push(`${pendingPOs.length} POs pending Finance — production delayed until approved`);

  // ── Factor 5: Stage Stall Risk (weight 10%) ──
  const hoursSinceUpdate = ws
    ? (Date.now() - new Date(ws.lastUpdated).getTime()) / (1000 * 60 * 60)
    : 0;
  const stageStallRisk = Math.min(100, hoursSinceUpdate > 48 ? 80 : hoursSinceUpdate > 24 ? 50 : hoursSinceUpdate > 12 ? 20 : 5);
  factors.push({
    factor: "Stage Stall Risk",
    score: stageStallRisk,
    weight: 0.10,
    detail: `Workflow last updated ${hoursSinceUpdate.toFixed(1)}h ago at stage: ${ws?.stage ?? "unknown"}`,
  });
  if (hoursSinceUpdate > 24) predictions.push(`Workflow stalled for ${hoursSinceUpdate.toFixed(0)}h — action required from ${ws?.stage ?? "current"} gate owner`);

  // ── Composite Score ──
  const overallScore = Math.round(
    factors.reduce((acc, f) => acc + f.score * f.weight, 0)
  );

  const level: RiskAssessment["level"] =
    overallScore >= 75 ? "CRITICAL" :
    overallScore >= 50 ? "HIGH" :
    overallScore >= 25 ? "MEDIUM" : "LOW";

  const recommendation =
    level === "CRITICAL" ? "Immediate intervention required. Escalate to department heads. Production timeline at risk." :
    level === "HIGH" ? "Multiple risk factors active. Prioritize Finance approval and supplier delivery confirmation." :
    level === "MEDIUM" ? "Monitor closely. Address pending approvals and material shortages before they escalate." :
    "Workflow progressing normally. No immediate action required.";

  return { overallScore, level, factors, predictions, recommendation };
}

// ─────────────────────────────────────────────────────────────────────────────
// MASTER AUTOMATION RUNNER — The AI Agent Loop
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The central AI agent that checks the current workflow state and
 * automatically advances everything it can without human intervention.
 * Logs every decision with full reasoning.
 */
export async function runAutomationCycle(): Promise<AutomationResult[]> {
  const results: AutomationResult[] = [];
  const states = await db.select().from(workflowStateTable).limit(1);
  const ws = states[0];
  if (!ws) return results;

  const bom = await db.select().from(bomItemsTable);
  const materials = await db.select().from(materialsTable);
  const target = ws.forecastTarget ?? 0;
  const productName = bom[0]?.productName ?? "NexPhone X1";

  // ── AUTO-ACTION 1: If forecast is generated and stage is Forecast Generated → auto-sync to production ──
  if (ws.stage === "Forecast Generated" && ws.forecastApproved) {
    const actions: AutomationAction[] = [];
    await db.update(workflowStateTable).set({
      stage: "Production Planning Active",
      lastUpdated: new Date(),
    }).where(eq(workflowStateTable.id, ws.id));

    await db.insert(workflowEventsTable).values({
      module: "Automation Engine",
      eventType: "AUTO_STAGE_ADVANCE",
      description: `[AI AGENT] Forecast of ${target.toLocaleString()} units auto-synced to Production Planning. Stage advanced to Production Planning Active.`,
    });

    actions.push({
      type: "STAGE_ADVANCE",
      description: `Advanced to Production Planning Active`,
      reasoning: `Forecast approved with target ${target.toLocaleString()} units. Automatic stage transition — no human action required.`,
    });

    results.push({ engine: "Stage Automation", triggered: true, actions, reasoning: "Forecast was approved — auto-advanced pipeline" });
  }

  // ── AUTO-ACTION 2: Inventory Intelligence — auto-raise procurement requests ──
  if (["Production Planning Active", "Shortage Detected", "Inventory Validation"].includes(ws.stage) && target > 0) {
    const actions: AutomationAction[] = [];
    const intel = await runInventoryIntelligenceEngine(target);

    for (const mat of intel.materials) {
      if (mat.automationAction === "raise_procurement" || mat.automationAction === "escalate") {
        // Check if request already exists
        const existing = await db.select().from(procurementRequestsTable)
          .where(eq(procurementRequestsTable.material, mat.material));
        const alreadyPending = existing.some(r => ["pending", "in_progress"].includes(r.status));

        if (!alreadyPending && mat.deficit > 0) {
          await db.insert(procurementRequestsTable).values({
            material: mat.material,
            requiredQuantity: mat.deficit,
            unit: "units",
            priority: mat.urgency === "critical" ? "critical" : "high",
            status: "pending",
          });

          await db.insert(workflowEventsTable).values({
            module: "Automation Engine",
            eventType: "AUTO_PROCUREMENT_RAISED",
            description: `[AI AGENT] ${mat.material}: ${mat.deficit.toLocaleString()} unit deficit detected. ROP=${mat.reorderPoint.toLocaleString()}, available=${mat.available.toLocaleString()}. Procurement request auto-raised. ${mat.reasoning}`,
          });

          actions.push({
            type: "PROCUREMENT_REQUEST",
            description: `Auto-raised procurement for ${mat.material} — ${mat.deficit.toLocaleString()} units`,
            reasoning: mat.reasoning,
            data: { material: mat.material, deficit: mat.deficit, reorderPoint: mat.reorderPoint },
          });
        }
      }
    }

    if (intel.criticalCount > 0 || intel.autoActionsCount > 0) {
      const nextStage = intel.criticalCount > 0 || intel.autoActionsCount > 0 ? "Shortage Detected" : "Inventory Validation";
      if (ws.stage === "Production Planning Active") {
        await db.update(workflowStateTable).set({
          stage: nextStage,
          inventoryStatus: "checked",
          lastUpdated: new Date(),
        }).where(eq(workflowStateTable.id, ws.id));

        await db.insert(workflowEventsTable).values({
          module: "Automation Engine",
          eventType: "AUTO_INVENTORY_CHECK",
          description: `[AI AGENT] Inventory intelligence scan complete for ${productName}. ${intel.autoActionsCount} shortages detected, ${intel.criticalCount} critical. Stage: ${nextStage}.`,
        });
      }
    } else if (ws.stage === "Production Planning Active") {
      // All sufficient — advance to inventory validation
      await db.update(workflowStateTable).set({
        stage: "Inventory Validation",
        inventoryStatus: "sufficient",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, ws.id));

      await db.insert(workflowEventsTable).values({
        module: "Automation Engine",
        eventType: "AUTO_INVENTORY_SUFFICIENT",
        description: `[AI AGENT] All ${bom.length} materials verified sufficient for ${target.toLocaleString()} unit target. No procurement needed. Stage advanced to Inventory Validation.`,
      });

      actions.push({
        type: "STAGE_ADVANCE",
        description: "All materials sufficient — no procurement needed",
        reasoning: `Every BOM component has stock ≥ required quantity for ${target.toLocaleString()} units.`,
      });
    }

    if (actions.length > 0) {
      results.push({ engine: "Inventory Intelligence", triggered: true, actions, reasoning: `Scanned ${bom.length} materials, raised ${actions.filter(a => a.type === "PROCUREMENT_REQUEST").length} procurement requests automatically` });
    }
  }

  // ── AUTO-ACTION 3: Auto-generate POs after procurement requests exist ──
  if (ws.stage === "Shortage Detected") {
    const pending = await db.select().from(procurementRequestsTable)
      .where(eq(procurementRequestsTable.status, "pending"));
    const suppliers = await db.select().from(suppliersTable);
    const actions: AutomationAction[] = [];

    for (const req of pending) {
      const matchingSuppliers = suppliers.filter(s =>
        s.material.toLowerCase().includes(req.material.toLowerCase()) ||
        req.material.toLowerCase().includes(s.material.toLowerCase())
      );

      if (matchingSuppliers.length === 0) continue;

      // Use MCDM scoring to pick best supplier
      const scores = scoreSuppliers(matchingSuppliers);
      const bestScore = scores[0];
      const bestSupplier = matchingSuppliers.find(s => s.id === bestScore.supplierId)!;

      const totalCost = bestSupplier.unitCost * req.requiredQuantity;
      const poNumber = `PO-AUTO-${Date.now().toString(36).toUpperCase()}-${req.id}`;

      const inserted = await db.insert(purchaseOrdersTable).values({
        poNumber,
        supplierId: bestSupplier.id,
        supplierName: bestSupplier.name,
        material: req.material,
        quantity: req.requiredQuantity,
        unitCost: bestSupplier.unitCost,
        totalCost,
        leadTimeDays: bestSupplier.leadTimeDays,
        status: "draft",
      }).returning();

      await db.update(procurementRequestsTable)
        .set({ status: "in_progress" })
        .where(eq(procurementRequestsTable.id, req.id));

      await db.insert(workflowEventsTable).values({
        module: "Automation Engine",
        eventType: "AUTO_PO_GENERATED",
        description: `[AI AGENT] ${poNumber} auto-generated. ${req.material}: ${req.requiredQuantity.toLocaleString()} units from ${bestSupplier.name} (MCDM score: ${(bestScore.totalScore * 100).toFixed(1)}/100) — $${totalCost.toLocaleString()}. ${bestScore.reasoning}`,
      });

      actions.push({
        type: "PO_GENERATED",
        description: `${poNumber}: ${req.material} — ${req.requiredQuantity.toLocaleString()} units from ${bestSupplier.name} ($${totalCost.toLocaleString()})`,
        reasoning: bestScore.reasoning,
        data: { poNumber, supplierId: bestSupplier.id, totalCost },
      });

      // Auto-submit to Finance
      await db.update(purchaseOrdersTable).set({ status: "pending_approval" })
        .where(eq(purchaseOrdersTable.id, inserted[0].id));
    }

    if (actions.length > 0) {
      const totalValue = actions.reduce((s, a) => s + ((a.data?.totalCost as number) ?? 0), 0);
      await db.update(workflowStateTable).set({
        stage: "PO Pending Approval",
        procurementStatus: "active",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, ws.id));

      await db.insert(workflowEventsTable).values({
        module: "Automation Engine",
        eventType: "AUTO_POS_SUBMITTED",
        description: `[AI AGENT] ${actions.length} POs auto-generated via MCDM supplier scoring and submitted to Finance — total $${totalValue.toLocaleString()}. Finance Auto-Approval Engine will process.`,
      });

      results.push({ engine: "Supplier Selection (MCDM)", triggered: true, actions, reasoning: `Scored ${suppliers.length} suppliers per material, selected winners, auto-submitted to Finance` });
    }
  }

  // ── AUTO-ACTION 4: Finance Auto-Approval Policy Engine ──
  if (ws.stage === "PO Pending Approval") {
    const { decisions } = await runAutoApprovalEngine();
    const actions: AutomationAction[] = [];
    const budgetRows = await db.select().from(budgetTable).limit(1);
    const budgetRow = budgetRows[0];

    for (const decision of decisions) {
      if (decision.decision === "auto_approved") {
        await db.update(purchaseOrdersTable).set({ status: "approved" })
          .where(eq(purchaseOrdersTable.id, decision.poId));

        if (budgetRow) {
          const newAllocated = budgetRow.allocatedFunds + decision.totalCost;
          const newAvailable = budgetRow.availableFunds - decision.totalCost;
          await db.update(budgetTable).set({
            allocatedFunds: newAllocated,
            availableFunds: newAvailable,
            lastUpdated: new Date(),
          }).where(eq(budgetTable.id, budgetRow.id));

          await db.insert(transactionsTable).values({
            type: "allocation",
            amount: decision.totalCost,
            description: `[AUTO-APPROVED] ${decision.material} — ${decision.supplier}. ${decision.policyRule}`,
            relatedPO: decision.poNumber,
          });
        }

        await db.insert(workflowEventsTable).values({
          module: "Automation Engine",
          eventType: "AUTO_PO_APPROVED",
          description: `[AI AGENT - FINANCE POLICY] ${decision.poNumber} AUTO-APPROVED. ${decision.reasoning}`,
        });

        actions.push({
          type: "PO_AUTO_APPROVED",
          description: `${decision.poNumber}: ${decision.material} from ${decision.supplier} ($${decision.totalCost.toLocaleString()}) — AUTO-APPROVED`,
          reasoning: decision.reasoning,
        });
      } else {
        await db.insert(notificationsTable).values({
          toModule: "Finance",
          fromModule: "Automation Engine",
          type: "approval",
          message: `[HUMAN REVIEW REQUIRED] ${decision.poNumber}: ${decision.material} $${decision.totalCost.toLocaleString()} from ${decision.supplier}. ${decision.reasoning}`,
        });

        await db.insert(workflowEventsTable).values({
          module: "Automation Engine",
          eventType: "HUMAN_REVIEW_REQUIRED",
          description: `[AI AGENT] ${decision.poNumber} routed to Finance for human review. Rule: ${decision.policyRule}. ${decision.reasoning}`,
        });
      }
    }

    // If all auto-approved, advance stage
    const stillPending = await db.select().from(purchaseOrdersTable)
      .where(eq(purchaseOrdersTable.status, "pending_approval"));

    if (stillPending.length === 0 && decisions.some(d => d.decision === "auto_approved")) {
      await db.update(workflowStateTable).set({
        stage: "Awaiting Delivery",
        financeStatus: "approved",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, ws.id));

      await db.insert(workflowEventsTable).values({
        module: "Automation Engine",
        eventType: "AUTO_BUDGET_APPROVED",
        description: `[AI AGENT] All POs processed by Finance Policy Engine. All budgets cleared. Stage advanced to Awaiting Delivery. Suppliers will fulfil orders.`,
      });
    }

    if (actions.length > 0) {
      results.push({ engine: "Finance Auto-Approval Policy", triggered: true, actions, reasoning: `Policy engine processed ${decisions.length} POs — ${actions.length} auto-approved, ${decisions.length - actions.length} routed to human` });
    }
  }

  // ── AUTO-ACTION 5: Auto-deliver approved POs and receive inventory ──
  if (ws.stage === "Awaiting Delivery" || ws.stage === "Budget Approved") {
    const approvedPOs = await db.select().from(purchaseOrdersTable)
      .where(eq(purchaseOrdersTable.status, "approved"));
    const actions: AutomationAction[] = [];

    for (const po of approvedPOs) {
      await db.update(purchaseOrdersTable)
        .set({ status: "delivered", deliveredAt: new Date() })
        .where(eq(purchaseOrdersTable.id, po.id));

      const mats = await db.select().from(materialsTable)
        .where(eq(materialsTable.name, po.material)).limit(1);
      if (mats.length > 0) {
        const mat = mats[0];
        const newQty = mat.availableQuantity + po.quantity;
        const newStatus =
          newQty >= mat.requiredQuantity ? "sufficient" :
          newQty >= mat.safetyStock ? "low" : "critical";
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

      await db.insert(workflowEventsTable).values({
        module: "Automation Engine",
        eventType: "AUTO_DELIVERY_CONFIRMED",
        description: `[AI AGENT] PO ${po.poNumber} auto-delivered — ${po.quantity.toLocaleString()} units of ${po.material} received into inventory from ${po.supplierName}.`,
      });

      actions.push({
        type: "PO_AUTO_DELIVERED",
        description: `${po.poNumber}: ${po.material} — ${po.quantity.toLocaleString()} units auto-received into inventory`,
        reasoning: `PO was approved and in Awaiting Delivery stage. Auto-delivery triggered to update raw materials ledger.`,
        data: { poNumber: po.poNumber, material: po.material, quantity: po.quantity },
      });
    }

    if (actions.length > 0) {
      const allMats = await db.select().from(materialsTable);
      const remainingShortages = bom.filter(item => {
        const req = item.quantityPerUnit * target;
        const m = allMats.find(x => x.name === item.materialName);
        return (m?.availableQuantity ?? 0) < req;
      });

      const nextStage = remainingShortages.length === 0 ? "Ready for Production" : "Awaiting Delivery";
      await db.update(workflowStateTable).set({
        stage: nextStage,
        procurementStatus: "delivered",
        lastUpdated: new Date(),
      }).where(eq(workflowStateTable.id, ws.id));

      await db.insert(workflowEventsTable).values({
        module: "Automation Engine",
        eventType: "AUTO_ALL_DELIVERIES_CONFIRMED",
        description: `[AI AGENT] ${actions.length} PO(s) auto-delivered and received into inventory.${remainingShortages.length === 0 ? " All shortages resolved — production cleared." : ` ${remainingShortages.length} shortage(s) still pending.`}`,
      });

      if (remainingShortages.length === 0) {
        await db.insert(notificationsTable).values({
          toModule: "Production Planning",
          fromModule: "Automation Engine",
          type: "completion",
          message: `All materials received for ${productName}. Production is now cleared to start.`,
        });
      }

      results.push({ engine: "Auto-Delivery", triggered: true, actions, reasoning: `${actions.length} approved PO(s) auto-delivered, inventory updated, raw materials ledger refreshed` });
    }
  }

  return results;
}

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Brain, Zap, TrendingUp, Package, CircleDollarSign, ShieldAlert,
  CheckCircle2, AlertTriangle, AlertCircle, RefreshCw, Play,
  ArrowRight, ChevronDown, ChevronUp, Activity, BarChart3, Cpu,
  Clock, Trophy, Target, Database, Radio,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useState, useEffect, useRef, useCallback } from "react";
import { useSSE, type ForecastProgressEvent } from "@/hooks/useSSE";

// ─── Types ───────────────────────────────────────────────────────────────────

interface ForecastResult {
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

interface ForecastRunResult {
  forecast: { predictedUnits: number; selectedModel: string; modelAccuracy: number; quarter: string };
  competition: ForecastResult[];
  winner: ForecastResult;
  historicalData: number[];
  dataSource: string;
  reasoning: string;
}

interface MaterialIntelligence {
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

interface RiskFactor {
  factor: string;
  score: number;
  weight: number;
  detail: string;
}

interface RiskAssessment {
  overallScore: number;
  level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  factors: RiskFactor[];
  predictions: string[];
  recommendation: string;
}

interface AutomationStatus {
  currentStage: string;
  forecastTarget: number;
  engines: Record<string, { label: string; status: string; description: string; shortageCount?: number; pendingPOs?: number }>;
  recentAutomationEvents: { type: string; description: string; timestamp: string }[];
  budgetSummary: { total: number; allocated: number; available: number; utilizationPct: number } | null;
}

interface PolicyDecision {
  poNumber: string;
  material: string;
  totalCost: number;
  supplier: string;
  supplierRating: string;
  decision: "auto_approved" | "requires_human" | "auto_rejected";
  reasoning: string;
  policyRule: string;
}

interface AutomationRunResult {
  enginesRun: number;
  totalActions: number;
  results: { engine: string; triggered: boolean; actions: { type: string; description: string; reasoning: string }[]; reasoning: string }[];
  summary: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const RISK_COLOR: Record<string, string> = {
  LOW: "text-success",
  MEDIUM: "text-warning",
  HIGH: "text-warning",
  CRITICAL: "text-destructive",
};

const RISK_BG: Record<string, string> = {
  LOW: "border-success/30 bg-success/5",
  MEDIUM: "border-warning/30 bg-warning/5",
  HIGH: "border-warning/30 bg-orange-500/5",
  CRITICAL: "border-destructive/30 bg-destructive/5",
};

const URGENCY_COLOR: Record<string, string> = {
  none: "text-success",
  watch: "text-primary",
  urgent: "text-warning",
  critical: "text-destructive",
};

const STATUS_BADGE: Record<string, string> = {
  sufficient: "bg-success/10 text-success border-success/30",
  reorder_now: "bg-primary/10 text-primary border-blue-500/30",
  shortage: "bg-warning/10 text-warning border-warning/30",
  critical: "bg-destructive/10 text-destructive border-destructive/30",
};

function SectionHeader({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="h-8 w-8 rounded bg-primary/10 border border-primary/20 flex items-center justify-center">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div>
        <div className="font-bold text-sm">{title}</div>
        <div className="text-[10px] text-muted-foreground font-mono uppercase">{subtitle}</div>
      </div>
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function ForecastLeaderboard() {
  const qc = useQueryClient();
  const [result, setResult] = useState<ForecastRunResult | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [trainingLogs, setTrainingLogs] = useState<ForecastProgressEvent[]>([]);
  const [isTraining, setIsTraining] = useState(false);
  const logEndRef = useRef<HTMLDivElement>(null);

  const handleSSE = useCallback((event: import("@/hooks/useSSE").SSEEvent) => {
    if (event.type === "forecast_progress") {
      const data = event.data;
      setTrainingLogs(prev => [...prev, data]);
      if (data.phase === "complete") {
        setIsTraining(false);
      }
    }
  }, []);

  useSSE(handleSSE);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [trainingLogs]);

  const runForecast = useMutation({
    mutationFn: async () => {
      setTrainingLogs([]);
      setIsTraining(true);
      const res = await fetch("/api/automation/forecast/run", { method: "POST" });
      if (!res.ok) throw new Error(await res.text());
      return res.json() as Promise<ForecastRunResult>;
    },
    onSuccess: (data) => {
      setResult(data);
      setIsTraining(false);
      qc.invalidateQueries({ queryKey: ["automation", "status"] });
      toast.success(`${data.winner.model} selected — ${data.forecast.predictedUnits.toLocaleString()} units forecasted`);
    },
    onError: (e) => {
      setIsTraining(false);
      toast.error(String(e));
    },
  });

  const models = result?.competition ?? [];
  const winner = result?.winner;

  return (
    <div>
      <SectionHeader icon={BarChart3} title="Engine A — Real Demand Forecasting" subtitle={`5-model AutoML competition · cross-validation · ${result?.dataSource ? `Data: ${result.dataSource}` : "CSV or seed data"}`} />

      <div className="flex items-center gap-3 mb-4">
        <Button
          onClick={() => runForecast.mutate()}
          disabled={runForecast.isPending}
          className="font-mono text-xs"
        >
          {runForecast.isPending
            ? <><RefreshCw className="h-3.5 w-3.5 mr-2 animate-spin" />TRAINING MODELS...</>
            : <><Play className="h-3.5 w-3.5 mr-2" />RUN AUTOML COMPETITION</>
          }
        </Button>
        {result && (
          <div className="text-xs text-muted-foreground font-mono">
            Winner: <span className="text-primary font-bold">{winner?.model}</span> · Forecast: <span className="text-primary font-bold">{result.forecast.predictedUnits.toLocaleString()} units</span>
          </div>
        )}
      </div>

      {/* Live Training Progress Log */}
      {isTraining && (
        <Card className="mb-4 border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-xs uppercase flex items-center gap-2">
              <Radio className="h-3 w-3 text-primary animate-pulse" />
              LIVE TRAINING LOG — STREAMING VIA SSE
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[200px] px-4 pb-3">
              <div className="space-y-1 pt-1">
                {trainingLogs.map((log, i) => (
                  <div key={i} className={`flex items-start gap-2 text-[11px] font-mono py-1 ${
                    log.phase === "model_complete" ? "text-success" :
                    log.phase === "model_start" ? "text-primary" :
                    log.phase === "complete" ? "text-primary font-bold" :
                    log.phase === "start" ? "text-warning" :
                    "text-muted-foreground"
                  }`}>
                    <span className="text-muted-foreground/50 shrink-0 w-16">
                      {format(new Date(log.timestamp), "HH:mm:ss")}
                    </span>
                    {log.phase === "model_start" && <Cpu className="h-3 w-3 shrink-0 mt-0.5 animate-pulse" />}
                    {log.phase === "model_complete" && <CheckCircle2 className="h-3 w-3 shrink-0 mt-0.5" />}
                    {log.phase === "start" && <Play className="h-3 w-3 shrink-0 mt-0.5" />}
                    {log.phase === "complete" && <Trophy className="h-3 w-3 shrink-0 mt-0.5" />}
                    <span>{log.message}</span>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      )}

      {/* Raw Training Data */}
      {result?.historicalData && result.historicalData.length > 0 && (
        <Card className="mb-4 bg-card/50 border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-xs uppercase flex items-center gap-2">
              <Database className="h-3 w-3" />
              RAW TRAINING DATA — {result.historicalData.length} DATA POINTS ({result.dataSource})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {result.historicalData.map((val, i) => (
                <div key={i} className="px-2.5 py-1.5 rounded border border-border/30 bg-muted/20 text-[10px] font-mono">
                  <span className="text-muted-foreground">Q{i + 1}: </span>
                  <span className="text-foreground font-bold">{val.toLocaleString()}</span>
                  <span className="text-muted-foreground/50 ml-1">units</span>
                </div>
              ))}
              {winner && (
                <div className="px-2.5 py-1.5 rounded border border-primary/30 bg-primary/5 text-[10px] font-mono">
                  <span className="text-muted-foreground">Predicted Q{result.historicalData.length + 1}: </span>
                  <span className="text-primary font-bold">{winner.predicted.toLocaleString()}</span>
                  <span className="text-muted-foreground/50 ml-1">units</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {models.length > 0 ? (
        <div className="space-y-2">
          {[...models].sort((a, b) => a.rmse - b.rmse).map((m, idx) => {
            const isWinner = m.model === winner?.model;
            const isOpen = open[m.model];
            return (
              <div key={m.model} className={`rounded border transition-colors ${isWinner ? "border-primary/40 bg-primary/5" : "border-border/20 bg-card/20"}`}>
                <button className="w-full text-left p-3 flex items-center gap-3" onClick={() => setOpen(o => ({ ...o, [m.model]: !o[m.model] }))}>
                  <div className={`h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${isWinner ? "bg-primary text-primary-foreground" : "bg-muted/30 text-muted-foreground"}`}>
                    {idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${isWinner ? "text-primary" : "text-foreground"}`}>{m.model}</span>
                      {isWinner && <Badge className="text-[9px] h-4 bg-primary/20 text-primary border-primary/30 font-mono"><Trophy className="h-2.5 w-2.5 mr-1" />SELECTED</Badge>}
                    </div>
                    <div className="flex items-center gap-4 mt-1">
                      <span className="text-[10px] font-mono"><span className="text-muted-foreground">RMSE </span><span className={isWinner ? "text-primary font-bold" : ""}>{m.rmse.toLocaleString()}</span></span>
                      <span className="text-[10px] font-mono"><span className="text-muted-foreground">MAE </span>{m.mae.toLocaleString()}</span>
                      <span className="text-[10px] font-mono"><span className="text-muted-foreground">R² </span>{m.r2Score.toFixed(3)}</span>
                      <span className="text-[10px] font-mono"><span className="text-muted-foreground">MAPE </span>{m.mape?.toFixed(1)}%</span>
                      <span className="text-[10px] font-mono text-primary font-bold">{m.predicted.toLocaleString()} units</span>
                      {m.trainingDurationMs != null && <span className="text-[10px] font-mono text-muted-foreground">{m.trainingDurationMs}ms</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-20 bg-muted/30 rounded-full h-1.5">
                      <div className="bg-primary rounded-full h-1.5" style={{ width: `${Math.max(0, m.r2Score * 100).toFixed(0)}%` }} />
                    </div>
                    {isOpen ? <ChevronUp className="h-3 w-3 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 text-muted-foreground" />}
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-border/20 px-4 pb-3 pt-2 space-y-2">
                    <p className="text-xs text-muted-foreground">{m.reasoning}</p>
                    {m.trainingDetails && (
                      <div className="p-2 rounded bg-muted/20 border border-border/20">
                        <div className="text-[9px] font-mono text-muted-foreground uppercase mb-1">Training Details</div>
                        <p className="text-[11px] text-foreground/80">{m.trainingDetails}</p>
                      </div>
                    )}
                    {m.hyperparameters && Object.keys(m.hyperparameters).length > 0 && (
                      <div className="p-2 rounded bg-muted/20 border border-border/20">
                        <div className="text-[9px] font-mono text-muted-foreground uppercase mb-2">Hyperparameters & Grid Search Results</div>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(m.hyperparameters).map(([k, v]) => (
                            <span key={k} className="text-[9px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                              {k}: {typeof v === "number" ? (Number.isInteger(v) ? v : v.toFixed(4)) : String(v)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {result && (
            <div className="mt-3 p-3 rounded border border-primary/20 bg-primary/5 text-xs">
              <div className="font-mono text-[10px] text-muted-foreground uppercase mb-1">Selection Reasoning</div>
              <p className="text-muted-foreground">{result.reasoning}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded border border-dashed border-border/30 p-8 text-center">
          <BarChart3 className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
          <p className="text-xs text-muted-foreground font-mono">Click "Run AutoML Competition" to train 5 models on your data</p>
          <p className="text-[10px] text-muted-foreground/60 mt-1">Linear Regression · ARIMA · XGBoost · Exponential Smoothing · Moving Average</p>
        </div>
      )}
    </div>
  );
}

function InventoryIntelligencePanel() {
  const { data, isLoading } = useQuery<{ target: number; materials: MaterialIntelligence[]; autoActionsCount: number; criticalCount: number }>({
    queryKey: ["automation", "inventory-intel"],
    queryFn: async () => {
      const res = await fetch("/api/automation/inventory/intelligence");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 30000,
  });

  return (
    <div>
      <SectionHeader icon={Package} title="Engine B — Predictive Inventory Intelligence" subtitle="ROP formula · days-until-depletion · auto-procurement trigger" />

      {isLoading ? <Skeleton className="h-48 w-full" /> :
        !data || data.target === 0 ? (
          <div className="rounded border border-dashed border-border/30 p-6 text-center text-xs text-muted-foreground font-mono">
            No forecast target — run Engine A first
          </div>
        ) : (
          <>
            <div className="flex gap-3 mb-3 flex-wrap">
              <div className="px-3 py-1.5 rounded border border-border/30 bg-card/30 text-[10px] font-mono">
                <span className="text-muted-foreground">Target: </span><span className="text-primary font-bold">{data.target.toLocaleString()} units</span>
              </div>
              {data.criticalCount > 0 && (
                <div className="px-3 py-1.5 rounded border border-destructive/30 bg-destructive/5 text-[10px] font-mono text-destructive font-bold">
                  {data.criticalCount} CRITICAL
                </div>
              )}
              {data.autoActionsCount > 0 && (
                <div className="px-3 py-1.5 rounded border border-warning/30 bg-warning/5 text-[10px] font-mono text-warning font-bold">
                  {data.autoActionsCount} AUTO-ACTIONS TRIGGERED
                </div>
              )}
            </div>

            <div className="space-y-2">
              {data.materials.map(mat => (
                <div key={mat.material} className={`p-3 rounded border ${mat.urgency === "critical" ? "border-destructive/30 bg-destructive/5" : mat.urgency === "urgent" ? "border-warning/30 bg-warning/5" : mat.urgency === "watch" ? "border-blue-500/30 bg-blue-500/5" : "border-border/15 bg-card/20"}`}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{mat.material}</span>
                      <Badge variant="outline" className={`text-[9px] font-mono ${STATUS_BADGE[mat.status]}`}>
                        {mat.status.replace("_", " ").toUpperCase()}
                      </Badge>
                      {mat.automationAction !== "none" && (
                        <Badge className="text-[9px] font-mono bg-primary/20 text-primary border-primary/30">
                          <Zap className="h-2.5 w-2.5 mr-1" />AUTO-TRIGGERED
                        </Badge>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      {mat.daysUntilDepletion !== null && (
                        <div className={`text-sm font-bold font-mono ${URGENCY_COLOR[mat.urgency]}`}>
                          {mat.daysUntilDepletion}d
                        </div>
                      )}
                      <div className="text-[9px] text-muted-foreground font-mono">until depletion</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-2">
                    <div className="text-[10px] font-mono">
                      <div className="text-muted-foreground">Available</div>
                      <div className="font-bold">{mat.available.toLocaleString()}</div>
                    </div>
                    <div className="text-[10px] font-mono">
                      <div className="text-muted-foreground">Required</div>
                      <div className="font-bold">{mat.required.toLocaleString()}</div>
                    </div>
                    <div className="text-[10px] font-mono">
                      <div className="text-muted-foreground">ROP</div>
                      <div className="font-bold">{mat.reorderPoint.toLocaleString()}</div>
                    </div>
                  </div>

                  {mat.deficit > 0 && (
                    <div className="w-full bg-muted/20 rounded-full h-1 mb-2">
                      <div className="bg-destructive rounded-full h-1" style={{ width: `${Math.min(100, (mat.available / mat.required) * 100).toFixed(0)}%` }} />
                    </div>
                  )}

                  <p className="text-[10px] text-muted-foreground">{mat.reasoning}</p>
                </div>
              ))}
            </div>
          </>
        )
      }
    </div>
  );
}

function RiskPanel() {
  const { data, isLoading } = useQuery<{ risk: RiskAssessment; anomalies: { poNumber: string; material: string; unitCost: number; avgHistorical: number; zScore: number; alert: string }[] }>({
    queryKey: ["automation", "risk"],
    queryFn: async () => {
      const res = await fetch("/api/automation/risk");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 20000,
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const risk = data?.risk;
  const anomalies = data?.anomalies ?? [];

  return (
    <div>
      <SectionHeader icon={ShieldAlert} title="Engine D — Predictive Risk Scoring" subtitle="5-factor composite score · anomaly detection · bottleneck prediction" />

      {risk && (
        <>
          <div className={`rounded border p-4 mb-4 ${RISK_BG[risk.level]}`}>
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="text-[10px] font-mono text-muted-foreground uppercase">Workflow Risk Score</div>
                <div className={`text-4xl font-bold font-mono ${RISK_COLOR[risk.level]}`}>{risk.overallScore}</div>
                <div className={`text-xs font-mono font-bold ${RISK_COLOR[risk.level]}`}>{risk.level} RISK</div>
              </div>
              <ShieldAlert className={`h-10 w-10 ${RISK_COLOR[risk.level]}`} />
            </div>
            <Progress value={risk.overallScore} className="h-2 bg-muted/30 mb-2" />
            <p className="text-xs text-muted-foreground">{risk.recommendation}</p>
          </div>

          <div className="space-y-2 mb-4">
            {risk.factors.map(f => (
              <div key={f.factor} className="flex items-center gap-3 p-2.5 rounded border border-border/15 bg-card/20">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold">{f.factor}</span>
                    <span className={`text-xs font-mono font-bold ${f.score > 70 ? "text-destructive" : f.score > 40 ? "text-warning" : "text-success"}`}>{f.score}</span>
                  </div>
                  <div className="w-full bg-muted/20 rounded-full h-1 mb-1">
                    <div className={`rounded-full h-1 ${f.score > 70 ? "bg-destructive" : f.score > 40 ? "bg-warning" : "bg-success"}`} style={{ width: `${f.score}%` }} />
                  </div>
                  <p className="text-[10px] text-muted-foreground">{f.detail}</p>
                </div>
                <div className="text-[9px] font-mono text-muted-foreground/50 shrink-0">×{f.weight}</div>
              </div>
            ))}
          </div>

          {risk.predictions.length > 0 && (
            <div className="space-y-1 mb-4">
              <div className="text-[10px] font-mono text-muted-foreground uppercase mb-2">AI Predictions</div>
              {risk.predictions.map((p, i) => (
                <div key={i} className="flex items-start gap-2 text-xs p-2 rounded border border-warning/20 bg-warning/5">
                  <AlertTriangle className="h-3 w-3 text-warning mt-0.5 shrink-0" />
                  <span className="text-warning">{p}</span>
                </div>
              ))}
            </div>
          )}

          {anomalies.length > 0 && (
            <>
              <div className="text-[10px] font-mono text-muted-foreground uppercase mb-2">Price Anomaly Detection (Z-Score)</div>
              {anomalies.map((a, i) => (
                <div key={i} className="flex items-start gap-2 text-xs p-2 rounded border border-destructive/20 bg-destructive/5 mb-1">
                  <AlertCircle className="h-3 w-3 text-destructive mt-0.5 shrink-0" />
                  <span className="text-destructive/80">{a.alert}</span>
                </div>
              ))}
            </>
          )}
          {anomalies.length === 0 && (
            <div className="text-[10px] font-mono text-success flex items-center gap-1.5">
              <CheckCircle2 className="h-3 w-3" /> No price anomalies detected — all PO unit costs within 2 standard deviations of historical average
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PolicyPreviewPanel() {
  const { data, isLoading } = useQuery<{ decisions: PolicyDecision[]; autoApproved: number; humanRequired: number }>({
    queryKey: ["automation", "policy-preview"],
    queryFn: async () => {
      const res = await fetch("/api/automation/finance/policy-preview");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 15000,
  });

  return (
    <div>
      <SectionHeader icon={CircleDollarSign} title="Engine C — Finance Auto-Approval Policy Engine" subtitle="MCDM supplier scoring · rule-based approval thresholds" />

      {isLoading ? <Skeleton className="h-40 w-full" /> : (
        data?.decisions.length === 0 ? (
          <div className="rounded border border-dashed border-border/30 p-6 text-center text-xs text-muted-foreground font-mono">
            No pending POs — Finance policy engine idle
          </div>
        ) : (
          <>
            <div className="flex gap-3 mb-3">
              <div className="px-3 py-1.5 rounded border border-success/30 bg-success/5 text-[10px] font-mono text-success font-bold">
                {data?.autoApproved} AUTO-APPROVED
              </div>
              {(data?.humanRequired ?? 0) > 0 && (
                <div className="px-3 py-1.5 rounded border border-warning/30 bg-warning/5 text-[10px] font-mono text-warning font-bold">
                  {data?.humanRequired} HUMAN REVIEW
                </div>
              )}
            </div>
            <div className="space-y-2">
              {data?.decisions.map(d => (
                <div key={d.poNumber} className={`p-3 rounded border ${d.decision === "auto_approved" ? "border-success/20 bg-success/5" : "border-warning/20 bg-warning/5"}`}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">{d.poNumber}</span>
                      <span className="text-xs text-muted-foreground">{d.material}</span>
                    </div>
                    <Badge variant="outline" className={`text-[9px] font-mono ${d.decision === "auto_approved" ? "border-success/30 text-success" : "border-warning/30 text-warning"}`}>
                      {d.decision === "auto_approved" ? "AUTO-APPROVED" : "HUMAN REQUIRED"}
                    </Badge>
                  </div>
                  <div className="text-xs font-bold mb-1">${d.totalCost.toLocaleString()} · {d.supplier} ({d.supplierRating})</div>
                  <p className="text-[10px] text-muted-foreground">{d.reasoning}</p>
                  <div className="text-[9px] font-mono text-muted-foreground/50 mt-1">RULE: {d.policyRule}</div>
                </div>
              ))}
            </div>
          </>
        )
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Orchestrator() {
  const qc = useQueryClient();

  const { data: status, isLoading: isStatusLoading } = useQuery<AutomationStatus>({
    queryKey: ["automation", "status"],
    queryFn: async () => {
      const res = await fetch("/api/automation/status");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 15000,
  });

  const runAll = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/automation/run", { method: "POST" });
      if (!res.ok) throw new Error(await res.text());
      return res.json() as Promise<AutomationRunResult>;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["automation"] });
      qc.invalidateQueries({ queryKey: ["orchestrator"] });
      if (data.totalActions > 0) {
        toast.success(`AI Agent executed ${data.totalActions} action(s) — ${data.summary}`);
      } else {
        toast.info("AI Agent: no automated actions possible at current stage — human input may be required");
      }
    },
    onError: (e) => toast.error(String(e)),
  });

  const recentEvents = status?.recentAutomationEvents ?? [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Predictive Workflow Automation System</h2>
          <p className="text-muted-foreground text-sm">
            AI agent handles everything autonomously until human judgement is genuinely required —
            <span className="text-primary font-mono"> 4 engines · real algorithms · full reasoning log</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => qc.invalidateQueries({ queryKey: ["automation"] })}
            className="font-mono text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-2" />SYNC
          </Button>
          <Button
            onClick={() => runAll.mutate()}
            disabled={runAll.isPending}
            className="font-mono text-xs bg-primary hover:bg-primary/90"
          >
            {runAll.isPending
              ? <><Brain className="h-3.5 w-3.5 mr-2 animate-pulse" />AI RUNNING...</>
              : <><Brain className="h-3.5 w-3.5 mr-2" />RUN AI AGENT CYCLE</>
            }
          </Button>
        </div>
      </div>

      {/* Agent status bar */}
      <Card className={`border-primary/30 bg-primary/5`}>
        <CardContent className="pt-4 pb-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Cpu className="h-7 w-7 text-primary" />
                <div className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary animate-pulse" />
              </div>
              <div>
                <div className="text-[10px] text-muted-foreground font-mono uppercase">AI Agent Status</div>
                <div className="text-sm font-bold text-primary font-mono">PREDICTIVE WORKFLOW ENGINE — ACTIVE</div>
              </div>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div>
              <div className="text-[10px] text-muted-foreground font-mono uppercase">Current Stage</div>
              <div className="text-sm font-bold font-mono text-warning">{status?.currentStage ?? "—"}</div>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div>
              <div className="text-[10px] text-muted-foreground font-mono uppercase">Forecast Target</div>
              <div className="text-sm font-bold font-mono">{status?.forecastTarget ? `${status.forecastTarget.toLocaleString()} units` : "Not set"}</div>
            </div>
            {status?.budgetSummary && (
              <>
                <div className="h-8 w-px bg-border/50" />
                <div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase">Budget Used</div>
                  <div className="text-sm font-bold font-mono">{status.budgetSummary.utilizationPct}% <span className="text-muted-foreground text-xs">of ${status.budgetSummary.total.toLocaleString()}</span></div>
                </div>
              </>
            )}
            <div className="h-8 w-px bg-border/50" />
            <div>
              <div className="text-[10px] text-muted-foreground font-mono uppercase mb-1">Automation Events</div>
              <div className="text-sm font-bold font-mono text-primary">{recentEvents.length} logged</div>
            </div>
          </div>

          {/* Engine status pills */}
          <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-border/20">
            {status && Object.values(status.engines).map(engine => {
              const isAlert = ["ALERTS", "PENDING"].includes(engine.status);
              const isReady = engine.status === "READY" || engine.status === "ACTIVE" || engine.status === "LIVE" || engine.status === "COMPLETED" || engine.status === "CLEAR";
              return (
                <div key={engine.label} className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[10px] font-mono ${isAlert ? "border-warning/30 bg-warning/5 text-warning" : isReady ? "border-primary/20 bg-primary/5 text-primary" : "border-border/20 text-muted-foreground"}`}>
                  <div className={`h-1.5 w-1.5 rounded-full ${isAlert ? "bg-warning animate-pulse" : isReady ? "bg-primary" : "bg-muted-foreground/30"}`} />
                  {engine.label.replace("Engine ", "").replace(" — ", " ")}
                  <span className="font-bold">{engine.status}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Run AI cycle result */}
      {runAll.data && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" />
              Last AI Agent Run — {runAll.data.totalActions} Action(s) Executed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">{runAll.data.summary}</p>
            <div className="space-y-2">
              {runAll.data.results.map((r, i) => (
                <div key={i} className="p-3 rounded border border-border/20 bg-card/30">
                  <div className="flex items-center gap-2 mb-2">
                    <Brain className="h-3.5 w-3.5 text-primary" />
                    <span className="font-bold text-xs">{r.engine}</span>
                    <Badge className="text-[9px] font-mono bg-primary/10 text-primary border-primary/20">{r.actions.length} actions</Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground mb-2">{r.reasoning}</p>
                  <div className="space-y-1">
                    {r.actions.map((a, j) => (
                      <div key={j} className="flex items-start gap-2 text-[10px]">
                        <ArrowRight className="h-3 w-3 text-primary/50 mt-0.5 shrink-0" />
                        <div>
                          <span className="font-bold text-foreground">{a.description}</span>
                          <span className="text-muted-foreground"> — {a.reasoning}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main 2-column grid */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Left column */}
        <div className="space-y-6">
          <Card className="bg-card/50 border-border/50">
            <CardContent className="pt-5">
              <ForecastLeaderboard />
            </CardContent>
          </Card>

          <Card className="bg-card/50 border-border/50">
            <CardContent className="pt-5">
              <PolicyPreviewPanel />
            </CardContent>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <Card className="bg-card/50 border-border/50">
            <CardContent className="pt-5">
              <InventoryIntelligencePanel />
            </CardContent>
          </Card>

          <Card className="bg-card/50 border-border/50">
            <CardContent className="pt-5">
              <RiskPanel />
            </CardContent>
          </Card>
        </div>
      </div>

    </div>
  );
}

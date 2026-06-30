import {
  useGetForecast,
  useRunForecast,
  useSyncForecast,
  useGetModels,
  useGetSalesHistory,
  useSubmitActualSales,
  useGetProducts,
  useUploadSalesCSV,
  useLaunchProductWorkflows,
  getGetForecastQueryKey,
  getGetSalesHistoryQueryKey,
  getGetProductsQueryKey,
} from "@workspace/api-client-react";
import type { CsvUploadResult } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BarChart,
  Brain,
  Target,
  TrendingUp,
  RefreshCw,
  SendToBack,
  Upload,
  GitBranch,
  TrendingDown,
  Minus,
  ChevronUp,
  ChevronDown,
  FileText,
} from "lucide-react";
import { useState, useRef } from "react";
import { WorkflowApprovalPanel } from "@/components/WorkflowApprovalPanel";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  BarChart as RBarChart,
  Bar,
} from "recharts";
import { toast } from "sonner";
import { useLocation } from "wouter";

type SalesRank = "best_seller" | "average" | "worst_seller";
type Trend = "rising" | "stable" | "declining";

function RankBadge({ rank }: { rank: SalesRank }) {
  if (rank === "best_seller")
    return <Badge className="text-[10px] bg-success/20 text-success border-success/40">BEST SELLER</Badge>;
  if (rank === "worst_seller")
    return <Badge className="text-[10px] bg-destructive/20 text-destructive border-destructive/40">WORST SELLER</Badge>;
  return <Badge variant="outline" className="text-[10px] text-muted-foreground">AVG</Badge>;
}

function TrendIcon({ trend }: { trend: Trend }) {
  if (trend === "rising") return <ChevronUp className="h-3 w-3 text-success" />;
  if (trend === "declining") return <ChevronDown className="h-3 w-3 text-destructive" />;
  return <Minus className="h-3 w-3 text-muted-foreground" />;
}

function StrategyBadge({ strategy }: { strategy: string | null | undefined }) {
  const s = strategy ?? "";
  if (s === "maximize_growth")
    return <span className="text-[10px] font-mono text-success uppercase">Maximize Growth</span>;
  if (s === "minimize_loss")
    return <span className="text-[10px] font-mono text-destructive uppercase">Minimize Loss</span>;
  if (s === "stabilize")
    return <span className="text-[10px] font-mono text-warning uppercase">Stabilize</span>;
  return <span className="text-[10px] font-mono text-muted-foreground uppercase">{s.replace(/_/g, " ")}</span>;
}

const SAMPLE_CSV = `product_name,category,q1_sales,q2_sales,q3_sales,q4_sales
NexPhone X1 Pro,Flagship,12000,13500,15000,17500
NexPhone X1,Mid-range,24000,22000,21000,18000
NexPhone Lite,Budget,8000,9000,10500,12000
NexPhone Ultra,Premium,5000,5500,6200,7100
NexPhone Go,Entry-level,18000,16000,14000,11000
NexPhone S2,Mid-range,11000,12500,13000,13800
NexPhone Mini,Compact,6500,7000,7800,9000`;

export default function Sales() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { data: forecast, isLoading: isForecastLoading } = useGetForecast();
  const { data: models } = useGetModels();
  const { data: history } = useGetSalesHistory();
  const { data: products } = useGetProducts();

  const runForecast = useRunForecast();
  const syncForecast = useSyncForecast();
  const submitActual = useSubmitActualSales();
  const uploadCSV = useUploadSalesCSV();
  const launchWorkflows = useLaunchProductWorkflows();

  const [actualUnits, setActualUnits] = useState("");
  const [csvText, setCsvText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [activeTab, setActiveTab] = useState("forecast");
  const [uploadResult, setUploadResult] = useState<CsvUploadResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleRunForecast = () => {
    runForecast.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetForecastQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetSalesHistoryQueryKey() });
        toast.success("Forecast generated successfully");
      },
    });
  };

  const handleSync = () => {
    syncForecast.mutate(undefined, {
      onSuccess: () => toast.success("Forecast synced to Orchestrator"),
    });
  };

  const handleSubmitActual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualUnits || !forecast?.quarter) return;
    submitActual.mutate(
      { data: { quarter: forecast.quarter, actualUnits: Number(actualUnits) } },
      {
        onSuccess: () => {
          setActualUnits("");
          queryClient.invalidateQueries({ queryKey: getGetForecastQueryKey() });
          toast.success("Actual sales submitted");
        },
      }
    );
  };

  const processCSV = (text: string) => {
    uploadCSV.mutate(
      { data: { csv: text } },
      {
        onSuccess: (data) => {
          setUploadResult(data);
          queryClient.invalidateQueries({ queryKey: getGetProductsQueryKey() });
          toast.success(`CSV processed — ${data.totalProducts} products analyzed`);
          setTimeout(() => setActiveTab("products"), 600);
        },
        onError: () => toast.error("CSV upload failed — check format and try again"),
      }
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setCsvText(text);
      processCSV(text);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setCsvText(text);
      processCSV(text);
    };
    reader.readAsText(file);
  };

  const handleLaunchWorkflows = () => {
    // Only include best sellers and worst sellers
    const targetProducts = safeProducts.filter(
      p => p.salesRank === "best_seller" || p.salesRank === "worst_seller"
    );
    
    launchWorkflows.mutate(
      { data: { productIds: targetProducts.map(p => p.id) } },
      {
        onSuccess: (data) => {
          toast.success(`${data.launched} product pipeline(s) launched`);
          setTimeout(() => setLocation("/workflows"), 1000);
        },
        onError: () => toast.error("Failed to launch workflows"),
      }
    );
  };

  if (isForecastLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  const chartData =
    history?.map((h) => ({
      period: h.period,
      Historical: h.type === "historical" ? h.sales : null,
      Forecast: h.type === "forecast" ? h.sales : null,
    })) || [];

  const safeProducts = Array.isArray(products) ? products : [];
  const bestSellers = safeProducts.filter((p) => p.salesRank === "best_seller");
  const worstSellers = safeProducts.filter((p) => p.salesRank === "worst_seller");

  const productChartData =
    safeProducts.map((p) => ({
      name: p.productName.replace("NexPhone ", ""),
      Q1: p.q1Sales,
      Q2: p.q2Sales,
      Q3: p.q3Sales,
      Q4: p.q4Sales,
      rank: p.salesRank,
    }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">AI Demand Forecasting Engine</h2>
          <p className="text-muted-foreground text-sm">Predictive modeling, CSV analysis & product pipeline launch</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleRunForecast} disabled={runForecast.isPending} className="font-mono text-xs">
            <RefreshCw className={`mr-2 h-4 w-4 ${runForecast.isPending ? "animate-spin" : ""}`} />
            RUN FORECAST
          </Button>
          <Button
            variant="secondary"
            onClick={handleSync}
            disabled={syncForecast.isPending || !forecast}
            className="font-mono text-xs"
          >
            <SendToBack className="mr-2 h-4 w-4" />
            SYNC TO PROD
          </Button>
        </div>
      </div>

      <WorkflowApprovalPanel
        filterStage="forecast_ready"
        title="Forecast Approval Queue"
        allowedRoles={["sales", "admin"]}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="font-mono text-xs bg-card border border-border/50">
          <TabsTrigger value="forecast" className="text-xs uppercase">Forecast Engine</TabsTrigger>
          <TabsTrigger value="upload" className="text-xs uppercase">
            CSV Upload
            {safeProducts.length > 0 && (
              <Badge className="ml-2 h-4 text-[9px] px-1 bg-primary/20 text-primary border-none">
                {safeProducts.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="products" className="text-xs uppercase" disabled={safeProducts.length === 0}>
            Product Analysis
          </TabsTrigger>
        </TabsList>

        {/* FORECAST ENGINE TAB */}
        <TabsContent value="forecast" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="bg-card/50">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-xs uppercase text-muted-foreground">Target Prediction</CardTitle>
                <Target className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-primary">
                  {forecast?.predictedUnits?.toLocaleString() || "---"}
                </div>
                <div className="text-xs text-muted-foreground mt-1 font-mono">Q: {forecast?.quarter || "---"}</div>
              </CardContent>
            </Card>

            <Card className="bg-card/50">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-xs uppercase text-muted-foreground">Selected Model</CardTitle>
                <Brain className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-lg font-bold truncate">{forecast?.selectedModel || "---"}</div>
                <div className="text-xs text-muted-foreground mt-1 font-mono">
                  Acc: {(forecast?.modelAccuracy || 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card/50">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-xs uppercase text-muted-foreground">Confidence Level</CardTitle>
                <BarChart className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold uppercase">{forecast?.confidenceLevel || "---"}</div>
              </CardContent>
            </Card>

            <Card className="bg-card/50">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-xs uppercase text-muted-foreground">Market Volatility</CardTitle>
                <TrendingUp className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold uppercase">{forecast?.volatilityIndex || "---"}</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="bg-card/50 border-border/50 h-[400px] flex flex-col">
                <CardHeader className="pb-2 shrink-0">
                  <CardTitle className="font-mono text-sm uppercase">Sales Projection Analysis</CardTitle>
                </CardHeader>
                <CardContent className="flex-1 min-h-0 pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis
                        dataKey="period"
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `${v / 1000}k`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          borderColor: "hsl(var(--border))",
                          borderRadius: "8px",
                        }}
                        itemStyle={{ color: "hsl(var(--foreground))" }}
                      />
                      <Legend iconType="circle" />
                      <Line
                        type="monotone"
                        dataKey="Historical"
                        stroke="hsl(var(--muted-foreground))"
                        strokeWidth={2}
                        dot={{ r: 4 }}
                        activeDot={{ r: 6 }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="Forecast"
                        stroke="hsl(var(--primary))"
                        strokeWidth={3}
                        dot={{ r: 4 }}
                        activeDot={{ r: 6 }}
                        connectNulls
                        strokeDasharray="5 5"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="bg-card/50 border-border/50">
                <CardHeader>
                  <CardTitle className="font-mono text-sm uppercase">AutoML Leaderboard</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {models?.map((model) => (
                      <div
                        key={model.id}
                        className="flex items-center justify-between p-3 rounded-md bg-accent/30 border border-border/30"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-mono text-sm font-bold flex items-center gap-2">
                            {model.name}
                            {model.status === "selected" && (
                              <Badge variant="default" className="text-[10px] px-1 py-0 h-4">
                                ACTIVE
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1 flex gap-3">
                            <span>R²: {model.r2Score.toFixed(3)}</span>
                            <span>RMSE: {model.rmse.toFixed(0)}</span>
                            {model.mape != null && <span>MAPE: {model.mape.toFixed(1)}%</span>}
                            {model.trainingDurationMs != null && <span>{model.trainingDurationMs}ms</span>}
                          </div>
                          {model.trainingDetails && (
                            <p className="text-[10px] text-muted-foreground/70 mt-1 truncate">{model.trainingDetails}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card/50 border-border/50 border-primary/20">
                <CardHeader>
                  <CardTitle className="font-mono text-sm uppercase text-primary">Submit Actual Sales</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmitActual} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="actuals" className="text-xs uppercase text-muted-foreground">
                        Q{forecast?.quarter || "Current"} Actual Units
                      </Label>
                      <Input
                        id="actuals"
                        type="number"
                        placeholder="Enter units sold..."
                        value={actualUnits}
                        onChange={(e) => setActualUnits(e.target.value)}
                        className="font-mono bg-background/50"
                      />
                    </div>
                    <Button
                      type="submit"
                      className="w-full font-mono text-xs"
                      disabled={submitActual.isPending || !actualUnits}
                    >
                      {submitActual.isPending ? "SUBMITTING..." : "SUBMIT DATA & RETRAIN"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* CSV UPLOAD TAB */}
        <TabsContent value="upload" className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <Card className="bg-card/50 border-border/50">
                <CardHeader>
                  <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
                    <Upload className="h-4 w-4 text-primary" />
                    Upload Sales CSV
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div
                    className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? "border-primary bg-primary/5"
                        : "border-border/50 hover:border-primary/50 hover:bg-primary/3"
                    }`}
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileRef.current?.click()}
                  >
                    <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileChange} />
                    <FileText className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
                    <p className="text-sm font-mono text-muted-foreground">
                      {uploadCSV.isPending ? "PROCESSING..." : "DROP CSV FILE HERE OR CLICK TO BROWSE"}
                    </p>
                    <p className="text-xs text-muted-foreground/60 mt-1">
                      Requires: product_name, q1–q4 sales columns
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs uppercase text-muted-foreground">Or paste CSV text</Label>
                    <textarea
                      className="w-full h-28 bg-muted/20 border border-border/50 rounded p-2 text-xs font-mono resize-none text-foreground placeholder:text-muted-foreground"
                      placeholder="Paste CSV content here..."
                      value={csvText}
                      onChange={(e) => setCsvText(e.target.value)}
                    />
                    <Button
                      className="w-full text-xs font-mono"
                      disabled={!csvText.trim() || uploadCSV.isPending}
                      onClick={() => processCSV(csvText)}
                    >
                      {uploadCSV.isPending ? "ANALYZING..." : "ANALYZE CSV"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4">
              <Card className="bg-card/50 border-border/50">
                <CardHeader>
                  <CardTitle className="font-mono text-sm uppercase">Sample CSV Format</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <pre className="text-[10px] font-mono bg-muted/30 p-3 rounded overflow-auto text-foreground/80 leading-relaxed">
                    {SAMPLE_CSV}
                  </pre>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs font-mono w-full"
                    onClick={() => { setCsvText(SAMPLE_CSV); processCSV(SAMPLE_CSV); }}
                    disabled={uploadCSV.isPending}
                  >
                    LOAD SAMPLE DATA
                  </Button>
                </CardContent>
              </Card>

              {uploadResult && (
                <Card className="bg-card/50 border-success/30">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-mono text-sm uppercase text-success">Upload Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="text-center p-2 bg-success/10 rounded border border-success/20">
                        <div className="text-lg font-bold text-success">{uploadResult.bestSellers}</div>
                        <div className="text-[10px] text-muted-foreground">BEST SELLERS</div>
                      </div>
                      <div className="text-center p-2 bg-muted/20 rounded border border-border/30">
                        <div className="text-lg font-bold">{uploadResult.averageProducts}</div>
                        <div className="text-[10px] text-muted-foreground">AVERAGE</div>
                      </div>
                      <div className="text-center p-2 bg-destructive/10 rounded border border-destructive/20">
                        <div className="text-lg font-bold text-destructive">{uploadResult.worstSellers}</div>
                        <div className="text-[10px] text-muted-foreground">WORST SELLERS</div>
                      </div>
                    </div>
                    {uploadResult.topProduct && (
                      <div className="text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Top performer:</span>
                          <span className="font-bold text-success">{uploadResult.topProduct.name}</span>
                        </div>
                        {uploadResult.bottomProduct && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Needs attention:</span>
                            <span className="font-bold text-destructive">{uploadResult.bottomProduct.name}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Forecast model:</span>
                          <span className="font-mono">{uploadResult.modelUsed}</span>
                        </div>
                      </div>
                    )}
                    <Button
                      className="w-full text-xs font-mono bg-primary/90 hover:bg-primary"
                      onClick={handleLaunchWorkflows}
                      disabled={launchWorkflows.isPending}
                    >
                      <GitBranch className="mr-2 h-3 w-3" />
                      {launchWorkflows.isPending
                        ? "LAUNCHING..."
                        : `LAUNCH ${bestSellers.length + worstSellers.length} PIPELINE(S)`}
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* PRODUCT ANALYSIS TAB */}
        <TabsContent value="products" className="space-y-6">
          {safeProducts.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-sm text-muted-foreground font-mono">
                  {safeProducts.length} products analyzed — {bestSellers.length} best sellers, {worstSellers.length} worst performers
                </div>
                <Button
                  size="sm"
                  className="text-xs font-mono"
                  onClick={handleLaunchWorkflows}
                  disabled={launchWorkflows.isPending}
                >
                  <GitBranch className="mr-2 h-3 w-3" />
                  {launchWorkflows.isPending
                    ? "LAUNCHING..."
                    : `LAUNCH ${bestSellers.length + worstSellers.length} PIPELINE(S)`}
                </Button>
              </div>

              <Card className="bg-card/50 border-border/50 h-[300px] flex flex-col">
                <CardHeader className="pb-2 shrink-0">
                  <CardTitle className="font-mono text-sm uppercase">Quarterly Sales by Product</CardTitle>
                </CardHeader>
                <CardContent className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <RBarChart data={productChartData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${v / 1000}k`} />
                      <Tooltip
                        contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: "8px" }}
                        itemStyle={{ color: "hsl(var(--foreground))" }}
                      />
                      <Legend iconType="square" wrapperStyle={{ fontSize: "11px" }} />
                      <Bar dataKey="Q1" fill="#718096" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="Q2" fill="#4a5568" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="Q3" fill="hsl(var(--primary))" opacity={0.7} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="Q4" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
                    </RBarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <div className="grid gap-2">
                <div className="grid grid-cols-7 gap-2 px-3 text-[10px] uppercase text-muted-foreground font-bold tracking-wider">
                  <span className="col-span-2">Product</span>
                  <span className="text-right">Total Sales</span>
                  <span className="text-right">Q1</span>
                  <span className="text-right">Q4</span>
                  <span className="text-center">Trend</span>
                  <span className="text-right">Forecast</span>
                </div>
                {safeProducts.map((p) => (
                  <div
                    key={p.id}
                    className={`grid grid-cols-7 gap-2 p-3 rounded border items-center text-xs font-mono transition-colors ${
                      p.salesRank === "best_seller"
                        ? "bg-success/5 border-success/20"
                        : p.salesRank === "worst_seller"
                        ? "bg-destructive/5 border-destructive/20"
                        : "bg-card/30 border-border/30"
                    }`}
                  >
                    <div className="col-span-2 flex items-center gap-2">
                      <RankBadge rank={p.salesRank as SalesRank} />
                      <span className="font-bold truncate">{p.productName}</span>
                    </div>
                    <div className="text-right font-bold">{p.totalSales.toLocaleString()}</div>
                    <div className="text-right text-muted-foreground">{p.q1Sales.toLocaleString()}</div>
                    <div className="text-right text-muted-foreground">{p.q4Sales.toLocaleString()}</div>
                    <div className="flex items-center justify-center gap-1">
                      <TrendIcon trend={p.trend as Trend} />
                      <span className="text-[10px]">{p.trend}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-primary">{(p.forecastedUnits ?? 0).toLocaleString()}</div>
                      <StrategyBadge strategy={p.forecastStrategy} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                <Card className="bg-success/5 border-success/30">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-mono uppercase text-success flex items-center gap-2">
                      <TrendingUp className="h-4 w-4" /> Best Sellers — Maximize Growth
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {bestSellers.map((p) => (
                      <div key={p.id} className="flex justify-between text-xs">
                        <span className="font-bold">{p.productName}</span>
                        <span className="text-success">{(p.forecastedUnits ?? 0).toLocaleString()} units</span>
                      </div>
                    ))}
                    {bestSellers.length === 0 && <p className="text-xs text-muted-foreground">None identified</p>}
                  </CardContent>
                </Card>

                <Card className="bg-destructive/5 border-destructive/30">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-mono uppercase text-destructive flex items-center gap-2">
                      <TrendingDown className="h-4 w-4" /> Worst Sellers — Minimize Loss
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {worstSellers.map((p) => (
                      <div key={p.id} className="flex justify-between text-xs">
                        <span className="font-bold">{p.productName}</span>
                        <span className="text-destructive">{(p.forecastedUnits ?? 0).toLocaleString()} units</span>
                      </div>
                    ))}
                    {worstSellers.length === 0 && <p className="text-xs text-muted-foreground">None identified</p>}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

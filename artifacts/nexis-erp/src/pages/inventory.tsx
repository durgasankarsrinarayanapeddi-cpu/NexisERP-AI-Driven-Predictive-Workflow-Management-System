import {
  useGetMaterials,
  useGetFinishedGoods,
  useGetInventorySummary,
  useGetInventoryMovements,
  useGetStockProjection,
  useCheckInventorySufficiency,
  useReceiveMaterials,
  getGetMaterialsQueryKey,
  getGetInventorySummaryQueryKey,
  getGetInventoryMovementsQueryKey,
  getGetStockProjectionQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Boxes, PackageCheck, AlertOctagon, ScanLine, TrendingDown, Activity, ArrowDown, ArrowUp, BarChart3 } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell, Legend,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  sufficient: "bg-success/10 text-success border-success/20",
  low: "bg-warning/10 text-warning border-warning/20",
  critical: "bg-destructive/10 text-destructive border-destructive/20",
  awaiting_delivery: "bg-primary/10 text-blue-500 border-primary/20",
};

const PROJECTION_COLORS: Record<string, string> = {
  sufficient: "bg-success/10 text-success border-success/20",
  low: "bg-warning/10 text-warning border-warning/20",
  depleted: "bg-destructive/10 text-destructive border-destructive/20",
};

export default function Inventory() {
  const queryClient = useQueryClient();
  const { data: materials, isLoading: isMatLoading } = useGetMaterials();
  const { data: finishedGoods } = useGetFinishedGoods();
  const { data: summary } = useGetInventorySummary();
  const { data: movements } = useGetInventoryMovements();
  const { data: projection } = useGetStockProjection();

  const checkSufficiency = useCheckInventorySufficiency();
  const receiveMaterials = useReceiveMaterials();

  const [receiveMaterial, setReceiveMaterial] = useState("");
  const [receiveQty, setReceiveQty] = useState("");
  const [receiveOpen, setReceiveOpen] = useState(false);

  const handleCheck = () => {
    checkSufficiency.mutate(undefined, {
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: getGetMaterialsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetInventorySummaryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStockProjectionQueryKey() });
        if (data.isReady) {
          toast.success("All materials sufficient — production cleared");
        } else {
          toast.error(`${data.shortages.length} shortage(s) detected — procurement requests raised`);
        }
      },
    });
  };

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveMaterial || !receiveQty) return;
    receiveMaterials.mutate({
      data: { materialName: receiveMaterial, quantity: Number(receiveQty) },
    }, {
      onSuccess: () => {
        setReceiveOpen(false);
        setReceiveMaterial("");
        setReceiveQty("");
        queryClient.invalidateQueries({ queryKey: getGetMaterialsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetInventorySummaryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetInventoryMovementsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStockProjectionQueryKey() });
        toast.success("Materials received and stock updated");
      },
    });
  };

  if (isMatLoading) {
    return <div className="space-y-6"><Skeleton className="h-32 w-full" /><Skeleton className="h-[400px] w-full" /></div>;
  }

  // Build movement timeline chart data from last 20 movements
  const recentMovements = (movements ?? []).slice(0, 20).reverse();
  const chartData = recentMovements.map((m, i) => ({
    name: `#${i + 1}`,
    receipts: m.type === "receipt" ? m.quantity : 0,
    consumption: m.type === "consumption" ? m.quantity : 0,
    material: m.materialName,
    date: new Date(m.createdAt).toLocaleDateString(),
  }));

  // Projection bar chart data
  const projectionChartData = (projection ?? []).map(p => ({
    name: p.materialName.length > 12 ? p.materialName.slice(0, 12) + "…" : p.materialName,
    fullName: p.materialName,
    current: p.currentStock,
    required: p.requiredForProduction,
    remaining: p.projectedRemaining,
    status: p.projectedStatus,
  }));

  const criticalProjections = (projection ?? []).filter(p => p.projectedStatus === "depleted").length;
  const lowProjections = (projection ?? []).filter(p => p.projectedStatus === "low").length;

  const totalReceipts = (movements ?? []).filter(m => m.type === "receipt").length;
  const totalConsumptions = (movements ?? []).filter(m => m.type === "consumption").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Warehouse State & Stock Auditing</h2>
          <p className="text-muted-foreground text-sm">Real-time materials ledger, projections & movement log</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleCheck} variant="outline" disabled={checkSufficiency.isPending} className="font-mono text-xs">
            <ScanLine className="mr-2 h-4 w-4" />
            {checkSufficiency.isPending ? "SCANNING..." : "CHECK SUFFICIENCY"}
          </Button>
          <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
            <DialogTrigger asChild>
              <Button className="font-mono text-xs">
                <Boxes className="mr-2 h-4 w-4" />
                RECEIVE STOCK
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] bg-card border-border/50 font-mono">
              <DialogHeader>
                <DialogTitle className="font-sans uppercase">Log Incoming Receipt</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleReceive} className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Material Name</Label>
                  <select
                    value={receiveMaterial}
                    onChange={e => setReceiveMaterial(e.target.value)}
                    className="w-full rounded-md border border-border/50 bg-background/50 px-3 py-2 text-sm font-mono"
                  >
                    <option value="">Select material...</option>
                    {materials?.map(m => (
                      <option key={m.id} value={m.name}>{m.name} (current: {m.availableQuantity.toLocaleString()} {m.unit})</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Quantity Received</Label>
                  <Input
                    type="number"
                    value={receiveQty}
                    onChange={e => setReceiveQty(e.target.value)}
                    placeholder="0"
                    className="bg-background/50 border-border/50"
                  />
                </div>
                <Button type="submit" className="w-full mt-4" disabled={receiveMaterials.isPending}>
                  {receiveMaterials.isPending ? "PROCESSING..." : "CONFIRM RECEIPT"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Raw Materials</CardTitle>
            <Boxes className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalRawMaterials ?? 0} <span className="text-sm font-normal text-muted-foreground">items</span></div>
            <Progress value={summary?.stockHealthScore ?? 0} className="h-1.5 mt-2" />
            <div className="text-[10px] text-muted-foreground mt-1 font-mono">{summary?.stockHealthScore ?? 0}% HEALTH SCORE</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Finished Goods</CardTitle>
            <PackageCheck className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">{summary?.totalFinishedGoods?.toLocaleString() ?? 0}</div>
            <div className="text-[10px] text-muted-foreground mt-1 font-mono uppercase">Units in vault</div>
          </CardContent>
        </Card>

        <Card className={`bg-card/50 ${(summary?.criticalShortages ?? 0) > 0 ? "border-destructive/30" : ""}`}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className={`text-xs uppercase ${(summary?.criticalShortages ?? 0) > 0 ? "text-destructive" : "text-muted-foreground"}`}>
              Critical Shortages
            </CardTitle>
            <AlertOctagon className={`h-4 w-4 ${(summary?.criticalShortages ?? 0) > 0 ? "text-destructive" : "text-muted-foreground"}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(summary?.criticalShortages ?? 0) > 0 ? "text-destructive" : ""}`}>
              {summary?.criticalShortages ?? 0}
            </div>
            <div className="text-[10px] text-muted-foreground mt-1 font-mono">{summary?.lowStockItems ?? 0} LOW STOCK</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Production Readiness</CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold uppercase font-mono ${summary?.productionReadiness === "ready" ? "text-success" : summary?.productionReadiness === "partial" ? "text-warning" : "text-destructive"}`}>
              {summary?.productionReadiness ?? "---"}
            </div>
            <div className="text-[10px] text-muted-foreground mt-1 font-mono">
              {totalReceipts} RECEIPTS | {totalConsumptions} CONSUMPTIONS
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Raw Materials Ledger */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase">Raw Materials Ledger</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border/50 overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left font-mono font-medium">Material</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Available</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Required</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Gap</th>
                  <th className="px-4 py-3 text-left font-mono font-medium w-40">Coverage</th>
                  <th className="px-4 py-3 text-center font-mono font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {materials?.map(mat => {
                  const pct = mat.requiredQuantity > 0 ? Math.min(100, Math.round((mat.availableQuantity / mat.requiredQuantity) * 100)) : 100;
                  return (
                    <tr key={mat.id} className="bg-card/30 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-xs">{mat.name}</td>
                      <td className="px-4 py-3 font-mono text-right text-xs">{mat.availableQuantity.toLocaleString()} <span className="text-muted-foreground">{mat.unit}</span></td>
                      <td className="px-4 py-3 font-mono text-right text-xs text-muted-foreground">{mat.requiredQuantity.toLocaleString()}</td>
                      <td className="px-4 py-3 font-mono text-right text-xs">
                        <span className={(mat.shortage ?? 0) > 0 ? "text-destructive font-bold" : "text-muted-foreground"}>
                          {(mat.shortage ?? 0) > 0 ? `-${mat.shortage?.toLocaleString()}` : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 w-40">
                        <div className="flex items-center gap-2">
                          <Progress
                            value={pct}
                            className={`h-1.5 flex-1 ${mat.status === "sufficient" ? "[&>div]:bg-success" : mat.status === "low" ? "[&>div]:bg-warning" : "[&>div]:bg-destructive"}`}
                          />
                          <span className="text-[10px] font-mono text-muted-foreground w-8">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant="outline" className={`font-mono text-[10px] ${STATUS_COLORS[mat.status] ?? ""}`}>
                          {mat.status.replace("_", " ").toUpperCase()}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Stock Projection + Finished Goods */}
      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="bg-card/50 border-border/50 lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
                <TrendingDown className="h-4 w-4" />
                Post-Production Stock Projection
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">Projected remaining stock after current production run completes</p>
            </div>
            <div className="flex gap-3 text-xs">
              {criticalProjections > 0 && (
                <span className="text-destructive font-mono font-bold">{criticalProjections} DEPLETED</span>
              )}
              {lowProjections > 0 && (
                <span className="text-warning font-mono font-bold">{lowProjections} LOW</span>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {projectionChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={projectionChartData} margin={{ top: 4, right: 4, bottom: 20, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#718096" }} angle={-30} textAnchor="end" />
                  <YAxis tick={{ fontSize: 9, fill: "#718096" }} />
                  <Tooltip
                    contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", fontSize: 11 }}
                    formatter={(value: number, name: string) => [value.toLocaleString(), name === "current" ? "Current Stock" : name === "required" ? "Required" : "Projected Remaining"]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ""}
                  />
                  <Legend formatter={(value) => value === "current" ? "Current" : value === "required" ? "Required" : "Remaining"} wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="current" fill="#334155" name="current" />
                  <Bar dataKey="required" fill="#ed8936" name="required" opacity={0.7} />
                  <Bar dataKey="remaining" name="remaining" radius={[2, 2, 0, 0]}>
                    {projectionChartData.map((entry, index) => (
                      <Cell
                        key={index}
                        fill={entry.status === "sufficient" ? "#10b981" : entry.status === "low" ? "#f59e0b" : "#ef4444"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[240px] flex items-center justify-center text-muted-foreground text-sm font-mono">
                GENERATE A PRODUCTION PLAN TO VIEW PROJECTIONS
              </div>
            )}
            {projection && projection.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                {projection.map(p => (
                  <div key={p.materialName} className={`p-2 rounded-md border ${PROJECTION_COLORS[p.projectedStatus] ?? ""}`}>
                    <div className="font-mono font-bold text-[10px] truncate">{p.materialName}</div>
                    <div className="mt-0.5 text-[10px] opacity-70">{p.projectedRemaining.toLocaleString()} remaining</div>
                    <Badge variant="outline" className={`text-[8px] mt-1 ${PROJECTION_COLORS[p.projectedStatus] ?? ""}`}>
                      {p.projectedStatus.toUpperCase()}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Finished Goods Vault */}
        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase">Finished Goods Vault</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {finishedGoods?.map(fg => (
                <div key={fg.id} className="p-3 rounded-md bg-accent/30 border border-border/30">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-primary">{fg.name}</span>
                  </div>
                  <div className="text-2xl font-bold font-mono mt-1">{fg.quantity.toLocaleString()}</div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase mt-0.5">{fg.unit}</div>
                </div>
              ))}
              {(!finishedGoods || finishedGoods.length === 0) && (
                <div className="text-center py-8 text-sm text-muted-foreground font-mono">VAULT EMPTY</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Movement History Chart + Log */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Stock Movement History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#718096" }} />
                  <YAxis tick={{ fontSize: 9, fill: "#718096" }} />
                  <Tooltip
                    contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", fontSize: 11 }}
                    labelFormatter={(_, payload) => `${payload?.[0]?.payload?.material ?? ""} — ${payload?.[0]?.payload?.date ?? ""}`}
                  />
                  <Area type="monotone" dataKey="receipts" stackId="1" stroke="#10b981" fill="#10b98120" name="Receipts" />
                  <Area type="monotone" dataKey="consumption" stackId="2" stroke="#f59e0b" fill="#f59e0b15" name="Consumption" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm font-mono">NO MOVEMENTS YET</div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase">Movement Log</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[220px]">
              <div className="space-y-2 pr-2">
                {movements && movements.length > 0 ? movements.slice(0, 30).map(m => (
                  <div key={m.id} className="flex items-start gap-3 p-2.5 rounded-md bg-card/30 border border-border/20">
                    <div className="mt-0.5 shrink-0">
                      {m.type === "receipt"
                        ? <ArrowDown className="h-3.5 w-3.5 text-success" />
                        : m.type === "consumption"
                          ? <ArrowUp className="h-3.5 w-3.5 text-warning" />
                          : <Activity className="h-3.5 w-3.5 text-primary" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={`text-[9px] font-mono ${m.type === "receipt"
                          ? "bg-success/10 text-success border-success/20"
                          : m.type === "consumption"
                            ? "bg-warning/10 text-warning border-warning/20"
                            : "bg-primary/10 text-primary border-primary/20"
                          }`}>
                          {m.type.toUpperCase()}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground font-mono">{new Date(m.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{m.description}</p>
                    </div>
                    <div className="text-xs font-mono font-bold shrink-0 ml-auto">
                      {m.quantity.toLocaleString()}
                    </div>
                  </div>
                )) : (
                  <div className="text-center py-6 text-xs text-muted-foreground font-mono">NO MOVEMENTS LOGGED</div>
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

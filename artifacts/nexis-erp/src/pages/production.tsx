import {
  useGetProductionPlan,
  useGetBOM,
  useGetProductionRequirements,
  useGetProductionRuns,
  useGetWorkforceAllocation,
  useGetEmployees,
  useGenerateProductionPlan,
  useStartProduction,
  useCompleteProduction,
  useAllocateWorkforce,
  useGetProductWorkflows,
  getGetProductionPlanQueryKey,
  getGetProductionRequirementsQueryKey,
  getGetProductionRunsQueryKey,
  getGetWorkforceAllocationQueryKey,
  getGetEmployeesQueryKey,
  getGetProductWorkflowsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Play, CheckSquare, Settings, Activity, AlertCircle, Package,
  Users, TrendingUp, History, ShieldAlert, UserCheck, ClipboardList,
  PackageCheck
} from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { RadialBarChart, RadialBar, ResponsiveContainer, Tooltip } from "recharts";

export default function Production() {
  const queryClient = useQueryClient();
  const { data: plan, isLoading: isPlanLoading } = useGetProductionPlan();
  const { data: bom } = useGetBOM();
  const { data: requirements } = useGetProductionRequirements();
  const { data: runs } = useGetProductionRuns();
  const { data: workforce } = useGetWorkforceAllocation();
  const { data: employees } = useGetEmployees();
  const { data: workflows } = useGetProductWorkflows();

  const generatePlan = useGenerateProductionPlan();
  const startProd = useStartProduction();
  const completeProd = useCompleteProduction();
  const allocateWorkforce = useAllocateWorkforce();

  const [completeOpen, setCompleteOpen] = useState(false);
  const [actualUnits, setActualUnits] = useState("");
  const [scrapUnits, setScrapUnits] = useState("");
  const [notes, setNotes] = useState("");
  const [startError, setStartError] = useState<string | null>(null);
  const [selectedProductForPlan, setSelectedProductForPlan] = useState("");

  const handleGeneratePlan = (productNameOverride?: string) => {
    const targetProduct = productNameOverride || selectedProductForPlan || undefined;
    generatePlan.mutate({ data: { productName: targetProduct } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetProductionPlanQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductionRequirementsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductionRunsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
        toast.success(`Production plan generated for ${targetProduct || "NexPhone X1"} — inventory check ran automatically`);
      },
      onError: (err: any) => {
        const msg = err?.data?.error ?? "Failed to generate production plan";
        toast.error(msg);
      }
    });
  };

  const handleStart = () => {
    setStartError(null);
    startProd.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetProductionPlanQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetWorkforceAllocationQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
        toast.success("Production run started");
      },
      onError: (err: any) => {
        const msg = err?.data?.error ?? "Failed to start production";
        const hint = err?.data?.hint;
        setStartError(hint ? `${msg} ${hint}` : msg);
        toast.error(msg);
      },
    });
  };

  const handleComplete = (e: React.FormEvent) => {
    e.preventDefault();
    completeProd.mutate({
      data: {
        actualUnits: actualUnits ? Number(actualUnits) : undefined,
        scrapUnits: scrapUnits ? Number(scrapUnits) : 0,
        notes,
      },
    }, {
      onSuccess: () => {
        setCompleteOpen(false);
        setActualUnits("");
        setScrapUnits("");
        setNotes("");
        queryClient.invalidateQueries({ queryKey: getGetProductionPlanQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductionRunsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetWorkforceAllocationQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEmployeesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductionRequirementsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
        toast.success("Production completed — inventory auto-reconciled, workers released");
      },
    });
  };

  const handleAllocate = () => {
    allocateWorkforce.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetWorkforceAllocationQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetEmployeesQueryKey() });
        toast.success("Production workforce allocated");
      },
    });
  };

  if (isPlanLoading) {
    return <div className="space-y-6"><Skeleton className="h-32 w-full" /><Skeleton className="h-[400px] w-full" /></div>;
  }

  const safeRequirements = Array.isArray(requirements) ? requirements : [];
  const safeEmployees = Array.isArray(employees) ? employees : [];
  const safeRuns = Array.isArray(runs) ? runs : [];
  const safeBOM = Array.isArray(bom) ? bom : [];
  const safeWorkflows = Array.isArray(workflows) ? workflows : [];

  const readyCount = safeRequirements.filter(r => r.shortage === 0).length;
  const blockedCount = safeRequirements.filter(r => r.shortage > 0).length;
  const totalReqs = safeRequirements.length;
  const readinessPct = totalReqs > 0 ? Math.round((readyCount / totalReqs) * 100) : 0;

  const assignedProduction = safeEmployees.filter(e => e.availability === "assigned" && e.department === "Production");
  const availableProduction = safeEmployees.filter(e => e.availability === "available" && e.department === "Production");

  const radialData = [{ name: "Readiness", value: readinessPct, fill: readinessPct === 100 ? "#10b981" : readinessPct > 60 ? "#f59e0b" : "#ef4444" }];

  const getStatusBadge = (status: string) => {
    const map: Record<string, string> = {
      planning: "bg-primary/10 text-primary border-primary/20",
      in_progress: "bg-warning/10 text-warning border-warning/20",
      completed: "bg-success/10 text-success border-success/20",
      idle: "bg-muted text-muted-foreground",
    };
    return map[status] ?? "";
  };

  const completedRuns = safeRuns.filter(r => r.status === "completed");
  const readyWorkflows = safeWorkflows.filter((w) => {
    const wf = w as typeof w & { produced?: boolean };
    return (
      wf.status === "completed" &&
      !wf.isCancelled &&
      !wf.produced
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Manufacturing Operations Planner</h2>
          <p className="text-muted-foreground text-sm">Production scheduling, workforce & execution</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {readyWorkflows.length > 0 && (
            <select
              value={selectedProductForPlan}
              onChange={(e) => setSelectedProductForPlan(e.target.value)}
              className="bg-card border border-border/50 rounded-md px-3 py-1.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-primary h-9"
            >
              <option value="">Default (Active Cycle)</option>
              {readyWorkflows.map((w) => (
                <option key={w.id} value={w.productName}>
                  {w.productName} ({w.forecastedUnits.toLocaleString()} units)
                </option>
              ))}
            </select>
          )}
          <Button onClick={() => handleGeneratePlan()} variant="outline" disabled={generatePlan.isPending} className="font-mono text-xs">
            <Settings className="mr-2 h-4 w-4" />
            {generatePlan.isPending ? "GENERATING..." : "GENERATE PLAN"}
          </Button>
          {(plan?.status === "planning" || plan?.status === "materials_check" || plan?.status === "ready") && (
            <Button onClick={handleStart} disabled={startProd.isPending} className="font-mono text-xs">
              <Play className="mr-2 h-4 w-4" />
              {startProd.isPending ? "STARTING..." : "START PRODUCTION"}
            </Button>
          )}
          {plan?.status === "in_progress" && (
            <Dialog open={completeOpen} onOpenChange={setCompleteOpen}>
              <DialogTrigger asChild>
                <Button className="font-mono text-xs bg-success hover:opacity-90 text-white">
                  <CheckSquare className="mr-2 h-4 w-4" />
                  COMPLETE RUN
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[440px] bg-card border-border/50 font-mono">
                <DialogHeader>
                  <DialogTitle className="font-sans uppercase">Log Production Yield</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleComplete} className="space-y-4 pt-4">
                  <div className="p-3 rounded-md bg-muted/50 border border-border/30 text-xs text-muted-foreground">
                    Target: <span className="text-foreground font-bold">{plan?.forecastTarget?.toLocaleString()} units</span>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Actual Units Produced</Label>
                    <Input
                      type="number"
                      value={actualUnits}
                      onChange={e => setActualUnits(e.target.value)}
                      placeholder={plan?.forecastTarget?.toString()}
                      className="bg-background/50 border-border/50"
                    />
                    <p className="text-xs text-muted-foreground">Leave blank to use target units</p>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Scrap / Defect Units</Label>
                    <Input
                      type="number"
                      value={scrapUnits}
                      onChange={e => setScrapUnits(e.target.value)}
                      placeholder="0"
                      className="bg-background/50 border-border/50"
                    />
                  </div>
                  {actualUnits && (
                    <div className="p-3 rounded-md bg-primary/5 border border-primary/20">
                      <div className="text-xs text-muted-foreground">Yield Estimate</div>
                      <div className="text-xl font-bold text-primary font-mono">
                        {Math.round(((Number(actualUnits) - Number(scrapUnits || 0)) / plan!.forecastTarget!) * 1000) / 10}%
                      </div>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Notes (optional)</Label>
                    <Textarea
                      value={notes}
                      onChange={e => setNotes(e.target.value)}
                      placeholder="Quality notes, issues encountered..."
                      className="bg-background/50 border-border/50 h-20 resize-none"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground border-t border-border/30 pt-3">
                    Completing will auto-reconcile inventory, update finished goods, and release all assigned workers.
                  </p>
                  <Button type="submit" className="w-full bg-success hover:opacity-90" disabled={completeProd.isPending}>
                    {completeProd.isPending ? "PROCESSING..." : "CONFIRM COMPLETION"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Ready for Production Queue */}
      <Card className="bg-card/50 border-border/50 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-border/10">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-success" />
            <CardTitle className="font-mono text-xs uppercase tracking-wider">Ready for Production Queue</CardTitle>
          </div>
          <Badge variant="outline" className="font-mono text-[10px] bg-success/10 text-success border-success/20 px-2 py-0.5">
            {readyWorkflows.length} Pipeline{readyWorkflows.length !== 1 ? 's' : ''} Ready
          </Badge>
        </CardHeader>
        <CardContent className="pt-4">
          {readyWorkflows.length === 0 ? (
            <div className="text-center py-6 text-xs text-muted-foreground font-mono">
              Queue is empty. No completed product workflows currently awaiting manufacturing planning.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {readyWorkflows.map((wf) => (
                <Card key={wf.id} className="bg-background/40 border-border/30 hover:border-primary/30 transition-all flex flex-col justify-between p-3.5 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold text-xs truncate max-w-[150px]">{wf.productName}</span>
                      <Badge className="text-[8px] font-mono uppercase bg-success/15 text-success border-success/30">
                        PIPELINE OK
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">
                      Target: <span className="text-foreground font-bold">{wf.forecastedUnits?.toLocaleString()} units</span>
                    </div>
                    {wf.completedAt && (
                      <div className="text-[10px] text-muted-foreground font-mono">
                        Cleared: {new Date(wf.completedAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                  <Button 
                    size="sm" 
                    onClick={() => handleGeneratePlan(wf.productName)} 
                    disabled={generatePlan.isPending}
                    className="w-full text-[10px] font-mono uppercase h-8 bg-primary hover:bg-primary/90 text-primary-foreground"
                  >
                    <Settings className="mr-1.5 h-3.5 w-3.5" />
                    {generatePlan.isPending ? "Planning..." : "PLAN MANUFACTURING"}
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Hard gate error */}
      {startError && (
        <div className="flex items-start gap-3 p-4 rounded-md border border-destructive/40 bg-destructive/5">
          <ShieldAlert className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold text-destructive font-mono uppercase">Production Blocked</p>
            <p className="text-sm text-muted-foreground mt-1">{startError}</p>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Target Units</CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{plan?.forecastTarget?.toLocaleString() ?? "---"}</div>
            <Badge variant="outline" className={`font-mono text-[10px] mt-1 ${getStatusBadge(plan?.status ?? "idle")}`}>
              {(plan?.status ?? "IDLE").toUpperCase()}
            </Badge>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Material Readiness</CardTitle>
            <Package className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{readyCount}<span className="text-muted-foreground text-sm font-normal"> / {totalReqs}</span></div>
            <Progress value={readinessPct} className="h-1.5 mt-2" />
          </CardContent>
        </Card>

        <Card className={`bg-card/50 ${blockedCount > 0 ? "border-destructive/30" : ""}`}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className={`text-xs uppercase ${blockedCount > 0 ? "text-destructive" : "text-muted-foreground"}`}>
              Blocked Materials
            </CardTitle>
            <AlertCircle className={`h-4 w-4 ${blockedCount > 0 ? "text-destructive" : "text-muted-foreground"}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${blockedCount > 0 ? "text-destructive" : ""}`}>{blockedCount}</div>
            <div className="text-xs text-muted-foreground mt-1 font-mono">
              {blockedCount > 0 ? "RESOLVE VIA PROCUREMENT" : "ALL CLEAR"}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Workers on Floor</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{assignedProduction.length}</div>
            <div className="text-xs text-muted-foreground mt-1 font-mono uppercase">
              {availableProduction.length} AVAILABLE
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Material Requirements with progress bars */}
        <Card className="bg-card/50 border-border/50 lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="font-mono text-sm uppercase">Material Requirements vs. Availability</CardTitle>
            <div className="flex items-center gap-2">
              <ResponsiveContainer width={60} height={60}>
                <RadialBarChart innerRadius={18} outerRadius={28} data={radialData} startAngle={90} endAngle={-270}>
                  <RadialBar dataKey="value" cornerRadius={4} />
                </RadialBarChart>
              </ResponsiveContainer>
              <span className="text-lg font-bold font-mono text-primary">{readinessPct}%</span>
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[340px]">
              <div className="space-y-3 pr-2">
                {safeRequirements.map((req, idx) => {
                  const pct = Math.min(100, req.availableQuantity > 0 ? Math.round((req.availableQuantity / req.requiredQuantity) * 100) : 0);
                  const isCritical = req.shortage > req.requiredQuantity * 0.5;
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold">{req.materialName}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-muted-foreground">
                            {req.availableQuantity.toLocaleString()} / {req.requiredQuantity.toLocaleString()} {req.unit}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-[9px] font-mono ${req.shortage === 0
                              ? "bg-success/10 text-success border-success/20"
                              : isCritical
                                ? "bg-destructive/10 text-destructive border-destructive/20"
                                : "bg-warning/10 text-warning border-warning/20"
                              }`}
                          >
                            {req.shortage === 0 ? "READY" : isCritical ? "CRITICAL" : "LOW"}
                          </Badge>
                        </div>
                      </div>
                      <Progress
                        value={pct}
                        className={`h-1.5 ${req.shortage === 0 ? "[&>div]:bg-success" : isCritical ? "[&>div]:bg-destructive" : "[&>div]:bg-warning"}`}
                      />
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Workforce Panel */}
        <div className="space-y-4">
          <Card className="bg-card/50 border-border/50">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="font-mono text-sm uppercase">Workforce Status</CardTitle>
              {availableProduction.length > 0 && assignedProduction.length === 0 && (
                <Button size="sm" variant="outline" className="h-7 text-[10px] font-mono" onClick={handleAllocate} disabled={allocateWorkforce.isPending}>
                  <UserCheck className="mr-1 h-3 w-3" />
                  ALLOCATE
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-2 rounded-md bg-muted/30 border border-border/30">
                  <div className="text-lg font-bold text-success">{workforce?.assignedEmployees ?? 0}</div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase">Assigned</div>
                </div>
                <div className="p-2 rounded-md bg-muted/30 border border-border/30">
                  <div className="text-lg font-bold">{workforce?.availableEmployees ?? 0}</div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase">Available</div>
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span className="font-mono uppercase">Utilization</span>
                  <span className="font-bold">{workforce?.utilizationPercent ?? 0}%</span>
                </div>
                <Progress value={workforce?.utilizationPercent ?? 0} className="h-1.5" />
              </div>
              <ScrollArea className="h-[120px]">
                <div className="space-y-1.5">
                  {assignedProduction.length > 0 ? assignedProduction.map(emp => (
                    <div key={emp.id} className="flex items-center justify-between p-2 rounded bg-accent/20 border border-border/20">
                      <span className="text-xs font-mono font-medium">{emp.name}</span>
                      <Badge variant="outline" className="text-[9px] bg-success/10 text-success border-success/20">ACTIVE</Badge>
                    </div>
                  )) : (
                    <div className="text-center py-4 text-xs text-muted-foreground font-mono">
                      {availableProduction.length > 0 ? "CLICK ALLOCATE TO ASSIGN STAFF" : "NO PRODUCTION STAFF AVAILABLE"}
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Active run info */}
          {plan?.status === "in_progress" && (
            <Card className="bg-warning/5 border-warning/20">
              <CardContent className="pt-4 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-warning animate-pulse" />
                  <span className="text-xs font-mono font-bold text-warning">RUN IN PROGRESS</span>
                </div>
                <div className="text-xs text-muted-foreground font-mono">
                  PRD-{plan.id} | Started {plan.startedAt ? new Date(plan.startedAt).toLocaleDateString() : "today"}
                </div>
                <div className="text-xs text-muted-foreground">
                  Target: <span className="text-foreground font-bold">{plan.forecastTarget?.toLocaleString()} units</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* BOM Table */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
            <ClipboardList className="h-4 w-4" />
            Bill of Materials
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border/50 overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left font-mono font-medium">Material</th>
                  <th className="px-4 py-3 text-left font-mono font-medium">Product</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Qty / Unit</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Req. for Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {safeBOM.map(item => {
                  const reqEntry = safeRequirements.find(r => r.materialName === item.materialName);
                  return (
                    <tr key={item.id} className="bg-card/30 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2.5 font-mono font-bold text-xs">{item.materialName}</td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{item.productName}</td>
                      <td className="px-4 py-2.5 font-mono text-right text-xs">{item.quantityPerUnit} {item.unit}</td>
                      <td className="px-4 py-2.5 font-mono text-right text-xs">
                        <span className={reqEntry && reqEntry.shortage > 0 ? "text-destructive font-bold" : "text-success"}>
                          {reqEntry?.requiredQuantity.toLocaleString() ?? "---"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Production History */}
      {completedRuns.length > 0 && (
        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
              <History className="h-4 w-4" />
              Production Run History
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-border/50 overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left font-mono font-medium">Run ID</th>
                    <th className="px-4 py-3 text-right font-mono font-medium">Target</th>
                    <th className="px-4 py-3 text-right font-mono font-medium">Actual</th>
                    <th className="px-4 py-3 text-right font-mono font-medium">Scrap</th>
                    <th className="px-4 py-3 text-right font-mono font-medium">Yield %</th>
                    <th className="px-4 py-3 text-left font-mono font-medium">Completed</th>
                    <th className="px-4 py-3 text-left font-mono font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {completedRuns.map(run => {
                    const yieldPct = run.yieldPercent ?? 100;
                    const yieldColor = yieldPct >= 95 ? "text-success" : yieldPct >= 85 ? "text-warning" : "text-destructive";
                    return (
                      <tr key={run.id} className="bg-card/30 hover:bg-muted/20 transition-colors">
                        <td className="px-4 py-2.5 font-mono font-bold text-xs">PRD-{run.id}</td>
                        <td className="px-4 py-2.5 font-mono text-right text-xs text-muted-foreground">{run.forecastTarget.toLocaleString()}</td>
                        <td className="px-4 py-2.5 font-mono text-right text-xs font-bold">{(run.actualUnits ?? run.forecastTarget).toLocaleString()}</td>
                        <td className="px-4 py-2.5 font-mono text-right text-xs text-destructive">{(run.scrapUnits ?? 0).toLocaleString()}</td>
                        <td className={`px-4 py-2.5 font-mono text-right font-bold text-sm ${yieldColor}`}>{yieldPct}%</td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">{run.completedAt ? new Date(run.completedAt).toLocaleDateString() : "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[200px] truncate">{run.notes ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {completedRuns.length > 1 && (
              <div className="mt-3 flex items-center gap-6 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" />
                  Avg Yield: <span className="font-bold text-foreground ml-1">
                    {Math.round(completedRuns.reduce((s, r) => s + (r.yieldPercent ?? 100), 0) / completedRuns.length * 10) / 10}%
                  </span>
                </span>
                <span>Total Runs: <span className="font-bold text-foreground">{completedRuns.length}</span></span>
                <span>Total Produced: <span className="font-bold text-foreground">
                  {completedRuns.reduce((s, r) => s + ((r.actualUnits ?? r.forecastTarget) - (r.scrapUnits ?? 0)), 0).toLocaleString()} units
                </span></span>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

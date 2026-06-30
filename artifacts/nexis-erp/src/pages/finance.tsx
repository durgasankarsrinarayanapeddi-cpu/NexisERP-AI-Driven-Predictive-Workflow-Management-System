import {
  useGetBudget,
  useGetTransactions,
  useGetPOApprovals,
  useGetFinanceSummary,
  useApprovePO,
  useUpdateBudget,
  getGetBudgetQueryKey,
  getGetTransactionsQueryKey,
  getGetPOApprovalsQueryKey,
  getGetFinanceSummaryQueryKey
} from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  CircleDollarSign, CheckSquare, XSquare, Banknote, Landmark,
  AlertCircle, Package, Truck, TrendingUp, ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { format } from "date-fns";
import { WorkflowApprovalPanel } from "@/components/WorkflowApprovalPanel";

interface POBreakdown {
  id: number;
  material: string;
  poNumber: string;
  supplier: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  leadTimeDays: number;
  status: string;
  createdAt: string;
  deliveredAt: string | null;
}

interface MaterialBreakdown {
  product: string;
  budget: {
    total: number;
    allocated: number;
    available: number;
    utilizationPct: number;
  };
  summary: {
    totalPOs: number;
    committedValue: number;
    pendingValue: number;
    deliveredValue: number;
    approvedCount: number;
    pendingCount: number;
    deliveredCount: number;
    inTransitCount: number;
    draftCount: number;
  };
  byMaterial: POBreakdown[];
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  draft: { label: "DRAFT", color: "bg-muted/20 text-muted-foreground border-muted/30" },
  pending_approval: { label: "PENDING FINANCE", color: "bg-warning/10 text-warning border-warning/30" },
  approved: { label: "IN TRANSIT", color: "bg-primary/10 text-primary border-blue-500/30" },
  delivered: { label: "DELIVERED", color: "bg-success/10 text-success border-success/30" },
  rejected: { label: "REJECTED", color: "bg-destructive/10 text-destructive border-destructive/30" },
};

export default function Finance() {
  const queryClient = useQueryClient();
  const { data: budget, isLoading: isBudgetLoading } = useGetBudget();
  const { data: transactions } = useGetTransactions();
  const { data: approvals } = useGetPOApprovals();
  const { data: summary } = useGetFinanceSummary();

  const { data: breakdown, isLoading: isBreakdownLoading } = useQuery<MaterialBreakdown>({
    queryKey: ["finance", "material-breakdown"],
    queryFn: async () => {
      const res = await fetch("/api/finance/material-breakdown");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: 15000,
  });

  const approvePO = useApprovePO();
  const updateBudget = useUpdateBudget();

  const [budgetOpen, setBudgetOpen] = useState(false);
  const [newBudget, setNewBudget] = useState("");

  const handleApprovePO = (poId: number, decision: "approved" | "rejected") => {
    approvePO.mutate({ id: poId, data: { decision } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetPOApprovalsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetBudgetQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetFinanceSummaryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: ["finance", "material-breakdown"] });
        toast.success(`Purchase Order ${decision}`);
      }
    });
  };

  const handleUpdateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBudget) return;
    updateBudget.mutate({ data: { totalBudget: Number(newBudget) } }, {
      onSuccess: () => {
        setBudgetOpen(false);
        setNewBudget("");
        queryClient.invalidateQueries({ queryKey: getGetBudgetQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetFinanceSummaryQueryKey() });
        queryClient.invalidateQueries({ queryKey: ["finance", "material-breakdown"] });
        toast.success("Enterprise budget updated");
      }
    });
  };

  if (isBudgetLoading) {
    return <div className="space-y-6"><Skeleton className="h-32 w-full" /><Skeleton className="h-[400px] w-full" /></div>;
  }

  const utilizationPct = breakdown?.budget.utilizationPct ?? summary?.budgetUtilizationPercent ?? 0;
  const isOverBudget = utilizationPct >= 90;

  const byMaterial = breakdown?.byMaterial ?? [];
  const deliveredPOs = byMaterial.filter(p => p.status === "delivered");
  const inTransitPOs = byMaterial.filter(p => p.status === "approved");
  const pendingPOs = byMaterial.filter(p => p.status === "pending_approval");
  const draftPOs = byMaterial.filter(p => p.status === "draft");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Enterprise Budget Control Layer</h2>
          <p className="text-muted-foreground text-sm">
            Financial approvals, fund allocation, and material-level procurement spend for{" "}
            <span className="text-primary font-bold">{breakdown?.product ?? "NexPhone X1"}</span>
          </p>
        </div>
        <Dialog open={budgetOpen} onOpenChange={setBudgetOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" className="font-mono text-xs">
              <Landmark className="mr-2 h-4 w-4" />
              UPDATE BUDGET
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px] bg-card border-border/50 font-mono">
            <DialogHeader>
              <DialogTitle className="font-sans uppercase">Modify Total Enterprise Budget</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleUpdateBudget} className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">New Total Budget Amount ($)</Label>
                <Input
                  type="number"
                  value={newBudget}
                  onChange={e => setNewBudget(e.target.value)}
                  placeholder={budget?.totalBudget.toString() || "0"}
                  className="bg-background/50 border-border/50 font-bold text-lg text-primary"
                />
              </div>
              <Button type="submit" className="w-full mt-4" disabled={updateBudget.isPending}>
                {updateBudget.isPending ? "UPDATING..." : "CONFIRM MODIFICATION"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Budget KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Total Budget</CardTitle>
            <CircleDollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">${(breakdown?.budget.total ?? summary?.totalBudget ?? 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">ENTERPRISE CEILING</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Committed</CardTitle>
            <Banknote className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-warning">${(breakdown?.summary.committedValue ?? summary?.allocatedFunds ?? 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">APPROVED POs</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Pending Approval</CardTitle>
            <AlertCircle className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-warning">${(breakdown?.summary.pendingValue ?? 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">{breakdown?.summary.pendingCount ?? 0} POs WAITING</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Available</CardTitle>
            <CircleDollarSign className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">${(breakdown?.budget.available ?? summary?.availableFunds ?? 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">UNALLOCATED</div>
          </CardContent>
        </Card>
      </div>

      {/* Budget utilization bar */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader className="pb-2">
          <CardTitle className="font-mono text-sm uppercase flex items-center justify-between">
            <span>Budget Utilization — {breakdown?.product ?? "NexPhone X1"} Manufacturing Cycle</span>
            <span className={isOverBudget ? "text-destructive" : "text-primary"}>{utilizationPct.toFixed(1)}%</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Progress value={utilizationPct} className="h-3 bg-muted" />
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground mt-1.5">
            <span>${(breakdown?.summary.committedValue ?? 0).toLocaleString()} committed</span>
            {breakdown?.summary.pendingValue ? <span>${breakdown.summary.pendingValue.toLocaleString()} pending approval</span> : null}
            <span>${(breakdown?.budget.available ?? 0).toLocaleString()} available</span>
          </div>
          {isOverBudget && (
            <div className="mt-2 flex items-center gap-2 text-xs text-destructive font-mono">
              <AlertCircle className="h-3 w-3" />
              WARNING: CRITICAL BUDGET UTILIZATION — APPROACHING CEILING
            </div>
          )}
        </CardContent>
      </Card>

      {/* POs Pending Approval — action required */}
      {pendingPOs.length > 0 && (
        <Card className="bg-warning/5 border-warning/20">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-sm uppercase flex items-center gap-2 text-warning">
              <CheckSquare className="h-4 w-4" />
              Action Required — {pendingPOs.length} Purchase Order{pendingPOs.length > 1 ? "s" : ""} Awaiting Finance Approval
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {approvals?.map((po) => (
                <div key={po.id} className="flex items-center gap-4 p-3 rounded border border-warning/20 bg-card/40">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-primary">{po.poNumber}</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="font-mono text-xs font-bold text-warning">${po.totalCost.toLocaleString()}</span>
                    </div>
                    <div className="text-sm">
                      <span className="text-foreground font-medium">{po.material}</span>
                      <span className="text-muted-foreground"> — {po.quantity.toLocaleString()} units @ ${po.unitCost}/unit from </span>
                      <span className="text-foreground">{po.supplierName}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                      Lead time: {po.leadTimeDays} day{po.leadTimeDays !== 1 ? "s" : ""} · Raised {format(new Date(po.createdAt), "MMM d, HH:mm")}
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      className="h-8 bg-success hover:bg-success text-white font-mono text-xs"
                      onClick={() => handleApprovePO(po.id, "approved")}
                      disabled={approvePO.isPending}
                    >
                      <CheckSquare className="h-3.5 w-3.5 mr-1" />
                      APPROVE
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-destructive border-destructive/30 hover:bg-destructive/10 font-mono text-xs"
                      onClick={() => handleApprovePO(po.id, "rejected")}
                      disabled={approvePO.isPending}
                    >
                      <XSquare className="h-3.5 w-3.5 mr-1" />
                      REJECT
                    </Button>
                  </div>
                </div>
              ))}
              {(!approvals || approvals.length === 0) && (
                <p className="text-xs text-muted-foreground font-mono text-center py-2">No POs currently pending</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Material Fund Allocation — the "where did the money go" view */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader className="pb-3">
          <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
            <Package className="h-4 w-4" />
            Material Fund Allocation — Where the Money Went
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isBreakdownLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : byMaterial.length === 0 ? (
            <div className="text-center py-8 text-xs text-muted-foreground font-mono">
              No purchase orders yet — shortage detection will trigger procurement
            </div>
          ) : (
            <>
              {/* Summary pills */}
              <div className="flex flex-wrap gap-2 mb-4">
                {deliveredPOs.length > 0 && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-success/30 bg-success/5 text-xs font-mono">
                    <div className="h-1.5 w-1.5 rounded-full bg-success" />
                    <span className="text-success font-bold">{deliveredPOs.length} delivered</span>
                    <span className="text-muted-foreground">${breakdown?.summary.deliveredValue.toLocaleString()}</span>
                  </div>
                )}
                {inTransitPOs.length > 0 && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-blue-500/30 bg-blue-500/5 text-xs font-mono">
                    <Truck className="h-3 w-3 text-primary" />
                    <span className="text-primary font-bold">{inTransitPOs.length} in transit</span>
                  </div>
                )}
                {pendingPOs.length > 0 && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-warning/30 bg-warning/5 text-xs font-mono">
                    <AlertCircle className="h-3 w-3 text-warning" />
                    <span className="text-warning font-bold">{pendingPOs.length} pending finance</span>
                    <span className="text-muted-foreground">${breakdown?.summary.pendingValue.toLocaleString()}</span>
                  </div>
                )}
                {draftPOs.length > 0 && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-muted/30 bg-muted/5 text-xs font-mono text-muted-foreground">
                    {draftPOs.length} draft
                  </div>
                )}
              </div>

              <ScrollArea className="h-[320px] rounded-md border border-border/50">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-mono">Material</th>
                      <th className="px-3 py-2.5 text-left font-mono">PO / Supplier</th>
                      <th className="px-3 py-2.5 text-right font-mono">Qty</th>
                      <th className="px-3 py-2.5 text-right font-mono">Unit</th>
                      <th className="px-3 py-2.5 text-right font-mono">Total</th>
                      <th className="px-3 py-2.5 text-center font-mono">Status</th>
                      <th className="px-3 py-2.5 text-right font-mono">Timeline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {byMaterial.map((po) => {
                      const sc = STATUS_CONFIG[po.status] ?? STATUS_CONFIG.draft;
                      return (
                        <tr key={po.id} className="bg-card/20 hover:bg-card/40 transition-colors">
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-foreground">{po.material}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-mono text-primary text-[10px]">{po.poNumber}</div>
                            <div className="text-muted-foreground">{po.supplier}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold">{po.quantity.toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">${po.unitCost}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">${po.totalCost.toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-center">
                            <Badge variant="outline" className={`text-[9px] font-mono ${sc.color}`}>
                              {sc.label}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right text-muted-foreground font-mono text-[10px]">
                            {po.deliveredAt
                              ? <span className="text-success">{format(new Date(po.deliveredAt), "MMM d, HH:mm")}</span>
                              : po.status === "approved"
                              ? <span className="text-primary">{po.leadTimeDays}d lead</span>
                              : format(new Date(po.createdAt), "MMM d, HH:mm")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-muted/30 sticky bottom-0">
                    <tr>
                      <td colSpan={4} className="px-3 py-2.5 font-mono text-xs font-bold text-muted-foreground uppercase">Total committed</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-primary text-sm">
                        ${(breakdown?.summary.committedValue ?? 0).toLocaleString()}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </ScrollArea>
            </>
          )}
        </CardContent>
      </Card>

      <WorkflowApprovalPanel
        filterStage="finance_approval"
        title="Workflow Budget Gate Approvals"
        allowedRoles={["finance", "admin"]}
      />

      {/* Financial Ledger */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            Financial Ledger — Transaction History
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[280px] rounded-md border border-border/50">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3 text-left font-mono font-medium">Type</th>
                  <th className="px-4 py-3 text-left font-mono font-medium">Description</th>
                  <th className="px-4 py-3 text-left font-mono font-medium">PO Ref</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Amount</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {transactions?.map((tx) => (
                  <tr key={tx.id} className="bg-card/30">
                    <td className="px-4 py-3">
                      <span className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded border ${tx.type === "allocation" ? "text-warning border-warning/30 bg-warning/10" : "text-success border-success/30 bg-success/10"}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm">{tx.description}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] text-primary">{tx.relatedPO ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-right font-medium">
                      <span className={tx.type === "allocation" ? "text-warning" : "text-success"}>
                        {tx.type === "allocation" ? "−" : "+"}${tx.amount.toLocaleString()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                      {format(new Date(tx.createdAt), "MMM d, HH:mm")}
                    </td>
                  </tr>
                ))}
                {(!transactions || transactions.length === 0) && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground font-mono text-xs">
                      NO TRANSACTIONS YET — APPROVE A PO TO ALLOCATE FUNDS
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

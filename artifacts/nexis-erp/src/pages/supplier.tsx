import {
  useGetSuppliers,
  useGetPurchaseOrders,
  useGetProcurementRequests,
  useGetSupplierSummary,
  useCreatePurchaseOrder,
  useSubmitPurchaseOrder,
  useConfirmDelivery,
  useBulkGeneratePOs,
  getGetPurchaseOrdersQueryKey,
  getGetProcurementRequestsQueryKey,
  getGetSupplierSummaryQueryKey,
  getGetMaterialsQueryKey,
  getGetInventoryMovementsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Truck, ShoppingCart, CheckCircle, PackageOpen, FileText, Zap,
  DollarSign, Clock, ArrowRight, TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
} from "recharts";

const PO_STATUS_STEPS = ["draft", "pending_approval", "approved", "delivered"];
const PO_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  pending_approval: "Pending Approval",
  approved: "Approved",
  rejected: "Rejected",
  delivered: "Delivered",
};
const PO_STATUS_COLORS: Record<string, string> = {
  draft: "text-muted-foreground",
  submitted: "text-primary",
  pending_approval: "text-warning",
  approved: "text-success",
  rejected: "text-destructive",
  delivered: "text-primary",
};

const PRIORITY_COLORS: Record<string, string> = {
  critical: "bg-destructive/10 text-destructive border-destructive/20",
  high: "bg-warning/10 text-warning border-warning/20",
  medium: "bg-primary/10 text-blue-500 border-primary/20",
  low: "bg-muted text-muted-foreground border-muted",
};

const PIE_COLORS = ["#667eea", "#48bb78", "#ed8936", "#f56565", "#9f7aea"];

function POStatusTimeline({ status }: { status: string }) {
  const steps = status === "rejected"
    ? ["draft", "pending_approval", "rejected"]
    : PO_STATUS_STEPS;
  const current = steps.indexOf(status === "submitted" ? "pending_approval" : status);

  return (
    <div className="flex items-center gap-1 mt-1.5">
      {steps.map((step, i) => {
        const isActive = i <= current;
        const isCurrent = i === current;
        const isRejected = step === "rejected";
        return (
          <div key={step} className="flex items-center gap-1">
            <div className={`h-1.5 w-1.5 rounded-full ${isRejected && isCurrent
              ? "bg-destructive"
              : isCurrent
                ? "bg-primary ring-2 ring-primary/30"
                : isActive
                  ? "bg-success"
                  : "bg-muted"
              }`} />
            {i < steps.length - 1 && (
              <div className={`h-px w-4 ${i < current ? "bg-success/60" : "bg-muted"}`} />
            )}
          </div>
        );
      })}
      <span className={`text-[9px] font-mono ml-1 ${PO_STATUS_COLORS[status] ?? "text-muted-foreground"}`}>
        {PO_STATUS_LABELS[status] ?? status}
      </span>
    </div>
  );
}

export default function Supplier() {
  const queryClient = useQueryClient();
  const { data: suppliers, isLoading: isSuppliersLoading } = useGetSuppliers();
  const { data: pos } = useGetPurchaseOrders();
  const { data: requests } = useGetProcurementRequests();
  const { data: summary } = useGetSupplierSummary();

  const createPO = useCreatePurchaseOrder();
  const submitPO = useSubmitPurchaseOrder();
  const confirmDelivery = useConfirmDelivery();
  const bulkGenerate = useBulkGeneratePOs();

  const [poOpen, setPoOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState("");
  const [poMaterial, setPoMaterial] = useState("");
  const [poQty, setPoQty] = useState("");

  const handleCreatePO = (e: React.FormEvent) => {
    e.preventDefault();
    if (!poSupplierId || !poMaterial || !poQty) return;
    createPO.mutate({
      data: { supplierId: Number(poSupplierId), material: poMaterial, quantity: Number(poQty) },
    }, {
      onSuccess: () => {
        setPoOpen(false);
        setPoSupplierId("");
        setPoMaterial("");
        setPoQty("");
        queryClient.invalidateQueries({ queryKey: getGetPurchaseOrdersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetSupplierSummaryQueryKey() });
        toast.success("Purchase Order drafted");
      },
    });
  };

  const handleSubmitPO = (poId: number) => {
    submitPO.mutate({ id: poId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetPurchaseOrdersQueryKey() });
        toast.success("PO submitted to Finance for approval");
      },
    });
  };

  const handleConfirmDelivery = (poId: number) => {
    confirmDelivery.mutate({ id: poId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetPurchaseOrdersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetSupplierSummaryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProcurementRequestsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMaterialsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetInventoryMovementsQueryKey() });
        toast.success("Delivery confirmed — inventory updated automatically");
      },
    });
  };

  const handleBulkGenerate = () => {
    bulkGenerate.mutate(undefined, {
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: getGetPurchaseOrdersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProcurementRequestsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetSupplierSummaryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMaterialsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetInventoryMovementsQueryKey() });
        if (data.created === 0) {
          toast.info("No pending shortage requests to generate POs for");
        } else {
          toast.success(`${data.created} Purchase Order(s) auto-generated and received into inventory${data.skipped > 0 ? ` (${data.skipped} skipped — no supplier match)` : ""}`);
        }
      },
    });
  };

  if (isSuppliersLoading) {
    return <div className="space-y-6"><Skeleton className="h-32 w-full" /><Skeleton className="h-[400px] w-full" /></div>;
  }

  const pendingRequests = (requests ?? []).filter(r => r.status === "pending");
  const activePOs = (pos ?? []).filter(p => !["rejected", "delivered"].includes(p.status));
  const deliveredPOs = (pos ?? []).filter(p => p.status === "delivered");
  const totalSpend = deliveredPOs.reduce((s, p) => s + p.totalCost, 0);

  // Spend by supplier pie chart
  const spendData = (suppliers ?? []).map((s, i) => {
    const supplierPOs = (pos ?? []).filter(p => p.supplierId === s.id && p.status !== "rejected");
    const spend = supplierPOs.reduce((sum, p) => sum + p.totalCost, 0);
    return { name: s.name, value: spend, color: PIE_COLORS[i % PIE_COLORS.length] };
  }).filter(s => s.value > 0);

  // Supplier directory bar chart (unit cost comparison)
  const supplierCostData = (suppliers ?? []).map(s => ({
    name: s.name.length > 12 ? s.name.slice(0, 12) + "…" : s.name,
    fullName: s.name,
    unitCost: s.unitCost,
    leadTime: s.leadTimeDays,
    rating: s.rating,
  }));

  const selectedSupplier = suppliers?.find(s => s.id === Number(poSupplierId));
  const estimatedCost = selectedSupplier && poQty ? selectedSupplier.unitCost * Number(poQty) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Supply Chain Coordination</h2>
          <p className="text-muted-foreground text-sm">Vendor management, procurement & spend analytics</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {pendingRequests.length > 0 && (
            <Button
              variant="outline"
              onClick={handleBulkGenerate}
              disabled={bulkGenerate.isPending}
              className="font-mono text-xs border-warning/30 text-warning hover:bg-warning/10"
            >
              <Zap className="mr-2 h-4 w-4" />
              {bulkGenerate.isPending ? "GENERATING..." : `AUTO-GENERATE ${pendingRequests.length} PO(S)`}
            </Button>
          )}
          <Dialog open={poOpen} onOpenChange={setPoOpen}>
            <DialogTrigger asChild>
              <Button className="font-mono text-xs">
                <FileText className="mr-2 h-4 w-4" />
                GENERATE PO
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[440px] bg-card border-border/50 font-mono">
              <DialogHeader>
                <DialogTitle className="font-sans uppercase">Draft Purchase Order</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreatePO} className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Supplier</Label>
                  <Select value={poSupplierId} onValueChange={setPoSupplierId}>
                    <SelectTrigger className="bg-background/50 border-border/50">
                      <SelectValue placeholder="Select supplier..." />
                    </SelectTrigger>
                    <SelectContent>
                      {suppliers?.map(s => (
                        <SelectItem key={s.id} value={s.id.toString()}>
                          <span className="font-mono">{s.name}</span>
                          <span className="text-muted-foreground ml-2 text-xs">({s.material} · ${s.unitCost}/unit · {s.leadTimeDays}d)</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Material</Label>
                  <Input
                    value={poMaterial}
                    onChange={e => setPoMaterial(e.target.value)}
                    placeholder={selectedSupplier?.material ?? "Material name"}
                    className="bg-background/50 border-border/50 uppercase"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Quantity</Label>
                  <Input
                    type="number"
                    value={poQty}
                    onChange={e => setPoQty(e.target.value)}
                    className="bg-background/50 border-border/50"
                  />
                </div>
                {estimatedCost !== null && (
                  <div className="p-3 rounded-md bg-primary/5 border border-primary/20">
                    <div className="text-xs text-muted-foreground">Estimated Total</div>
                    <div className="text-xl font-bold text-primary font-mono">${estimatedCost.toLocaleString()}</div>
                    <div className="text-[10px] text-muted-foreground mt-1">
                      {selectedSupplier?.leadTimeDays}d lead time · {selectedSupplier?.rating} supplier
                    </div>
                  </div>
                )}
                <Button type="submit" className="w-full mt-4" disabled={createPO.isPending}>
                  {createPO.isPending ? "DRAFTING..." : "CREATE DRAFT PO"}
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
            <CardTitle className="text-xs uppercase text-muted-foreground">Suppliers</CardTitle>
            <Truck className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalSuppliers ?? 0}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">
              {(suppliers ?? []).filter(s => s.rating === "preferred").length} PREFERRED
            </div>
          </CardContent>
        </Card>

        <Card className={`bg-card/50 ${(summary?.pendingPOs ?? 0) > 0 ? "border-warning/20" : ""}`}>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Active POs</CardTitle>
            <ShoppingCart className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(summary?.pendingPOs ?? 0) > 0 ? "text-warning" : ""}`}>
              {activePOs.length}
            </div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">{summary?.pendingPOs ?? 0} PENDING APPROVAL</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Awaiting Delivery</CardTitle>
            <PackageOpen className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{summary?.awaitingDelivery ?? 0}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">{summary?.approvedOrders ?? 0} APPROVED</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Total Spend</CardTitle>
            <DollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary font-mono">${totalSpend.toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1">{deliveredPOs.length} DELIVERED POS</div>
          </CardContent>
        </Card>
      </div>

      {/* Procurement Requests + Spend Analytics */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="bg-card/50 border-border/50">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="font-mono text-sm uppercase">Shortage Requests</CardTitle>
            {pendingRequests.length > 0 && (
              <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20 font-mono text-[10px]">
                {pendingRequests.length} PENDING
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[280px] rounded-md border border-border/50">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-4 py-3 text-left font-mono font-medium">Material</th>
                    <th className="px-4 py-3 text-right font-mono font-medium">Qty Needed</th>
                    <th className="px-4 py-3 text-center font-mono font-medium">Priority</th>
                    <th className="px-4 py-3 text-center font-mono font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {requests?.map(req => (
                    <tr key={req.id} className="bg-card/30">
                      <td className="px-4 py-3 font-mono font-bold text-xs">{req.material}</td>
                      <td className="px-4 py-3 font-mono text-right text-xs">{req.requiredQuantity.toLocaleString()} <span className="text-muted-foreground">{req.unit}</span></td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant="outline" className={`font-mono text-[9px] uppercase ${PRIORITY_COLORS[req.priority] ?? ""}`}>
                          {req.priority}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-[10px] uppercase font-bold font-mono ${req.status === "fulfilled"
                          ? "text-success" : req.status === "in_progress"
                            ? "text-primary" : "text-warning"
                          }`}>{req.status}</span>
                      </td>
                    </tr>
                  ))}
                  {(!requests || requests.length === 0) && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground font-mono text-xs">NO ACTIVE REQUESTS</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Spend Analytics */}
        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Spend Analytics
            </CardTitle>
          </CardHeader>
          <CardContent>
            {spendData.length > 0 ? (
              <div className="space-y-4">
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie data={spendData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={3}>
                      {spendData.map((entry, index) => (
                        <Cell key={index} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", fontSize: 11 }}
                      formatter={(value: number) => [`$${value.toLocaleString()}`, "Spend"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5">
                  {spendData.map((entry, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
                        <span className="font-mono text-muted-foreground">{entry.name}</span>
                      </div>
                      <span className="font-bold font-mono">${entry.value.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-[200px] flex flex-col items-center justify-center text-muted-foreground text-sm font-mono gap-2">
                <DollarSign className="h-8 w-8 opacity-30" />
                NO SPEND DATA YET
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Supplier Scorecard */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase flex items-center gap-2">
            <Truck className="h-4 w-4" />
            Supplier Directory & Performance
          </CardTitle>
        </CardHeader>
        <CardContent>
          {supplierCostData.length > 0 && (
            <div className="mb-4">
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={supplierCostData} margin={{ top: 4, right: 4, bottom: 20, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#718096" }} angle={-20} textAnchor="end" />
                  <YAxis tick={{ fontSize: 9, fill: "#718096" }} />
                  <Tooltip
                    contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", fontSize: 11 }}
                    formatter={(value: number, name: string) => [name === "unitCost" ? `$${value}` : `${value}d`, name === "unitCost" ? "Unit Cost" : "Lead Time"]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ""}
                  />
                  <Legend formatter={(v) => v === "unitCost" ? "Unit Cost ($)" : "Lead Time (days)"} wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="unitCost" fill="#667eea" name="unitCost" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="leadTime" fill="#ed8936" name="leadTime" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {suppliers?.map(s => {
              const supplierPOs = (pos ?? []).filter(p => p.supplierId === s.id);
              const delivered = supplierPOs.filter(p => p.status === "delivered").length;
              const totalPOs = supplierPOs.length;
              const onTimeRate = totalPOs > 0 ? Math.round((delivered / totalPOs) * 100) : null;
              const totalSpend = supplierPOs.filter(p => p.status !== "rejected").reduce((sum, p) => sum + p.totalCost, 0);
              return (
                <div key={s.id} className="p-3 rounded-md border border-border/30 bg-card/30 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono font-bold text-xs">{s.name}</span>
                    <Badge variant="outline" className={`text-[9px] font-mono shrink-0 ${s.rating === "preferred"
                      ? "bg-success/10 text-success border-success/20"
                      : s.rating === "standard"
                        ? "bg-primary/10 text-primary border-primary/20"
                        : "bg-muted text-muted-foreground"
                      }`}>
                      {s.rating.toUpperCase()}
                    </Badge>
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono">{s.material}</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-muted-foreground font-mono text-[9px]">UNIT COST</div>
                      <div className="font-bold font-mono text-primary">${s.unitCost}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground font-mono text-[9px]">LEAD TIME</div>
                      <div className="font-bold font-mono flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" />{s.leadTimeDays}d
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground font-mono text-[9px]">TOTAL POS</div>
                      <div className="font-bold font-mono">{totalPOs}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground font-mono text-[9px]">DELIVERED</div>
                      <div className={`font-bold font-mono ${onTimeRate !== null && onTimeRate >= 80 ? "text-success" : onTimeRate !== null ? "text-warning" : "text-muted-foreground"}`}>
                        {onTimeRate !== null ? `${onTimeRate}%` : "—"}
                      </div>
                    </div>
                  </div>
                  {totalSpend > 0 && (
                    <div className="border-t border-border/30 pt-2 text-[10px] text-muted-foreground font-mono">
                      Total: <span className="text-foreground font-bold">${totalSpend.toLocaleString()}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Purchase Orders */}
      <Card className="bg-card/50 border-border/50">
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase">Purchase Orders</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px] rounded-md border border-border/50">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3 text-left font-mono font-medium">PO # / Supplier</th>
                  <th className="px-4 py-3 text-left font-mono font-medium">Material</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Qty</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Total</th>
                  <th className="px-4 py-3 text-left font-mono font-medium">Pipeline</th>
                  <th className="px-4 py-3 text-right font-mono font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {pos?.map(po => (
                  <tr key={po.id} className="bg-card/30 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-xs">{po.poNumber}</div>
                      <div className="text-xs text-muted-foreground">{po.supplierName}</div>
                      <div className="text-[10px] text-muted-foreground font-mono flex items-center gap-1 mt-0.5">
                        <Clock className="h-2.5 w-2.5" />{po.leadTimeDays}d lead
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{po.material}</td>
                    <td className="px-4 py-3 font-mono text-right text-xs">{po.quantity.toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-right text-xs font-bold">${po.totalCost.toLocaleString()}</td>
                    <td className="px-4 py-3 min-w-[180px]">
                      <POStatusTimeline status={po.status} />
                      {po.deliveredAt && (
                        <div className="text-[9px] text-muted-foreground font-mono mt-1">
                          Delivered {new Date(po.deliveredAt).toLocaleDateString()}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {po.status === "draft" && (
                        <Button size="sm" variant="outline" className="h-7 text-[10px] px-2 font-mono" onClick={() => handleSubmitPO(po.id)} disabled={submitPO.isPending}>
                          SUBMIT <ArrowRight className="ml-1 h-2.5 w-2.5" />
                        </Button>
                      )}
                      {po.status === "approved" && (
                        <Button size="sm" className="h-7 text-[10px] px-2 font-mono bg-success hover:opacity-90 text-white" onClick={() => handleConfirmDelivery(po.id)} disabled={confirmDelivery.isPending}>
                          RECEIVE
                        </Button>
                      )}
                      {po.status === "delivered" && (
                        <span className="text-[10px] text-success font-mono font-bold">COMPLETE</span>
                      )}
                      {po.status === "rejected" && (
                        <span className="text-[10px] text-destructive font-mono font-bold">REJECTED</span>
                      )}
                    </td>
                  </tr>
                ))}
                {(!pos || pos.length === 0) && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground font-mono text-xs">NO PURCHASE ORDERS</td>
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

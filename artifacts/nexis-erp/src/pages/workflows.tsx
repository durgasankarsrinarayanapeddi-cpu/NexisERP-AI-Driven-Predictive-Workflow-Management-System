import { useState, useCallback } from "react";
import {
  useGetProductWorkflows,
  getGetProductWorkflowsQueryKey,
} from "@workspace/api-client-react";
import type { ProductWorkflowSummary } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CheckCircle,
  Clock,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Activity,
  GitBranch,
  ChevronRight,
  ShieldCheck,
  CircleDollarSign,
} from "lucide-react";
import { useSSE } from "@/hooks/useSSE";
import type { SSEEvent, WorkflowUpdateEvent, NotificationEvent } from "@/hooks/useSSE";

const STAGES = [
  { key: "forecast_ready", label: "Forecast" },
  { key: "forecast_approved", label: "Approved" },
  { key: "production_planning", label: "Planning" },
  { key: "inventory_check", label: "Inventory" },
  { key: "procurement_needed", label: "Procure" },
  { key: "po_created", label: "PO" },
  { key: "finance_approval", label: "Finance" },
  { key: "budget_approved", label: "Budget" },
  { key: "awaiting_delivery", label: "Delivery" },
  { key: "materials_received", label: "Materials" },
  { key: "production_started", label: "Prod." },
  { key: "production_completed", label: "Done" },
] as const;

const STAGE_INDEX = Object.fromEntries(STAGES.map((s, i) => [s.key, i]));

interface LiveEvent {
  id: string;
  type: "workflow_update" | "notification" | "approval_request" | "approval_decision";
  message: string;
  productName?: string;
  timestamp: string;
  variant: "info" | "warning" | "success" | "error" | "automation";
}

function getStatusColor(status: string, isCancelled: boolean) {
  if (isCancelled) return "text-trend-down border-red-500/30 bg-red-500/5";
  switch (status) {
    case "completed": return "text-success border-success/30 bg-success/5";
    case "in_progress": return "text-primary border-primary/30 bg-primary/5";
    case "awaiting_approval": return "text-warning border-warning/30 bg-warning/5";
    case "on_hold": return "text-warning border-warning/30 bg-orange-500/5";
    case "cancelled": return "text-trend-down border-red-500/30 bg-red-500/5";
    default: return "text-muted-foreground border-border/30 bg-card/30";
  }
}

function StatusBadge({ status, isCancelled }: { status: string; isCancelled: boolean }) {
  const label = isCancelled ? "CANCELLED" : status.replace(/_/g, " ").toUpperCase();
  const color = getStatusColor(status, isCancelled);
  return (
    <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${color}`}>
      {label}
    </span>
  );
}

function StrategyBadge({ strategy }: { strategy: string }) {
  if (strategy === "maximize_growth") {
    return (
      <span className="flex items-center gap-1 text-[9px] font-mono text-success">
        <TrendingUp className="h-2.5 w-2.5" /> MAXIMIZE
      </span>
    );
  }
  if (strategy === "minimize_loss") {
    return (
      <span className="flex items-center gap-1 text-[9px] font-mono text-trend-down">
        <TrendingDown className="h-2.5 w-2.5" /> MIN LOSS
      </span>
    );
  }
  return (
    <span className="text-[9px] font-mono text-muted-foreground uppercase">
      {strategy.replace(/_/g, " ")}
    </span>
  );
}

function StageProgress({ stage, status, isCancelled }: { stage: string; status: string; isCancelled: boolean }) {
  const currentIdx = STAGE_INDEX[stage as keyof typeof STAGE_INDEX] ?? 0;

  return (
    <div className="space-y-1.5">
      <div className="flex gap-0.5">
        {STAGES.map((s, i) => {
          const isDone = i < currentIdx;
          const isCurrent = i === currentIdx;
          const isPending = i > currentIdx;

          let bg = "bg-border/30";
          if (isCancelled) bg = i <= currentIdx ? "bg-red-500/30" : "bg-border/20";
          else if (status === "on_hold" && i <= currentIdx) bg = "bg-orange-500/30";
          else if (isDone) bg = "bg-primary/60";
          else if (isCurrent) {
            if (status === "awaiting_approval") bg = "bg-warning";
            else if (status === "completed") bg = "bg-success";
            else bg = "bg-primary animate-pulse";
          }
          else if (isPending) bg = "bg-border/20";

          return (
            <div
              key={s.key}
              className={`h-1.5 flex-1 rounded-sm transition-all ${bg}`}
              title={s.label}
            />
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[9px] text-muted-foreground font-mono">
        <span>{STAGES[currentIdx]?.label ?? stage}</span>
        <span>{currentIdx + 1}/{STAGES.length}</span>
      </div>
    </div>
  );
}

function ApprovalGateTag({ wf }: { wf: ProductWorkflowSummary }) {
  if (wf.status !== "awaiting_approval" && !(wf.status === "on_hold" && !wf.isCancelled)) return null;

  const isForecast = wf.pendingApproval?.type === "forecast_approval" || wf.stage === "forecast_ready";
  const isFinance = wf.pendingApproval?.type === "budget_approval" || wf.stage === "finance_approval";
  const isHold = wf.status === "on_hold";

  return (
    <div className={`flex items-center gap-1.5 text-[10px] font-mono rounded px-2 py-1.5 border ${
      isHold
        ? "text-warning bg-orange-500/5 border-orange-500/20"
        : "text-warning bg-warning/5 border-warning/20"
    }`}>
      {isForecast ? (
        <ShieldCheck className="h-3 w-3 shrink-0" />
      ) : isFinance ? (
        <CircleDollarSign className="h-3 w-3 shrink-0" />
      ) : (
        <AlertTriangle className="h-3 w-3 shrink-0" />
      )}
      <span>
        {isHold ? "On hold — " : ""}
        {isForecast
          ? "Awaiting Sales Admin decision"
          : isFinance
          ? "Awaiting Finance Admin decision"
          : "Awaiting approval"}
      </span>
    </div>
  );
}

function WorkflowCard({ wf }: { wf: ProductWorkflowSummary }) {
  const isCompleted = wf.status === "completed";

  return (
    <Card className={`border transition-all ${
      wf.status === "awaiting_approval"
        ? "border-warning/40 bg-warning/3"
        : wf.isCancelled
        ? "border-red-500/20 bg-red-500/3 opacity-60"
        : isCompleted
        ? "border-success/30 bg-success/3"
        : wf.status === "on_hold"
        ? "border-warning/30 bg-orange-500/3"
        : "border-border/40 bg-card/50"
    }`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm truncate">{wf.productName}</span>
              <StrategyBadge strategy={wf.forecastStrategy} />
            </div>
            <div className="text-xs text-muted-foreground font-mono mt-0.5">
              {wf.forecastedUnits.toLocaleString()} units forecasted
            </div>
          </div>
          <StatusBadge status={wf.status} isCancelled={wf.isCancelled} />
        </div>

        <StageProgress stage={wf.stage} status={wf.status} isCancelled={wf.isCancelled} />

        {wf.latestEvent && (
          <div className="text-[10px] text-muted-foreground font-mono bg-muted/20 rounded px-2 py-1.5 leading-relaxed line-clamp-2">
            {wf.latestEvent.description}
          </div>
        )}

        <ApprovalGateTag wf={wf} />

        {isCompleted && (
          <div className="flex items-center gap-1 text-[10px] font-mono text-success">
            <CheckCircle className="h-3 w-3" />
            Completed {wf.completedAt ? new Date(wf.completedAt).toLocaleDateString() : ""}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function LiveFeed({ events }: { events: LiveEvent[] }) {
  return (
    <Card className="bg-card/50 border-border/40 h-full flex flex-col">
      <CardHeader className="pb-2 shrink-0 border-b border-border/30">
        <CardTitle className="font-mono text-xs uppercase flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-primary animate-pulse" />
          Live Activity Feed
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {events.length === 0 && (
          <div className="text-[10px] text-muted-foreground font-mono text-center pt-6">
            Awaiting system events...
          </div>
        )}
        {events.map((evt) => (
          <div
            key={evt.id}
            className={`text-[10px] font-mono p-2 rounded border leading-relaxed ${
              evt.variant === "success"
                ? "bg-success/5 border-success/20 text-success"
                : evt.variant === "error"
                ? "bg-red-500/5 border-red-500/20 text-red-300"
                : evt.variant === "warning"
                ? "bg-warning/5 border-warning/20 text-warning"
                : evt.variant === "automation"
                ? "bg-primary/5 border-primary/20 text-primary"
                : "bg-muted/10 border-border/20 text-muted-foreground"
            }`}
          >
            {evt.productName && (
              <span className="font-bold mr-1">[{evt.productName}]</span>
            )}
            {evt.message}
            <div className="text-[9px] opacity-60 mt-0.5">
              {new Date(evt.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function Workflows() {
  const queryClient = useQueryClient();
  const { data: workflows, isLoading } = useGetProductWorkflows();
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);

  const pushEvent = useCallback((evt: LiveEvent) => {
    setLiveEvents((prev) => [evt, ...prev].slice(0, 80));
  }, []);

  useSSE(
    useCallback(
      (event: SSEEvent) => {
        if (event.type === "workflow_update") {
          const e = event.data as WorkflowUpdateEvent;
          queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
          pushEvent({
            id: `wu-${Date.now()}-${Math.random()}`,
            type: "workflow_update",
            message: e.description,
            productName: e.productName,
            timestamp: e.timestamp,
            variant:
              e.status === "completed"
                ? "success"
                : e.status === "on_hold" || e.status === "cancelled"
                ? "error"
                : e.status === "awaiting_approval"
                ? "warning"
                : "automation",
          });
        } else if (event.type === "notification") {
          const e = event.data as NotificationEvent;
          pushEvent({
            id: `n-${Date.now()}-${Math.random()}`,
            type: "notification",
            message: e.message,
            productName: e.productName,
            timestamp: e.timestamp,
            variant:
              e.type === "completion"
                ? "success"
                : e.type === "approval_decision"
                ? e.message.startsWith("APPROVED")
                  ? "success"
                  : "error"
                : e.type === "warning"
                ? "warning"
                : e.type === "approval_request"
                ? "warning"
                : e.type === "automation"
                ? "automation"
                : "info",
          });
        } else if (event.type === "approval_request") {
          const e = event.data;
          queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
          pushEvent({
            id: `ar-${Date.now()}-${Math.random()}`,
            type: "approval_request",
            message: e.description,
            productName: e.productName,
            timestamp: e.timestamp,
            variant: "warning",
          });
        } else if (event.type === "approval_decision") {
          const e = event.data;
          queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
          pushEvent({
            id: `ad-${Date.now()}-${Math.random()}`,
            type: "approval_decision",
            message: `${e.decision.toUpperCase()}: ${e.productName} at ${e.stage}${e.reason ? ` — "${e.reason}"` : ""}`,
            productName: e.productName,
            timestamp: e.timestamp,
            variant: e.decision === "approved" ? "success" : "error",
          });
        }
      },
      [pushEvent, queryClient]
    )
  );

  const safeWorkflows = Array.isArray(workflows) ? workflows : [];

  const total = safeWorkflows.length;
  const active = safeWorkflows.filter((w) => w.status === "in_progress").length;
  const pendingApproval = safeWorkflows.filter((w) => w.status === "awaiting_approval").length;
  const onHold = safeWorkflows.filter((w) => w.status === "on_hold" && !w.isCancelled).length;
  const completed = safeWorkflows.filter((w) => w.status === "completed").length;
  const cancelled = safeWorkflows.filter((w) => w.isCancelled).length;

  // Count how many need Sales vs Finance action
  const needsSalesAction = safeWorkflows.filter(
    (w) => w.status === "awaiting_approval" && w.stage === "forecast_ready"
  ).length;
  const needsFinanceAction = safeWorkflows.filter(
    (w) => w.status === "awaiting_approval" && w.stage === "finance_approval"
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Product Pipeline Monitor</h2>
          <p className="text-muted-foreground text-sm">
            Read-only view of all AI-automated per-product workflows — approvals handled by department admins
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          <span className="text-xs font-mono text-muted-foreground">LIVE</span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total", value: total, color: "text-foreground" },
          { label: "Running", value: active, color: "text-primary" },
          { label: "Awaiting Approval", value: pendingApproval, color: "text-warning" },
          { label: "On Hold", value: onHold, color: "text-warning" },
          { label: "Completed", value: completed, color: "text-success" },
          { label: "Cancelled", value: cancelled, color: "text-trend-down" },
        ].map((stat) => (
          <Card key={stat.label} className="bg-card/50 border-border/40">
            <CardContent className="p-3 text-center">
              <div className={`text-2xl font-bold ${stat.color}`}>{stat.value}</div>
              <div className="text-[9px] text-muted-foreground uppercase font-mono mt-0.5">
                {stat.label}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Approval routing banner */}
      {(needsSalesAction > 0 || needsFinanceAction > 0) && (
        <div className="grid sm:grid-cols-2 gap-3">
          {needsSalesAction > 0 && (
            <div className="flex items-center gap-2 text-xs font-mono text-warning bg-warning/5 border border-warning/20 rounded px-3 py-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              {needsSalesAction} workflow{needsSalesAction > 1 ? "s" : ""} awaiting{" "}
              <span className="font-bold underline underline-offset-2">Sales Admin</span> forecast decision
            </div>
          )}
          {needsFinanceAction > 0 && (
            <div className="flex items-center gap-2 text-xs font-mono text-warning bg-warning/5 border border-warning/20 rounded px-3 py-2">
              <CircleDollarSign className="h-3.5 w-3.5 shrink-0" />
              {needsFinanceAction} workflow{needsFinanceAction > 1 ? "s" : ""} awaiting{" "}
              <span className="font-bold underline underline-offset-2">Finance Admin</span> budget decision
            </div>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          {isLoading ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i} className="bg-card/50 border-border/40 h-48 animate-pulse" />
              ))}
            </div>
          ) : safeWorkflows.length === 0 ? (
            <Card className="bg-card/50 border-border/40">
              <CardContent className="p-12 text-center space-y-4">
                <GitBranch className="h-12 w-12 text-muted-foreground/30 mx-auto" />
                <div>
                  <p className="font-mono text-sm text-muted-foreground">No product pipelines active</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    Upload a CSV in Sales Intelligence and launch pipelines to begin
                  </p>
                </div>
                <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground font-mono">
                  <ChevronRight className="h-3 w-3" />
                  Sales Intelligence <ChevronRight className="h-3 w-3" /> CSV Upload <ChevronRight className="h-3 w-3" /> Launch Pipelines
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {safeWorkflows
                .slice()
                .sort((a, b) => {
                  const order = (w: ProductWorkflowSummary) =>
                    w.status === "awaiting_approval"
                      ? 0
                      : w.status === "on_hold"
                      ? 1
                      : w.status === "in_progress"
                      ? 2
                      : w.status === "completed"
                      ? 3
                      : 4;
                  return order(a) - order(b);
                })
                .map((wf) => (
                  <WorkflowCard key={wf.id} wf={wf} />
                ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-1 min-h-[500px] lg:h-auto flex flex-col">
          <LiveFeed events={liveEvents} />
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-[10px] text-muted-foreground border-t border-border/30 pt-4">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-3 w-3 text-warning" />
          Forecast approval → Sales Admin (Sales Intelligence page)
        </div>
        <div className="flex items-center gap-1.5">
          <CircleDollarSign className="h-3 w-3 text-warning" />
          Budget approval → Finance Admin (Finance page)
        </div>
        <div className="flex items-center gap-1.5">
          <Clock className="h-3 w-3 text-primary" />
          All other stages run automatically
        </div>
      </div>
    </div>
  );
}

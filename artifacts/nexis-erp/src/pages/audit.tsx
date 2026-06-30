import { useState, useMemo } from "react";
import { useGetWorkflowAuditTrail } from "@workspace/api-client-react";
import type { AuditEntry } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtRelative(iso: string | null | undefined) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function stageLabel(stage: string) {
  return stage.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function strategyLabel(strategy: string) {
  if (strategy === "maximize_growth") return "Maximize";
  if (strategy === "minimize_loss") return "Min loss";
  if (strategy === "stabilize") return "Stabilize";
  return strategy.replace(/_/g, " ");
}

const STATUS_STYLES: Record<string, { badge: string; row: string; icon: string }> = {
  approved: {
    badge: "bg-[#c6f6d5] text-[#22543d] border-[#9ae6b4]",
    row: "border-[#e2e8f0] bg-white hover:border-[#9ae6b4]",
    icon: "text-[#48bb78]",
  },
  rejected: {
    badge: "bg-[#fed7d7] text-[#c53030] border-[#feb2b2]",
    row: "border-[#e2e8f0] bg-white hover:border-[#feb2b2]",
    icon: "text-[#f56565]",
  },
  pending: {
    badge: "bg-[#feebc8] text-[#c05621] border-[#fbd38d]",
    row: "border-[#fbd38d] bg-[#fffaf0] hover:border-[#ed8936]",
    icon: "text-[#ed8936]",
  },
};

function StatusIcon({ status }: { status: string }) {
  const cls = STATUS_STYLES[status]?.icon ?? "text-[#718096]";
  if (status === "approved") return <CheckCircle2 className={`h-4 w-4 ${cls}`} />;
  if (status === "rejected") return <XCircle className={`h-4 w-4 ${cls}`} />;
  return <Clock className={`h-4 w-4 ${cls}`} />;
}

function StatusBadge({ status }: { status: string }) {
  const styles = STATUS_STYLES[status] ?? {
    badge: "bg-[#edf2f7] text-[#4a5568] border-[#e2e8f0]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${styles.badge}`}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function StrategyBadge({ strategy }: { strategy: string }) {
  const cls =
    strategy === "maximize_growth"
      ? "bg-[#c6f6d5] text-[#22543d] border-[#9ae6b4]"
      : strategy === "minimize_loss"
        ? "bg-[#fed7d7] text-[#c53030] border-[#feb2b2]"
        : "bg-[#edf2f7] text-[#4a5568] border-[#e2e8f0]";
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${cls}`}>
      {strategyLabel(strategy)}
    </span>
  );
}

function OnRejectBadge({ onReject }: { onReject: string | null | undefined }) {
  if (!onReject) return null;
  const isCancel = onReject === "cancel";
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${
        isCancel
          ? "bg-[#fed7d7] text-[#c53030] border-[#feb2b2]"
          : "bg-[#feebc8] text-[#c05621] border-[#fbd38d]"
      }`}
    >
      {isCancel ? "Cancelled" : "On hold"}
    </span>
  );
}

function AuditRow({ entry, index }: { entry: AuditEntry; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const rowStyle = STATUS_STYLES[entry.status]?.row ?? "border-[#e2e8f0] bg-white";

  const duration =
    entry.decidedAt && entry.requestedAt
      ? Math.round(
          (new Date(entry.decidedAt).getTime() - new Date(entry.requestedAt).getTime()) / 1000
        )
      : null;

  return (
    <div className={`border rounded-lg transition-colors ${rowStyle}`}>
      <div
        className="flex items-center gap-4 px-4 py-3 cursor-pointer select-none"
        onClick={() => setExpanded((e) => !e)}
      >
        <div className="flex items-center gap-2 w-8 shrink-0">
          <span className="text-xs text-[#a0aec0] w-4 text-right tabular-nums">{index + 1}</span>
          <StatusIcon status={entry.status} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-[#1a202c] truncate">{entry.productName}</span>
            <StrategyBadge strategy={entry.forecastStrategy} />
            {(entry.attemptNumber ?? 1) > 1 && (
              <span className="inline-flex items-center gap-1 text-[10px] text-[#718096] border border-[#e2e8f0] rounded px-1.5 py-0.5 bg-[#f7fafc]">
                <RotateCcw className="h-2.5 w-2.5" />
                Attempt {entry.attemptNumber}
              </span>
            )}
          </div>
          <p className="text-xs text-[#718096] mt-0.5">
            {stageLabel(entry.stage)}
            <span className="mx-1.5 text-[#e2e8f0]">·</span>
            <span className="capitalize">{entry.type.replace(/_/g, " ")}</span>
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <StatusBadge status={entry.status} />
          {entry.status === "rejected" && <OnRejectBadge onReject={entry.onReject} />}
        </div>

        <div className="hidden md:block w-24 text-right shrink-0">
          {entry.decidedBy ? (
            <span className="text-xs font-medium text-[#667eea]">{entry.decidedBy}</span>
          ) : (
            <span className="text-xs text-[#a0aec0]">—</span>
          )}
        </div>

        <div className="w-28 text-right shrink-0">
          <div className="text-xs font-medium text-[#2d3748]">
            {fmtDate(entry.decidedAt ?? entry.requestedAt)}
          </div>
          <div className="text-[11px] text-[#718096]">{fmtRelative(entry.decidedAt ?? entry.requestedAt)}</div>
        </div>

        <div className="shrink-0 text-[#a0aec0]">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </div>

      <div className="sm:hidden flex items-center gap-2 px-4 pb-3 -mt-1">
        <StatusBadge status={entry.status} />
        {entry.status === "rejected" && <OnRejectBadge onReject={entry.onReject} />}
        {entry.decidedBy && (
          <span className="text-xs font-medium text-[#667eea] ml-auto">{entry.decidedBy}</span>
        )}
      </div>

      {expanded && (
        <div className="border-t border-[#e2e8f0] px-4 py-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#f7fafc] rounded-b-lg">
          <DetailSection title="Timeline">
            <DetailRow label="Requested" value={`${fmtDate(entry.requestedAt)} ${fmtTime(entry.requestedAt)}`} />
            {entry.decidedAt && (
              <DetailRow label="Decided" value={`${fmtDate(entry.decidedAt)} ${fmtTime(entry.decidedAt)}`} />
            )}
            {duration !== null && (
              <DetailRow
                label="Time to decision"
                value={
                  duration < 60
                    ? `${duration}s`
                    : duration < 3600
                      ? `${Math.floor(duration / 60)}m ${duration % 60}s`
                      : `${Math.floor(duration / 3600)}h ${Math.floor((duration % 3600) / 60)}m`
                }
              />
            )}
          </DetailSection>

          <DetailSection title="Decision detail">
            <DetailRow label="Decided by" value={entry.decidedBy ?? "—"} highlight={!!entry.decidedBy} />
            <DetailRow label="Workflow ID" value={`WF-${entry.workflowId}`} />
            <DetailRow
              label="Workflow status"
              value={entry.workflowStatus?.replace(/_/g, " ") ?? "—"}
            />
          </DetailSection>

          {entry.reason && (
            <div className="md:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#718096] mb-1.5">
                Admin reason
              </p>
              <div
                className={`rounded-md px-3 py-2 text-sm border ${
                  entry.status === "approved"
                    ? "bg-[#c6f6d5]/40 border-[#9ae6b4] text-[#22543d]"
                    : "bg-[#fed7d7]/40 border-[#feb2b2] text-[#c53030]"
                }`}
              >
                {entry.reason}
              </div>
            </div>
          )}

          <div className="md:col-span-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#718096] mb-1.5">
              Notification chain
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["Sales", "Production", "Inventory", "Procurement", "Finance", "HR", "LLM"].map((dept) => (
                <span
                  key={dept}
                  className="text-[10px] px-2 py-0.5 rounded border border-[#e2e8f0] text-[#4a5568] bg-white"
                >
                  {dept}
                </span>
              ))}
              <span className="text-[10px] px-2 py-0.5 rounded border border-[#9ae6b4] text-[#22543d] bg-[#c6f6d5]">
                + SSE broadcast
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#718096]">{title}</p>
      <div className="space-y-1.5 rounded-md border border-[#e2e8f0] bg-white p-3">{children}</div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4 text-xs">
      <span className="text-[#718096] shrink-0">{label}</span>
      <span className={`text-right font-medium ${highlight ? "text-[#667eea]" : "text-[#2d3748]"}`}>
        {value}
      </span>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  valueColor = "#1a202c",
}: {
  label: string;
  value: number | string;
  sub?: string;
  valueColor?: string;
}) {
  return (
    <Card className="border-[#e2e8f0] shadow-sm">
      <CardContent className="p-4">
        <p className="text-xs font-medium text-[#718096] mb-1">{label}</p>
        <p className="text-2xl font-bold tabular-nums" style={{ color: valueColor }}>
          {value}
        </p>
        {sub && <p className="text-[11px] text-[#a0aec0] mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function AuditPage() {
  const { data: entries = [], isLoading } = useGetWorkflowAuditTrail({
    query: { refetchInterval: 15000, queryKey: ["workflow-audit-trail"] },
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");

  const uniqueStages = useMemo(
    () => Array.from(new Set(entries.map((e) => e.stage))),
    [entries]
  );
  const uniqueProducts = useMemo(
    () => Array.from(new Set(entries.map((e) => e.productName))),
    [entries]
  );

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      const q = search.toLowerCase();
      if (
        q &&
        !e.productName.toLowerCase().includes(q) &&
        !e.decidedBy?.toLowerCase().includes(q) &&
        !e.reason?.toLowerCase().includes(q) &&
        !e.stage.toLowerCase().includes(q)
      )
        return false;
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (stageFilter !== "all" && e.stage !== stageFilter) return false;
      if (productFilter !== "all" && e.productName !== productFilter) return false;
      return true;
    });
  }, [entries, search, statusFilter, stageFilter, productFilter]);

  const total = entries.length;
  const approved = entries.filter((e) => e.status === "approved").length;
  const rejected = entries.filter((e) => e.status === "rejected").length;
  const pending = entries.filter((e) => e.status === "pending").length;
  const cancelled = entries.filter((e) => e.onReject === "cancel").length;
  const onHold = entries.filter((e) => e.status === "rejected" && e.onReject === "hold").length;
  const approvalRate =
    approved + rejected > 0 ? Math.round((approved / (approved + rejected)) * 100) : 0;

  const decidedEntries = entries.filter(
    (e) => e.decidedAt && e.requestedAt && e.status !== "pending"
  );
  const avgDecisionMs =
    decidedEntries.length > 0
      ? decidedEntries.reduce(
          (sum, e) =>
            sum + new Date(e.decidedAt!).getTime() - new Date(e.requestedAt).getTime(),
          0
        ) / decidedEntries.length
      : 0;
  const avgDecisionDisplay =
    avgDecisionMs === 0
      ? "—"
      : avgDecisionMs < 60000
        ? `${Math.round(avgDecisionMs / 1000)}s`
        : avgDecisionMs < 3600000
          ? `${Math.round(avgDecisionMs / 60000)}m`
          : `${Math.round(avgDecisionMs / 3600000)}h`;

  const hasFilters =
    search || statusFilter !== "all" || stageFilter !== "all" || productFilter !== "all";

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1a202c]">Decision audit trail</h1>
          <p className="text-sm text-[#718096] mt-1">
            Chronological log of every approve, reject, and resume decision across product pipelines.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-[#718096] shrink-0">
          <ShieldCheck className="h-4 w-4 text-[#48bb78]" />
          <span>Immutable record</span>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[88px] rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <SummaryCard label="Total decisions" value={total} sub="All time" />
          <SummaryCard label="Approved" value={approved} sub={`${approvalRate}% rate`} valueColor="#48bb78" />
          <SummaryCard label="Rejected" value={rejected} sub={`${cancelled} cancelled`} valueColor="#f56565" />
          <SummaryCard label="On hold" value={onHold} sub="Resumable" valueColor="#ed8936" />
          <SummaryCard label="Pending" value={pending} sub="Awaiting decision" valueColor="#ed8936" />
          <SummaryCard label="Avg decision" value={avgDecisionDisplay} sub="Time to resolve" />
        </div>
      )}

      <Card className="border-[#e2e8f0] shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#a0aec0]" />
              <Input
                placeholder="Search product, operator, reason, stage..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 border-[#e2e8f0] bg-white text-[#2d3748] placeholder:text-[#a0aec0]"
              />
            </div>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36 h-9 border-[#e2e8f0] text-sm text-[#2d3748]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>

            <Select value={stageFilter} onValueChange={setStageFilter}>
              <SelectTrigger className="w-44 h-9 border-[#e2e8f0] text-sm text-[#2d3748]">
                <SelectValue placeholder="Stage" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stages</SelectItem>
                {uniqueStages.map((s) => (
                  <SelectItem key={s} value={s}>
                    {stageLabel(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={productFilter} onValueChange={setProductFilter}>
              <SelectTrigger className="w-44 h-9 border-[#e2e8f0] text-sm text-[#2d3748]">
                <SelectValue placeholder="Product" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All products</SelectItem>
                {uniqueProducts.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-sm text-[#718096] hover:text-[#2d3748]"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setStageFilter("all");
                  setProductFilter("all");
                }}
              >
                Clear filters
              </Button>
            )}

            <span className="text-xs text-[#718096] ml-auto tabular-nums">
              {filtered.length} / {total} entries
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#e2e8f0] shadow-sm overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 rounded-lg" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 px-4">
              <AlertTriangle className="h-8 w-8 mx-auto mb-3 text-[#a0aec0]" />
              <p className="text-sm font-medium text-[#4a5568]">
                {hasFilters ? "No entries match your filters" : "No audit entries yet"}
              </p>
              <p className="text-xs text-[#718096] mt-1">
                {hasFilters
                  ? "Try adjusting or clearing your filters."
                  : "Decisions appear here once products are approved or rejected."}
              </p>
            </div>
          ) : (
            <div>
              <div className="hidden md:flex items-center gap-4 px-4 py-2.5 bg-[#f7fafc] border-b border-[#e2e8f0] text-[11px] font-semibold uppercase tracking-wide text-[#718096]">
                <div className="w-8 shrink-0" />
                <div className="flex-1">Product / stage</div>
                <div className="w-28 shrink-0">Status</div>
                <div className="w-24 text-right shrink-0">Operator</div>
                <div className="w-28 text-right shrink-0">Timestamp</div>
                <div className="w-4 shrink-0" />
              </div>
              <div className="p-3 space-y-2">
                {filtered.map((entry, i) => (
                  <AuditRow key={entry.id} entry={entry} index={i} />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {!isLoading && filtered.length > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#718096] pt-2">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#48bb78]" />
            Approved — pipeline advanced
          </div>
          <div className="flex items-center gap-1.5">
            <XCircle className="h-3.5 w-3.5 text-[#f56565]" />
            Rejected — on hold or cancelled
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-[#ed8936]" />
            Pending — awaiting admin decision
          </div>
        </div>
      )}
    </div>
  );
}

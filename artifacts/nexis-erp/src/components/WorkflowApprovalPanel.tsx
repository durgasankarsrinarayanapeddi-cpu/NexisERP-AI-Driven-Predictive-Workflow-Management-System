import { useState } from "react";
import {
  useGetProductWorkflows,
  useApproveWorkflowStage,
  useRejectWorkflowStage,
  useResumeWorkflow,
  useGetMe,
  getGetProductWorkflowsQueryKey,
  getGetPendingWorkflowApprovalsQueryKey,
} from "@workspace/api-client-react";
import type { ProductWorkflowSummary } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@radix-ui/react-radio-group";
import {
  AlertTriangle,
  CheckCircle,
  XCircle,
  PlayCircle,
  TrendingUp,
  TrendingDown,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  filterStage: "forecast_ready" | "finance_approval";
  title: string;
  allowedRoles: string[];
}

function StrategyTag({ strategy }: { strategy: string }) {
  if (strategy === "maximize_growth")
    return (
      <span className="flex items-center gap-1 text-[9px] font-mono text-success">
        <TrendingUp className="h-2.5 w-2.5" /> MAXIMIZE
      </span>
    );
  if (strategy === "minimize_loss")
    return (
      <span className="flex items-center gap-1 text-[9px] font-mono text-trend-down">
        <TrendingDown className="h-2.5 w-2.5" /> MIN LOSS
      </span>
    );
  return (
    <span className="text-[9px] font-mono text-muted-foreground uppercase">
      {strategy.replace(/_/g, " ")}
    </span>
  );
}

export function WorkflowApprovalPanel({ filterStage, title, allowedRoles }: Props) {
  const { data: user } = useGetMe();
  const { data: workflows = [] } = useGetProductWorkflows();
  const approveStage = useApproveWorkflowStage();
  const rejectStage = useRejectWorkflowStage();
  const resumeWorkflow = useResumeWorkflow();
  const queryClient = useQueryClient();

  const [rejectTarget, setRejectTarget] = useState<ProductWorkflowSummary | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectAction, setRejectAction] = useState<"hold" | "cancel">("hold");
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [resumingId, setResumingId] = useState<number | null>(null);

  const userRole = user?.role ?? "";

  // Only show to the right department
  if (!allowedRoles.includes(userRole)) return null;

  // Filter workflows relevant to this department
  const relevant = workflows.filter(
    (w) =>
      w.stage === filterStage &&
      !w.isCancelled &&
      (w.status === "awaiting_approval" || w.status === "on_hold")
  );

  if (relevant.length === 0) return null;

  const pending = relevant.filter((w) => w.status === "awaiting_approval");
  const onHold = relevant.filter((w) => w.status === "on_hold");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetPendingWorkflowApprovalsQueryKey() });
  };

  const handleApprove = (id: number) => {
    setApprovingId(id);
    approveStage.mutate(
      { id, data: { decidedBy: user?.username ?? userRole } },
      {
        onSuccess: () => {
          toast.success("Approved — automation pipeline advancing");
          invalidate();
        },
        onError: () => toast.error("Failed to approve workflow"),
        onSettled: () => setApprovingId(null),
      }
    );
  };

  const handleRejectOpen = (wf: ProductWorkflowSummary) => {
    setRejectTarget(wf);
    setRejectReason("");
    setRejectAction("hold");
  };

  const handleRejectConfirm = () => {
    if (!rejectTarget) return;
    rejectStage.mutate(
      {
        id: rejectTarget.id,
        data: {
          reason: rejectReason || "No reason provided",
          onReject: rejectAction,
          decidedBy: user?.username ?? userRole,
        },
      },
      {
        onSuccess: () => {
          toast.error(
            rejectAction === "cancel"
              ? `${rejectTarget.productName} workflow cancelled`
              : `${rejectTarget.productName} placed on hold`,
            { description: rejectReason || undefined }
          );
          setRejectTarget(null);
          invalidate();
        },
        onError: () => toast.error("Failed to reject workflow"),
      }
    );
  };

  const handleResume = (id: number) => {
    setResumingId(id);
    resumeWorkflow.mutate(
      { id, data: { reason: `Resumed by ${user?.username ?? userRole}` } },
      {
        onSuccess: () => {
          toast.success("Workflow resumed — pending re-approval");
          invalidate();
        },
        onError: () => toast.error("Failed to resume workflow"),
        onSettled: () => setResumingId(null),
      }
    );
  };

  return (
    <>
      <Card className="border-warning/40 bg-warning/3">
        <CardHeader className="pb-3">
          <CardTitle className="font-mono text-xs uppercase flex items-center justify-between">
            <span className="flex items-center gap-2 text-warning">
              <AlertTriangle className="h-3.5 w-3.5" />
              {title}
            </span>
            <span className="text-[10px] text-muted-foreground font-normal">
              {pending.length} awaiting decision
              {onHold.length > 0 && ` · ${onHold.length} on hold`}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          {/* Pending approval rows */}
          {pending.map((wf) => (
            <div
              key={wf.id}
              className="flex items-center gap-3 p-3 rounded border border-warning/20 bg-warning/5"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm truncate">{wf.productName}</span>
                  <StrategyTag strategy={wf.forecastStrategy} />
                </div>
                <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                  {wf.forecastedUnits.toLocaleString()} units forecasted
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button
                  size="sm"
                  className="h-7 px-3 text-[10px] font-mono bg-success hover:bg-success"
                  onClick={() => handleApprove(wf.id)}
                  disabled={approvingId === wf.id}
                >
                  <CheckCircle className="h-3 w-3 mr-1" />
                  {approvingId === wf.id ? "APPROVING..." : "APPROVE"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-7 px-3 text-[10px] font-mono"
                  onClick={() => handleRejectOpen(wf)}
                  disabled={rejectStage.isPending && rejectTarget?.id === wf.id}
                >
                  <XCircle className="h-3 w-3 mr-1" />
                  REJECT
                </Button>
              </div>
            </div>
          ))}

          {/* On-hold rows */}
          {onHold.map((wf) => (
            <div
              key={wf.id}
              className="flex items-center gap-3 p-3 rounded border border-orange-500/20 bg-orange-500/5"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm truncate text-orange-300">{wf.productName}</span>
                  <StrategyTag strategy={wf.forecastStrategy} />
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-warning/30 text-warning bg-warning/10">
                    ON HOLD
                  </span>
                </div>
                <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                  {wf.forecastedUnits.toLocaleString()} units — awaiting re-approval after resume
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-3 text-[10px] font-mono border-warning/40 text-warning hover:bg-warning/10 shrink-0"
                onClick={() => handleResume(wf.id)}
                disabled={resumingId === wf.id}
              >
                <PlayCircle className="h-3 w-3 mr-1" />
                {resumingId === wf.id ? "RESUMING..." : "RESUME"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Reject Dialog */}
      <Dialog open={!!rejectTarget} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="bg-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm uppercase tracking-wide text-destructive flex items-center gap-2">
              <XCircle className="h-4 w-4" />
              Reject — {rejectTarget?.productName}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-xs uppercase text-muted-foreground font-mono">
                Reason (broadcast to all departments)
              </Label>
              <Textarea
                placeholder="Explain why this workflow is being rejected..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="font-mono text-xs bg-background/50 border-border/60 min-h-[80px] resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs uppercase text-muted-foreground font-mono">
                Action after rejection
              </Label>
              <RadioGroup
                value={rejectAction}
                onValueChange={(v) => setRejectAction(v as "hold" | "cancel")}
                className="space-y-2"
              >
                <div className="flex items-start gap-3 p-3 rounded border border-warning/30 bg-orange-500/5 cursor-pointer">
                  <RadioGroupItem value="hold" id="rp-hold" className="mt-0.5" />
                  <div>
                    <Label htmlFor="rp-hold" className="text-xs font-mono font-bold text-warning cursor-pointer">
                      PLACE ON HOLD
                    </Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Pauses and can be resumed from this panel
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-3 rounded border border-destructive/30 bg-destructive/5 cursor-pointer">
                  <RadioGroupItem value="cancel" id="rp-cancel" className="mt-0.5" />
                  <div>
                    <Label htmlFor="rp-cancel" className="text-xs font-mono font-bold text-destructive cursor-pointer">
                      CANCEL PERMANENTLY
                    </Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Terminated and cannot be resumed
                    </p>
                  </div>
                </div>
              </RadioGroup>
            </div>

            <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground bg-muted/20 rounded px-2 py-1.5">
              <Zap className="h-3 w-3 text-primary shrink-0" />
              Decision and reason broadcast to all departments via SSE
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRejectTarget(null)}
              className="font-mono text-xs"
            >
              CANCEL
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleRejectConfirm}
              disabled={rejectStage.isPending}
              className="font-mono text-xs"
            >
              {rejectStage.isPending
                ? "REJECTING..."
                : rejectAction === "cancel"
                ? "REJECT & CANCEL"
                : "REJECT & HOLD"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

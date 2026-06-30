import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import {
  useApproveWorkflowStage,
  useRejectWorkflowStage,
  useResumeWorkflow,
  getGetProductWorkflowsQueryKey,
  getGetPendingWorkflowApprovalsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface ApprovalModalProps {
  open: boolean;
  onClose: () => void;
  workflowId: number;
  productName: string;
  stage: string;
  type: string;
  description: string;
  isHeld?: boolean;
}

const STAGE_LABELS: Record<string, string> = {
  forecast_ready: "Forecast Approval",
  finance_approval: "Finance / Budget Approval",
  budget_approved: "Budget Approval",
};

export function ApprovalModal({
  open, onClose, workflowId, productName, stage, type, description, isHeld
}: ApprovalModalProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [onReject, setOnReject] = useState<"hold" | "cancel">("hold");
  const [mode, setMode] = useState<"idle" | "rejecting">("idle");

  const approve = useApproveWorkflowStage();
  const reject = useRejectWorkflowStage();
  const resume = useResumeWorkflow();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetPendingWorkflowApprovalsQueryKey() });
  }

  const handleApprove = () => {
    approve.mutate({ id: workflowId, data: { reason: reason || undefined, decidedBy: "admin" } }, {
      onSuccess: () => {
        toast.success(`Approved: ${productName}`);
        invalidate();
        onClose();
        setReason("");
        setMode("idle");
      },
    });
  };

  const handleReject = () => {
    if (!reason.trim()) {
      toast.error("Please provide a reason for rejection");
      return;
    }
    reject.mutate({ id: workflowId, data: { reason, onReject, decidedBy: "admin" } }, {
      onSuccess: () => {
        toast.warning(`Rejected: ${productName} — ${onReject === "cancel" ? "Cancelled" : "Placed on hold"}`);
        invalidate();
        onClose();
        setReason("");
        setMode("idle");
      },
    });
  };

  const handleResume = () => {
    resume.mutate({ id: workflowId, data: { reason: reason || "Resumed by admin" } }, {
      onSuccess: () => {
        toast.success(`Resumed: ${productName}`);
        invalidate();
        onClose();
        setReason("");
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setMode("idle"); setReason(""); } }}>
      <DialogContent className="bg-card border-border max-w-lg font-mono">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm uppercase tracking-wider">
            <AlertTriangle className="h-4 w-4 text-warning" />
            {isHeld ? "Resume Held Workflow" : (STAGE_LABELS[stage] ?? "Approval Required")}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isHeld ? "Review and resume this previously held workflow." : "Review the details below and make your decision. Your reason will be broadcast to all departments."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded border border-border/50 bg-muted/20 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground uppercase">Product</span>
              <span className="text-sm font-bold text-primary">{productName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground uppercase">Stage</span>
              <Badge variant="outline" className="text-[10px] font-mono uppercase">{stage.replace(/_/g, " ")}</Badge>
            </div>
            <div className="pt-1 border-t border-border/30">
              <p className="text-xs text-foreground/80">{description}</p>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs uppercase text-muted-foreground">
              {isHeld ? "Resume Note (optional)" : "Reason / Comments"}
            </Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={isHeld ? "Reason for resuming..." : mode === "rejecting" ? "Required: explain your decision..." : "Optional: add a note (will be shared with all departments)"}
              className="bg-muted/20 border-border/50 font-mono text-xs h-20 resize-none"
              data-testid="input-approval-reason"
            />
          </div>

          {mode === "rejecting" && !isHeld && (
            <div className="space-y-2">
              <Label className="text-xs uppercase text-muted-foreground">On Rejection</Label>
              <RadioGroup value={onReject} onValueChange={(v) => setOnReject(v as "hold" | "cancel")}>
                <div className="flex items-center gap-2 p-2 rounded border border-border/40 hover:bg-muted/20">
                  <RadioGroupItem value="hold" id="hold" />
                  <Label htmlFor="hold" className="cursor-pointer text-xs">
                    <span className="text-warning font-bold">HOLD</span> — Pause the workflow. Can be resumed later.
                  </Label>
                </div>
                <div className="flex items-center gap-2 p-2 rounded border border-border/40 hover:bg-muted/20">
                  <RadioGroupItem value="cancel" id="cancel" />
                  <Label htmlFor="cancel" className="cursor-pointer text-xs">
                    <span className="text-destructive font-bold">CANCEL</span> — Permanently cancel this workflow pipeline.
                  </Label>
                </div>
              </RadioGroup>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 flex-wrap">
          {isHeld ? (
            <>
              <Button variant="outline" size="sm" onClick={onClose} className="text-xs">Cancel</Button>
              <Button size="sm" onClick={handleResume} disabled={resume.isPending} data-testid="button-resume-workflow"
                className="text-xs bg-primary/90 hover:bg-primary">
                {resume.isPending ? "Resuming..." : "Resume Workflow"}
              </Button>
            </>
          ) : mode === "idle" ? (
            <>
              <Button variant="outline" size="sm" onClick={onClose} className="text-xs">Close</Button>
              <Button variant="outline" size="sm" onClick={() => setMode("rejecting")}
                className="text-xs text-destructive border-destructive/40 hover:bg-destructive/10" data-testid="button-open-reject">
                <XCircle className="h-3 w-3 mr-1" /> Reject
              </Button>
              <Button size="sm" onClick={handleApprove} disabled={approve.isPending}
                className="text-xs bg-success hover:bg-success" data-testid="button-approve-workflow">
                {approve.isPending ? "Approving..." : <><CheckCircle2 className="h-3 w-3 mr-1" /> Approve</>}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setMode("idle")} className="text-xs">Back</Button>
              <Button size="sm" onClick={handleReject} disabled={reject.isPending}
                className="text-xs bg-destructive/90 hover:bg-destructive" data-testid="button-confirm-reject">
                {reject.isPending ? "Rejecting..." : <><XCircle className="h-3 w-3 mr-1" /> {onReject === "cancel" ? "Cancel Workflow" : "Hold Workflow"}</>}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

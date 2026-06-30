import { useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetNotificationsQueryKey,
  getGetProductWorkflowsQueryKey,
  getGetPendingWorkflowApprovalsQueryKey,
  getGetEventsQueryKey,
} from "@workspace/api-client-react";
import { toast } from "sonner";

export type SSEEvent =
  | { type: "notification"; data: NotificationEvent }
  | { type: "workflow_update"; data: WorkflowUpdateEvent }
  | { type: "approval_request"; data: ApprovalRequestEvent }
  | { type: "approval_decision"; data: ApprovalDecisionEvent }
  | { type: "forecast_progress"; data: ForecastProgressEvent }
  | { type: "connected"; data: { message: string; timestamp: string } };

export interface ForecastProgressEvent {
  phase: "start" | "model_start" | "grid_search" | "model_complete" | "complete";
  model?: string;
  message: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

export interface NotificationEvent {
  fromModule: string;
  toModule: string;
  type: "info" | "warning" | "approval_request" | "approval_decision" | "automation" | "completion";
  message: string;
  workflowId?: number;
  productName?: string;
  reason?: string;
  timestamp: string;
}

export interface WorkflowUpdateEvent {
  workflowId: number;
  productName: string;
  stage: string;
  status: string;
  description: string;
  timestamp: string;
}

export interface ApprovalRequestEvent {
  workflowId: number;
  productName: string;
  stage: string;
  type: string;
  description: string;
  timestamp: string;
}

export interface ApprovalDecisionEvent {
  workflowId: number;
  productName: string;
  stage: string;
  decision: string;
  decidedBy: string;
  reason?: string;
  nextAction?: string;
  timestamp: string;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export function useSSE(onEvent?: (event: SSEEvent) => void) {
  const queryClient = useQueryClient();
  const esRef = useRef<EventSource | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const invalidateWorkflows = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetProductWorkflowsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetPendingWorkflowApprovalsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetEventsQueryKey() });
  }, [queryClient]);

  const invalidateNotifications = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetNotificationsQueryKey() });
  }, [queryClient]);

  useEffect(() => {
    const es = new EventSource(`${BASE}/api/sse`);
    esRef.current = es;

    es.addEventListener("connected", (e) => {
      const data = JSON.parse(e.data);
      onEventRef.current?.({ type: "connected", data });
    });

    es.addEventListener("notification", (e) => {
      const data: NotificationEvent = JSON.parse(e.data);
      onEventRef.current?.({ type: "notification", data });
      invalidateNotifications();

      if (data.type === "approval_request") {
        toast.warning(`Approval Required: ${data.message}`, {
          duration: 8000,
          description: `From: ${data.fromModule}`,
        });
      } else if (data.type === "completion") {
        toast.success(data.message, {
          duration: 5000,
          description: `From: ${data.fromModule}`,
        });
      } else if (data.type === "approval_decision") {
        const approved = data.message.startsWith("APPROVED");
        if (approved) {
          toast.success(data.message, { duration: 5000, description: `Decision shared with all departments` });
        } else {
          toast.error(data.message, { duration: 6000, description: `Decision shared with all departments` });
        }
      } else if (data.type === "warning") {
        toast.warning(data.message, { duration: 4000, description: `From: ${data.fromModule}` });
      } else if (data.type === "automation") {
        toast.info(data.message, { duration: 3000, description: `AI Automation` });
      }
    });

    es.addEventListener("workflow_update", (e) => {
      const data: WorkflowUpdateEvent = JSON.parse(e.data);
      onEventRef.current?.({ type: "workflow_update", data });
      invalidateWorkflows();
    });

    es.addEventListener("approval_request", (e) => {
      const data: ApprovalRequestEvent = JSON.parse(e.data);
      onEventRef.current?.({ type: "approval_request", data });
      invalidateWorkflows();
    });

    es.addEventListener("approval_decision", (e) => {
      const data: ApprovalDecisionEvent = JSON.parse(e.data);
      onEventRef.current?.({ type: "approval_decision", data });
      invalidateWorkflows();
    });

    es.addEventListener("forecast_progress", (e) => {
      const data: ForecastProgressEvent = JSON.parse(e.data);
      onEventRef.current?.({ type: "forecast_progress", data });
    });

    es.onerror = () => {
      // Auto-reconnects
    };

    return () => {
      es.close();
    };
  }, [invalidateWorkflows, invalidateNotifications]);
}

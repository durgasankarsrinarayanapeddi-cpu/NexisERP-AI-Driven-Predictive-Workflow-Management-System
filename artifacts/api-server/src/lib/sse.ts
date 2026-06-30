import { EventEmitter } from "events";
import type { Response } from "express";

class SSEBroadcaster extends EventEmitter {
  private clients: Set<Response> = new Set();

  addClient(res: Response) {
    this.clients.add(res);
    res.on("close", () => {
      this.clients.delete(res);
    });
  }

  broadcast(eventType: string, data: unknown) {
    const payload = JSON.stringify(data);
    const message = `event: ${eventType}\ndata: ${payload}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(message);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  send(res: Response, eventType: string, data: unknown) {
    const payload = JSON.stringify(data);
    res.write(`event: ${eventType}\ndata: ${payload}\n\n`);
  }

  get clientCount() {
    return this.clients.size;
  }
}

export const sseBroadcaster = new SSEBroadcaster();

export function broadcastNotification(opts: {
  fromModule: string;
  toModule: string;
  type: "info" | "warning" | "approval_request" | "approval_decision" | "automation" | "completion";
  message: string;
  workflowId?: number;
  productName?: string;
  reason?: string;
}) {
  sseBroadcaster.broadcast("notification", {
    ...opts,
    timestamp: new Date().toISOString(),
  });
}

export function broadcastWorkflowUpdate(workflowId: number, productName: string, stage: string, status: string, description: string) {
  sseBroadcaster.broadcast("workflow_update", {
    workflowId,
    productName,
    stage,
    status,
    description,
    timestamp: new Date().toISOString(),
  });
}

export function broadcastApprovalRequest(workflowId: number, productName: string, stage: string, type: string, description: string) {
  sseBroadcaster.broadcast("approval_request", {
    workflowId,
    productName,
    stage,
    type,
    description,
    timestamp: new Date().toISOString(),
  });
}

export function broadcastApprovalDecision(opts: {
  workflowId: number;
  productName: string;
  stage: string;
  decision: string;
  decidedBy: string;
  reason?: string;
  nextAction?: string;
}) {
  sseBroadcaster.broadcast("approval_decision", {
    ...opts,
    timestamp: new Date().toISOString(),
  });
}

export interface ForecastProgressEvent {
  phase: "start" | "model_start" | "grid_search" | "model_complete" | "complete";
  model?: string;
  message: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

export function broadcastForecastProgress(event: Omit<ForecastProgressEvent, "timestamp">) {
  sseBroadcaster.broadcast("forecast_progress", {
    ...event,
    timestamp: new Date().toISOString(),
  });
}

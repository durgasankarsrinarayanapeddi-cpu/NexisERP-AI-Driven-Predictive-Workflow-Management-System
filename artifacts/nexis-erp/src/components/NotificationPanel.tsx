import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bell, CheckCheck, Info, AlertTriangle, CheckCircle2, XCircle, Zap, X } from "lucide-react";
import { useGetNotifications, useMarkNotificationRead, getGetNotificationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import type { NotificationEvent } from "@/hooks/useSSE";

interface NotificationPanelProps {
  open: boolean;
  onClose: () => void;
  liveEvents: NotificationEvent[];
}

function NotifIcon({ type }: { type: string }) {
  if (type === "approval_request") return <AlertTriangle className="h-3.5 w-3.5 text-warning flex-shrink-0" />;
  if (type === "approval_decision") return <CheckCircle2 className="h-3.5 w-3.5 text-success flex-shrink-0" />;
  if (type === "completion") return <CheckCircle2 className="h-3.5 w-3.5 text-primary flex-shrink-0" />;
  if (type === "warning") return <AlertTriangle className="h-3.5 w-3.5 text-warning flex-shrink-0" />;
  if (type === "automation") return <Zap className="h-3.5 w-3.5 text-primary flex-shrink-0" />;
  return <Info className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />;
}

function typeColor(type: string) {
  if (type === "approval_request") return "border-l-amber-500 bg-warning/5";
  if (type === "approval_decision") return "border-l-emerald-500 bg-success/5";
  if (type === "completion") return "border-l-primary bg-primary/5";
  if (type === "warning") return "border-l-amber-400 bg-warning/5";
  if (type === "automation") return "border-l-primary/60 bg-primary/3";
  return "border-l-border bg-muted/10";
}

export function NotificationPanel({ open, onClose, liveEvents }: NotificationPanelProps) {
  const queryClient = useQueryClient();
  const { data: notifications } = useGetNotifications();
  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const markRead = useMarkNotificationRead();
  const [dismissedLive, setDismissedLive] = useState<Set<string>>(new Set());

  const handleMarkRead = (id: number) => {
    markRead.mutate({ id }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetNotificationsQueryKey() }),
    });
  };

  const handleMarkAllRead = () => {
    const unread = safeNotifications.filter(n => !n.isRead);
    unread.forEach(n => markRead.mutate({ id: n.id }, {}));
    setTimeout(() => queryClient.invalidateQueries({ queryKey: getGetNotificationsQueryKey() }), 500);
  };

  const activeLiveEvents = liveEvents.filter(e => !dismissedLive.has(e.timestamp));

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-[400px] bg-card border-l border-border/50 font-mono p-0">
        <SheetHeader className="p-4 border-b border-border/50">
          <SheetTitle className="text-sm uppercase tracking-wider flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              Notification Center
            </div>
            <Button variant="ghost" size="sm" onClick={handleMarkAllRead} className="text-[10px] text-muted-foreground h-6">
              <CheckCheck className="h-3 w-3 mr-1" /> Mark all read
            </Button>
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="h-[calc(100vh-80px)]">
          <div className="p-3 space-y-1">
            {activeLiveEvents.length > 0 && (
              <div className="mb-3">
                <div className="text-[10px] uppercase text-primary font-bold mb-2 tracking-widest">Live Events</div>
                {activeLiveEvents.map((ev) => (
                  <div key={ev.timestamp} className={`border-l-2 ${typeColor(ev.type)} p-3 rounded-r mb-1 relative`}>
                    <button
                      onClick={() => setDismissedLive(prev => new Set([...prev, ev.timestamp]))}
                      className="absolute top-1 right-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <div className="flex items-start gap-2 pr-4">
                      <NotifIcon type={ev.type} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] text-foreground leading-tight">{ev.message}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] text-muted-foreground">{ev.fromModule}</span>
                          {ev.productName && (
                            <Badge variant="outline" className="text-[9px] h-4 px-1">{ev.productName}</Badge>
                          )}
                        </div>
                        {ev.reason && (
                          <div className="text-[10px] text-warning/80 mt-1">"{ev.reason}"</div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="text-[10px] uppercase text-muted-foreground font-bold mb-2 tracking-widest">History</div>
            {safeNotifications.map((n) => (
              <div
                key={n.id}
                className={`border-l-2 ${typeColor(n.type)} p-3 rounded-r mb-1 transition-opacity ${n.isRead ? "opacity-50" : ""}`}
              >
                <div className="flex items-start gap-2">
                  <NotifIcon type={n.type} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-foreground leading-tight">{n.message}</div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground">{n.fromModule} → {n.toModule}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] text-muted-foreground">{format(new Date(n.createdAt), "HH:mm")}</span>
                        {!n.isRead && (
                          <button onClick={() => handleMarkRead(n.id)} className="text-[9px] text-primary hover:text-primary/80 ml-1">
                            <CheckCheck className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {safeNotifications.length === 0 && activeLiveEvents.length === 0 && (
              <div className="text-center text-muted-foreground text-xs py-8">No notifications yet</div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

import { useState, useCallback, useEffect } from "react";
import { useGetMe, useLogout, useGetNotifications, useGetWorkflowState } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import {
  LayoutDashboard,
  TrendingUp,
  Factory,
  PackageSearch,
  Truck,
  CircleDollarSign,
  Users,
  BrainCircuit,
  Bell,
  LogOut,
  GitBranch,
  ShieldAlert,
  ClipboardList,
  ChevronRight,
  Cpu,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { NotificationPanel } from "./NotificationPanel";
import { useSSE } from "@/hooks/useSSE";
import type { NotificationEvent, SSEEvent } from "@/hooks/useSSE";

const NAVIGATION = [
  { path: "/orchestrator", label: "Orchestrator", icon: LayoutDashboard, roles: ["admin", "executive"] },

  { path: "/sales", label: "Sales Intelligence", icon: TrendingUp, roles: ["admin", "sales", "executive"] },
  { path: "/workflows", label: "Product Pipelines", icon: GitBranch, roles: ["admin", "sales", "production", "inventory", "procurement", "finance", "executive"] },
  { path: "/audit", label: "Decision Audit", icon: ClipboardList, roles: ["admin", "executive"] },
  { path: "/production", label: "Production Planner", icon: Factory, roles: ["admin", "production", "executive"] },
  { path: "/inventory", label: "Inventory", icon: PackageSearch, roles: ["admin", "inventory", "executive"] },
  { path: "/supplier", label: "Supplier & Procurement", icon: Truck, roles: ["admin", "procurement", "executive"] },
  { path: "/finance", label: "Finance", icon: CircleDollarSign, roles: ["admin", "finance", "executive"] },
  { path: "/hr", label: "HR", icon: Users, roles: ["admin", "hr", "executive"] },
  { path: "/llm", label: "LLM Intelligence", icon: BrainCircuit, roles: ["admin", "executive"] },
];

const STAGE_MODULE_OWNER: Record<string, string> = {
  "Awaiting Forecast": "Sales Intelligence",
  "Forecast Generated": "Production Planning",
  "Production Planning Active": "Inventory Management",
  "Inventory Validation": "Inventory Management",
  "Shortage Detected": "Supplier & Procurement",
  "Procurement Pending": "Supplier & Procurement",
  "PO Pending Approval": "Finance",
  "Budget Approved": "Supplier & Procurement",
  "Awaiting Delivery": "Supplier & Procurement",
  "Ready for Production": "Production Planning",
  "Production In Progress": "Production Planning",
  "Production Completed": "Sales Intelligence",
  "Awaiting Actual Sales": "Sales Intelligence",
};

const STAGE_ACTION: Record<string, string> = {
  "Awaiting Forecast": "Submit demand forecast",
  "Forecast Generated": "Generate production plan",
  "Production Planning Active": "Run inventory sufficiency check",
  "Inventory Validation": "All clear — proceed",
  "Shortage Detected": "Auto-generate purchase orders",
  "Procurement Pending": "Submit POs for approval",
  "PO Pending Approval": "Approve procurement budget",
  "Budget Approved": "Awaiting supplier shipment",
  "Awaiting Delivery": "Confirm material deliveries",
  "Ready for Production": "Start production run",
  "Production In Progress": "Complete production & log yield",
  "Production Completed": "Submit actual sales data",
  "Awaiting Actual Sales": "Record sales to close cycle",
};

const PIPELINE_STAGES = [
  "Awaiting Forecast", "Forecast Generated", "Production Planning Active",
  "Inventory Validation", "Shortage Detected", "Procurement Pending",
  "PO Pending Approval", "Budget Approved", "Awaiting Delivery",
  "Ready for Production", "Production In Progress", "Production Completed", "Awaiting Actual Sales",
];

const STAGE_COLORS: Record<string, string> = {
  "Awaiting Forecast": "text-warning",
  "Forecast Generated": "text-primary",
  "Production Planning Active": "text-primary",
  "Inventory Validation": "text-warning",
  "Shortage Detected": "text-destructive",
  "Procurement Pending": "text-warning",
  "PO Pending Approval": "text-warning",
  "Budget Approved": "text-success",
  "Awaiting Delivery": "text-primary",
  "Ready for Production": "text-success",
  "Production In Progress": "text-warning",
  "Production Completed": "text-success",
  "Awaiting Actual Sales": "text-primary",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: user, isLoading: isUserLoading, isError, isFetching: isAuthFetching } = useGetMe();
  const logout = useLogout();
  const { data: workflowState } = useGetWorkflowState({
    query: {
      retry: false,
    },
  });
  const [location, setLocation] = useLocation();
  const { data: notifications } = useGetNotifications({
    query: {
      retry: false,
    },
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveEvents, setLiveEvents] = useState<NotificationEvent[]>([]);

  useSSE(useCallback((event: SSEEvent) => {
    if (event.type === "notification") {
      setLiveEvents(prev => [event.data, ...prev].slice(0, 50));
    }
  }, []));

  useEffect(() => {
    if (isError && !isAuthFetching) {
      setLocation("/login");
    }
  }, [isError, isAuthFetching, setLocation]);

  if (isError && !isAuthFetching) return null;

  const unreadNotifications = Array.isArray(notifications) ? notifications.filter(n => !n.isRead).length : 0;
  const pendingApprovals = Array.isArray(notifications) ? notifications.filter(n => !n.isRead && n.type === "approval").length : 0;

  const currentNav = NAVIGATION.find(n => n.path === location);
  const pageTitle = currentNav?.label || "NexisERP";

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => setLocation("/login"),
    });
  };

  if (isUserLoading || !user) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <span className="text-muted-foreground text-sm">Loading...</span>
      </div>
    );
  }

  const accessibleNav = NAVIGATION.filter(n => user?.role && n.roles.includes(user.role));

  const currentStage = workflowState?.stage ?? "Awaiting Forecast";
  const stageIdx = PIPELINE_STAGES.indexOf(currentStage);
  const cycleProgress = stageIdx >= 0 ? Math.round((stageIdx / (PIPELINE_STAGES.length - 1)) * 100) : 0;
  const stageOwner = STAGE_MODULE_OWNER[currentStage] ?? "";
  const stageAction = STAGE_ACTION[currentStage] ?? "";
  const stageColor = STAGE_COLORS[currentStage] ?? "text-muted-foreground";

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        <Sidebar variant="inset" collapsible="icon" className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
          <SidebarHeader className="border-b border-sidebar-border p-4">
            <div className="flex items-center gap-2 px-2">
              <ShieldAlert className="h-6 w-6 text-primary" />
              <span className="text-lg font-bold tracking-tight text-white">
                NEXIS<span className="text-primary">ERP</span>
              </span>
            </div>
          </SidebarHeader>
          <SidebarContent>
            <SidebarMenu className="mt-4">
              {accessibleNav.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    asChild
                    isActive={location === item.path}
                    className="text-sidebar-foreground/90 data-[active=true]:bg-sidebar-primary data-[active=true]:text-white hover:bg-sidebar-accent hover:text-white transition-colors"
                  >
                    <Link href={item.path} className="flex items-center gap-3">
                      <item.icon className="h-4 w-4" />
                      <span>{item.label}</span>
                      {item.path === "/workflows" && pendingApprovals > 0 && (
                        <span
                          className="ml-auto h-5 min-w-5 px-1 rounded-full text-[10px] flex items-center justify-center font-bold text-white"
                          style={{ backgroundColor: "#ed8936" }}
                        >
                          {pendingApprovals}
                        </span>
                      )}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarContent>
          <SidebarFooter className="border-t border-sidebar-border p-4">
            <div className="flex flex-col gap-2">
              <div className="text-xs uppercase tracking-wide text-sidebar-muted px-2">Operator</div>
              <div className="flex items-center gap-2 px-2 py-2 rounded-md bg-sidebar-accent">
                <div
                  className="h-8 w-8 rounded flex items-center justify-center font-bold text-white shrink-0"
                  style={{ backgroundColor: "#4a5568" }}
                >
                  {user?.name?.charAt(0) || "U"}
                </div>
                <div className="flex flex-col flex-1 overflow-hidden">
                  <span className="text-sm font-medium truncate text-white">{user?.name || "User"}</span>
                  <span className="text-xs uppercase text-sidebar-muted">{user?.role || "Operator"}</span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="justify-start text-sidebar-muted hover:text-white hover:bg-sidebar-accent"
                style={{ color: "#e53e3e" }}
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sign out
              </Button>
            </div>
          </SidebarFooter>
        </Sidebar>

        <div className="flex flex-col flex-1 min-w-0">
          <header className="h-14 flex items-center justify-between px-6 border-b border-border bg-card sticky top-0 z-10">
            <div className="flex items-center gap-4">
              <SidebarTrigger className="text-foreground" />
              <h1 className="text-base font-semibold tracking-tight text-foreground">{pageTitle}</h1>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="relative text-muted-foreground hover:text-foreground"
                onClick={() => setNotifOpen(true)}
              >
                <Bell className="h-5 w-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-destructive" />
                )}
              </Button>
            </div>
          </header>

          <div className="h-9 flex items-center gap-0 px-6 border-b border-border bg-[#edf2f7]/50 text-[11px] shrink-0 overflow-hidden">
            <div className="flex items-center gap-1.5 text-primary font-semibold shrink-0">
              <Cpu className="h-3 w-3" />
              <span>{(workflowState as { productName?: string } | undefined)?.productName ?? "NexPhone X1"}</span>
            </div>

            <ChevronRight className="h-3 w-3 mx-2 text-muted-foreground shrink-0" />

            <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
              <span>Target:</span>
              <span className="text-foreground font-semibold">
                {workflowState?.forecastTarget != null
                  ? workflowState.forecastTarget.toLocaleString() + " units"
                  : "awaiting forecast"}
              </span>
            </div>

            <ChevronRight className="h-3 w-3 mx-2 text-muted-foreground shrink-0" />

            <div className="flex items-center gap-2 shrink-0">
              <div className="w-20 h-1.5 bg-[#e2e8f0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-500"
                  style={{ width: `${cycleProgress}%` }}
                />
              </div>
              <span className="text-muted-foreground">{cycleProgress}%</span>
            </div>

            <ChevronRight className="h-3 w-3 mx-2 text-muted-foreground shrink-0" />

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`h-1.5 w-1.5 rounded-full ${
                  currentStage === "Shortage Detected"
                    ? "bg-destructive"
                    : currentStage.includes("Progress")
                      ? "bg-warning"
                      : "bg-primary"
                }`}
              />
              <span className={`font-semibold uppercase ${stageColor}`}>{currentStage}</span>
            </div>

            <ChevronRight className="h-3 w-3 mx-2 text-muted-foreground shrink-0" />

            <div className="flex items-center gap-1.5 min-w-0 text-muted-foreground">
              <span className="text-primary shrink-0 font-semibold">{stageOwner}</span>
              <span className="shrink-0">must:</span>
              <span className="truncate">{stageAction}</span>
            </div>
          </div>

          <main className="flex-1 p-6 overflow-auto bg-background">
            {children}
          </main>
        </div>
      </div>

      <NotificationPanel
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        liveEvents={liveEvents}
      />
    </SidebarProvider>
  );
}

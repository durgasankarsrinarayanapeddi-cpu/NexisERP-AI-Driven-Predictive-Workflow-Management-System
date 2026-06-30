import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect } from "react";
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";

import Orchestrator from "@/pages/orchestrator";
import Sales from "@/pages/sales";
import Workflows from "@/pages/workflows";
import Audit from "@/pages/audit";
import Production from "@/pages/production";
import Inventory from "@/pages/inventory";
import Supplier from "@/pages/supplier";
import Finance from "@/pages/finance";
import HR from "@/pages/hr";
import LLM from "@/pages/llm";


import { AppShell } from "@/components/AppShell";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error: unknown) => {
        const status = (error as { status?: number })?.status;
        if (status === 401 || status === 403) return false;
        return failureCount < 2;
      },
    },
  },
});

function Home() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation("/orchestrator");
  }, [setLocation]);
  return null;
}

// A wrapper to enforce authentication and layout for protected routes
function ProtectedRoute({ component: Component, path }: { component: React.ElementType, path: string }) {
  return (
    <Route path={path}>
      <AppShell>
        <Component />
      </AppShell>
    </Route>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      
      <ProtectedRoute path="/" component={Home} />
      <ProtectedRoute path="/orchestrator" component={Orchestrator} />
      <ProtectedRoute path="/sales" component={Sales} />
      <ProtectedRoute path="/workflows" component={Workflows} />
      <ProtectedRoute path="/audit" component={Audit} />
      <ProtectedRoute path="/production" component={Production} />
      <ProtectedRoute path="/inventory" component={Inventory} />
      <ProtectedRoute path="/supplier" component={Supplier} />
      <ProtectedRoute path="/finance" component={Finance} />
      <ProtectedRoute path="/hr" component={HR} />
      <ProtectedRoute path="/llm" component={LLM} />

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
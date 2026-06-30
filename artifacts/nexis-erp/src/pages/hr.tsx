import { 
  useGetEmployees, 
  useGetWorkforceAllocation, 
  useGetHRSummary,
  useAllocateWorkforce,
  getGetWorkforceAllocationQueryKey,
  getGetHRSummaryQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, UserCheck, UserMinus, Activity } from "lucide-react";
import { toast } from "sonner";

export default function HR() {
  const queryClient = useQueryClient();
  const { data: employees, isLoading: isEmployeesLoading } = useGetEmployees();
  const { data: allocation } = useGetWorkforceAllocation();
  const { data: summary } = useGetHRSummary();

  const allocateMut = useAllocateWorkforce();

  const handleAllocate = () => {
    allocateMut.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetWorkforceAllocationQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetHRSummaryQueryKey() });
        toast.success("Workforce successfully allocated to active production");
      }
    });
  };

  if (isEmployeesLoading) {
    return <div className="space-y-6"><Skeleton className="h-32 w-full" /><Skeleton className="h-[400px] w-full" /></div>;
  }

  const getAvailabilityColor = (avail: string) => {
    switch(avail) {
      case 'available': return 'bg-success/10 text-success border-success/20';
      case 'assigned': return 'bg-primary/10 text-primary border-primary/20';
      case 'unavailable': return 'bg-destructive/10 text-destructive border-destructive/20';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Workforce Coordination System</h2>
          <p className="text-muted-foreground text-sm">Personnel allocation and HR metrics</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Total Staff</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalEmployees || "0"}</div>
          </CardContent>
        </Card>
        
        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Available</CardTitle>
            <UserCheck className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">{summary?.availableEmployees || "0"}</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Assigned</CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{summary?.assignedEmployees || "0"}</div>
          </CardContent>
        </Card>
        
        <Card className="bg-card/50">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Utilization</CardTitle>
            <UserMinus className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-warning">{summary?.utilizationPercent?.toFixed(1) || "0"}%</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="bg-card/50 border-border/50 lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase">Employee Directory</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[400px] rounded-md border border-border/50">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-muted-foreground sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 text-left font-mono font-medium">Name</th>
                    <th className="px-4 py-3 text-left font-mono font-medium">Role</th>
                    <th className="px-4 py-3 text-left font-mono font-medium">Department</th>
                    <th className="px-4 py-3 text-center font-mono font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {employees?.map((emp) => (
                    <tr key={emp.id} className="bg-card/30">
                      <td className="px-4 py-3 font-medium">{emp.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{emp.role}</td>
                      <td className="px-4 py-3 font-mono text-xs">{emp.department}</td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant="outline" className={`font-mono text-[10px] uppercase ${getAvailabilityColor(emp.availability)}`}>
                          {emp.availability}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {(!employees || employees.length === 0) && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground font-mono text-xs">NO EMPLOYEES FOUND</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ScrollArea>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="bg-card/50 border-border/50">
            <CardHeader>
              <CardTitle className="font-mono text-sm uppercase">Workforce Allocation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Production Need:</span>
                  <span className="font-mono font-bold text-primary">{summary?.staffingRequests || 0} Staff</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Available Pool:</span>
                  <span className="font-mono">{summary?.availableEmployees || 0} Staff</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">System Status:</span>
                  <span className="font-mono text-xs uppercase">{summary?.productionWorkforceStatus || "IDLE"}</span>
                </div>
              </div>

              <div className="p-4 bg-muted/30 rounded border border-border/50 space-y-2 text-sm">
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Automatic allocation matches available specialized personnel to active production lines based on requirements from the Manufacturing Planner module.
                </p>
              </div>

              <Button 
                onClick={handleAllocate} 
                className="w-full font-mono text-xs" 
                disabled={allocateMut.isPending || !summary?.staffingRequests || summary.staffingRequests === 0}
              >
                {allocateMut.isPending ? "ALLOCATING..." : "RUN AUTO-ALLOCATION"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
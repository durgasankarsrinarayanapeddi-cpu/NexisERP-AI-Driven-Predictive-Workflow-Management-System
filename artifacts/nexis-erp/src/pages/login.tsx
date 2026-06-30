import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLogin, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { ShieldAlert } from "lucide-react";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  { username: "admin", password: "admin123", role: "Admin", color: "#667eea" },
  { username: "sales", password: "sales123", role: "Sales Analyst", color: "#48bb78" },
  { username: "production", password: "prod123", role: "Production Planner", color: "#ed8936" },
  { username: "inventory", password: "inv123", role: "Inventory Manager", color: "#9f7aea" },
  { username: "procurement", password: "proc123", role: "Procurement Officer", color: "#38b2ac" },
  { username: "finance", password: "fin123", role: "Finance Manager", color: "#f56565" },
  { username: "hr", password: "hr123", role: "HR", color: "#718096" },
  { username: "executive", password: "exec123", role: "Executive", color: "#805ad5" },
] as const;

export default function Login() {
  const [, setLocation] = useLocation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const loginMutation = useLogin();
  const queryClient = useQueryClient();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const fillDemo = (username: string, password: string) => {
    form.setValue("username", username);
    form.setValue("password", password);
    setErrorMsg(null);
  };

  const onSubmit = (data: LoginFormValues) => {
    setErrorMsg(null);
    loginMutation.mutate(
      { data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          setLocation("/");
        },
        onError: (error) => {
          setErrorMsg(error instanceof Error ? error.message : "Invalid credentials. Please verify authorization.");
        },
      }
    );
  };

  return (
    <div className="min-h-screen w-full login-gradient flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-4">
            <div
              className="h-14 w-14 rounded-xl flex items-center justify-center bg-white shadow-lg"
              style={{ color: "#667eea" }}
            >
              <ShieldAlert className="h-8 w-8" />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">NexisERP</h1>
          <p className="text-sm text-white/80">AI-Driven Enterprise Planning Platform</p>
        </div>

        <div className="bg-white rounded-xl shadow-xl p-8 border border-[#e2e8f0]">
          <h2 className="text-xl font-semibold mb-6" style={{ color: "#1a202c" }}>
            Sign in to your account
          </h2>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-medium text-label">Username</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter username"
                        {...field}
                        className="border-[#e2e8f0] focus-visible:ring-[#667eea]"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-medium text-label">Password</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder="Enter password"
                        {...field}
                        className="border-[#e2e8f0] focus-visible:ring-[#667eea]"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {errorMsg && (
                <div className="alert-error text-sm p-3 rounded-md border text-center">
                  {errorMsg}
                </div>
              )}

              <Button
                type="submit"
                className="w-full font-semibold text-white border-0 hover:opacity-90 disabled:opacity-60"
                style={{
                  background: loginMutation.isPending
                    ? "#a0aec0"
                    : "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                }}
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          </Form>
        </div>

        <div
          className="rounded-xl p-5 border border-[#e2e8f0] shadow-sm"
          style={{ backgroundColor: "#f7fafc" }}
        >
          <p
            className="text-sm font-semibold mb-3 pb-2 border-b border-[#e2e8f0]"
            style={{ color: "#1a202c" }}
          >
            Demo accounts
          </p>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.username}
                type="button"
                onClick={() => fillDemo(account.username, account.password)}
                className="w-full text-left px-3 py-2 rounded-md bg-white border border-[#e2e8f0] hover:bg-[#edf2f7] transition-colors"
                style={{ borderLeftWidth: "3px", borderLeftColor: account.color }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium" style={{ color: "#1a202c" }}>
                    {account.role}
                  </span>
                  <span className="text-xs" style={{ color: "#718096" }}>
                    {account.username} / {account.password}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
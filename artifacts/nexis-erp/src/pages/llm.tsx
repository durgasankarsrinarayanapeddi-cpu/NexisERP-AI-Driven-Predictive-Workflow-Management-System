import { 
  useGetExplanation, 
  useGetLLMSummary
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { BrainCircuit, MessageSquare, Sparkles, Send } from "lucide-react";
import { useState } from "react";

export default function LLM() {
  const { data: summary, isLoading: isSummaryLoading } = useGetLLMSummary();
  const getExplanation = useGetExplanation();

  const [question, setQuestion] = useState("");
  const [response, setResponse] = useState<any>(null);

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question) return;

    getExplanation.mutate({ data: { question } }, {
      onSuccess: (data) => {
        setResponse(data);
        setQuestion("");
      }
    });
  };

  if (isSummaryLoading) {
    return <div className="space-y-6"><Skeleton className="h-32 w-full" /><Skeleton className="h-[400px] w-full" /></div>;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">AI Reasoning & Decision Layer</h2>
          <p className="text-muted-foreground text-sm">Natural language interpretation of enterprise state</p>
        </div>
        <BrainCircuit className="h-8 w-8 text-primary opacity-50" />
      </div>

      <Card className="bg-primary/5 border-primary/20 shadow-[0_0_15px_rgba(20,184,166,0.1)] relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <Sparkles className="h-24 w-24" />
        </div>
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase text-primary flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Executive Synthesis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-lg leading-relaxed text-foreground font-serif">
            {summary?.summary || "No active synthesis available."}
          </p>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase">Recommendation</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground leading-relaxed">
              {summary?.recommendation || "---"}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/50 border-border/50">
          <CardHeader>
            <CardTitle className="font-mono text-sm uppercase">Next Best Action</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-accent/50 rounded-md border border-border text-primary font-bold">
              {summary?.nextAction || "---"}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card/50 border-border/50">
        <CardHeader>
          <CardTitle className="font-mono text-sm uppercase">Direct Query</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <form onSubmit={handleAsk} className="flex gap-2">
            <Input 
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about the current ERP state..." 
              className="bg-background/50 font-mono"
            />
            <Button type="submit" disabled={getExplanation.isPending || !question}>
              {getExplanation.isPending ? "THINKING..." : <><Send className="mr-2 h-4 w-4" /> QUERY</>}
            </Button>
          </form>

          {response && (
            <div className="mt-6 space-y-4 p-6 rounded-md bg-accent/20 border border-border/50 relative">
              <div className="absolute top-0 left-0 w-1 h-full bg-primary rounded-l-md"></div>
              
              <div>
                <h4 className="font-mono text-xs uppercase text-primary mb-2">Analysis</h4>
                <p className="text-sm leading-relaxed">{response.summary}</p>
              </div>
              
              {response.detailedExplanation && (
                <div>
                  <h4 className="font-mono text-xs uppercase text-muted-foreground mb-2">Details</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">{response.detailedExplanation}</p>
                </div>
              )}
              
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border/30">
                <div>
                  <h4 className="font-mono text-xs uppercase text-primary mb-1">Recommended Approach</h4>
                  <p className="text-xs text-muted-foreground">{response.recommendation}</p>
                </div>
                <div>
                  <h4 className="font-mono text-xs uppercase text-primary mb-1">Suggested Action</h4>
                  <p className="text-xs text-muted-foreground">{response.nextAction}</p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
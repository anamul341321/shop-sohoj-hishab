import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Wallet, ArrowUp, ArrowDown } from "lucide-react";
import { toast } from "sonner";
import { useOpenSession } from "@/hooks/useSession";

export const Route = createFileRoute("/_app/cash")({
  component: CashPage,
});

function CashPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const { data } = useQuery({
    queryKey: ["cash", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [moves, mb, qe] = await Promise.all([
        supabase.from("cash_movements").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("mobile_banking_transactions").select("type,amount"),
        supabase.from("quick_entries").select("*").eq("payment_method", "cash").order("created_at", { ascending: false }).limit(100),
      ]);
      const cashIn = (mb.data ?? []).filter(r => r.type === 'cash_in').reduce((s, r) => s + Number(r.amount), 0);
      const cashOut = (mb.data ?? []).filter(r => r.type === 'cash_out').reduce((s, r) => s + Number(r.amount), 0);
      const manual = (moves.data ?? []).reduce((s, r) => s + Number(r.amount), 0);
      const quickMapped = (qe.data ?? []).map((q: any) => {
        const sign = q.kind === "expense" || q.kind === "out" ? -1 : 1;
        return {
          id: `q_${q.id}`,
          amount: sign * Number(q.amount),
          note: q.name + (q.note ? ` — ${q.note}` : ""),
          created_at: q.created_at,
          _quick: true,
        };
      });
      const quickTotal = quickMapped.reduce((s, r) => s + Number(r.amount), 0);
      const merged = [...(moves.data ?? []), ...quickMapped].sort((a: any, b: any) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      return { movements: merged, total: manual + cashIn - cashOut + quickTotal, fromMb: cashIn - cashOut };
    },
  });

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = Number(amount) * (direction === "in" ? 1 : -1);
    const { error } = await supabase.from("cash_movements").insert({
      user_id: user.id, session_id: session?.id ?? null, amount: amt, source: "manual", note: note || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Save hoyeche");
    setOpen(false); setAmount(""); setNote("");
    qc.invalidateQueries({ queryKey: ["cash"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Cash</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> Adjust</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Cash Adjust</DialogTitle></DialogHeader>
            <form onSubmit={onSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={direction === "in" ? "default" : "outline"} onClick={() => setDirection("in")} className={direction === "in" ? "bg-success hover:bg-success/90" : ""}>
                  <ArrowDown className="h-4 w-4 mr-1" /> Eshechi
                </Button>
                <Button type="button" variant={direction === "out" ? "default" : "outline"} onClick={() => setDirection("out")} className={direction === "out" ? "bg-destructive hover:bg-destructive/90" : ""}>
                  <ArrowUp className="h-4 w-4 mr-1" /> Bayer
                </Button>
              </div>
              <div>
                <Label>Amount (৳) *</Label>
                <Input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div>
                <Label>Mantobbo</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bank theke tula, malik k deoa..." />
              </div>
              <Button type="submit" className="w-full bg-gradient-primary">Save</Button>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
        <div className="flex items-center gap-2 text-sm opacity-90"><Wallet className="h-4 w-4" /> Hate cash</div>
        <p className="mt-1 text-3xl font-bold">৳ {(data?.total ?? 0).toLocaleString('en-IN')}</p>
        <p className="mt-2 text-xs opacity-80">Banking theke: ৳ {(data?.fromMb ?? 0).toLocaleString('en-IN')}</p>
      </Card>

      <h2 className="text-sm font-semibold text-muted-foreground">Manual lenden</h2>

      {data?.movements.length === 0 && (
        <Card className="p-6 text-center text-sm text-muted-foreground">Kono manual cash entry nei</Card>
      )}

      <div className="space-y-2">
        {data?.movements.map((m) => {
          const positive = Number(m.amount) >= 0;
          return (
            <Card key={m.id} className="p-3 flex items-center gap-3 shadow-soft">
              <div className={`h-10 w-10 rounded-full ${positive ? 'bg-success' : 'bg-destructive'} flex items-center justify-center text-white`}>
                {positive ? <ArrowDown className="h-5 w-5" /> : <ArrowUp className="h-5 w-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm">{m.note || (positive ? "Cash eshechi" : "Cash bayer")}</p>
                <p className="text-[10px] text-muted-foreground">{new Date(m.created_at).toLocaleString('bn-BD')}</p>
              </div>
              <p className={`font-bold ${positive ? 'text-success' : 'text-destructive'}`}>
                {positive ? '+' : ''}৳ {Math.abs(Number(m.amount)).toFixed(0)}
              </p>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

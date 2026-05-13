import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, ArrowDownLeft, ArrowUpRight, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useOpenSession } from "@/hooks/useSession";

export const Route = createFileRoute("/_app/banking")({
  component: BankingPage,
});

const PROVIDERS = [
  { v: "bkash", label: "bKash", color: "bg-pink-500" },
  { v: "nagad", label: "Nagad", color: "bg-orange-500" },
  { v: "rocket", label: "Rocket", color: "bg-purple-500" },
  { v: "upay", label: "Upay", color: "bg-blue-500" },
  { v: "other", label: "Onnano", color: "bg-gray-500" },
];

function BankingPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState("bkash");
  const [type, setType] = useState("cash_in");
  const [amount, setAmount] = useState("");
  const [commission, setCommission] = useState("");
  const [number, setNumber] = useState("");
  const [note, setNote] = useState("");

  const { data = [] } = useQuery({
    queryKey: ["mb", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const mbProviders = PROVIDERS.map((p) => p.v);
      const [mb, qe] = await Promise.all([
        supabase.from("mobile_banking_transactions").select("*").order("txn_date", { ascending: false }).limit(100),
        supabase.from("quick_entries").select("*").in("payment_method", mbProviders).order("created_at", { ascending: false }).limit(100),
      ]);
      if (mb.error) throw mb.error;
      if (qe.error) throw qe.error;
      const mapped = (qe.data ?? []).map((q: any) => ({
        id: `q_${q.id}`,
        provider: q.payment_method,
        type: q.kind === "expense" || q.kind === "out" ? "cash_out" : "cash_in",
        amount: q.amount,
        commission: 0,
        customer_number: null,
        note: q.name + (q.note ? ` — ${q.note}` : ""),
        txn_date: q.created_at,
        _quick: true,
      }));
      return [...(mb.data ?? []), ...mapped].sort((a: any, b: any) =>
        new Date(b.txn_date).getTime() - new Date(a.txn_date).getTime()
      );
    },
  });

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const { error } = await supabase.from("mobile_banking_transactions").insert({
      user_id: user.id,
      session_id: session?.id ?? null,
      provider, type,
      amount: Number(amount),
      commission: Number(commission || 0),
      customer_number: number || null,
      note: note || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Save hoyeche");
    setOpen(false); setAmount(""); setCommission(""); setNumber(""); setNote("");
    qc.invalidateQueries({ queryKey: ["mb"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mobile Banking</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> Notun</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Notun lenden</DialogTitle></DialogHeader>
            <form onSubmit={onSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Provider</Label>
                  <Select value={provider} onValueChange={setProvider}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PROVIDERS.map((p) => <SelectItem key={p.v} value={p.v}>{p.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Dhoron</Label>
                  <Select value={type} onValueChange={setType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash_in">Cash In</SelectItem>
                      <SelectItem value="cash_out">Cash Out</SelectItem>
                      <SelectItem value="send_money">Send Money</SelectItem>
                      <SelectItem value="payment">Payment</SelectItem>
                      <SelectItem value="other">Onnano</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Customer Number</Label>
                <Input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="017XXXXXXXX" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount (৳) *</Label>
                  <Input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div>
                  <Label>Commission (৳)</Label>
                  <Input type="number" step="0.01" value={commission} onChange={(e) => setCommission(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>Mantobbo</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <Button type="submit" className="w-full bg-gradient-primary">Save</Button>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      {data.length === 0 && (
        <Card className="p-8 text-center">
          <Smartphone className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">Kono lenden nei. Notun add korun.</p>
        </Card>
      )}

      <div className="space-y-2">
        {data.map((t) => {
          const p = PROVIDERS.find((x) => x.v === t.provider);
          const isIn = t.type === "cash_in";
          return (
            <Card key={t.id} className="p-3 flex items-center gap-3 shadow-soft">
              <div className={`h-10 w-10 rounded-full ${p?.color || 'bg-gray-500'} flex items-center justify-center text-white`}>
                {isIn ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">{p?.label} • {t.type.replace('_', ' ')}</p>
                <p className="text-xs text-muted-foreground truncate">{t.customer_number || t.note || '—'}</p>
                <p className="text-[10px] text-muted-foreground">{new Date(t.txn_date).toLocaleString('bn-BD')}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">৳ {Number(t.amount).toFixed(0)}</p>
                {Number(t.commission) > 0 && <p className="text-xs text-success">+{Number(t.commission).toFixed(0)}</p>}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

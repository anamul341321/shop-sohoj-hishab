import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROVIDERS, providerLabel, providerColor } from "@/lib/providers";
import { TELCOS } from "@/lib/telco";
import { Loader2, Plus, Trash2, History as HistoryIcon } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/quick")({
  component: QuickPage,
});

const KINDS = [
  { v: "sell", label: "বিক্রি", color: "text-success" },
  { v: "expense", label: "খরচ", color: "text-destructive" },
  { v: "in", label: "টাকা এসেছে", color: "text-success" },
  { v: "out", label: "টাকা গেছে", color: "text-destructive" },
] as const;

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function QuickPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<string>("sell");
  const [payment, setPayment] = useState("cash");
  const [telco, setTelco] = useState("none");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const { data: entries = [] } = useQuery({
    queryKey: ["quick-today", user?.id, today],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quick_entries")
        .select("*")
        .eq("entry_date", today)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const totalSell = entries.filter((e) => e.kind === "sell" || e.kind === "in").reduce((s, e) => s + Number(e.amount), 0);
  const totalOut = entries.filter((e) => e.kind === "expense" || e.kind === "out").reduce((s, e) => s + Number(e.amount), 0);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !amount) {
      toast.error("নাম এবং টাকা লিখুন");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from("quick_entries").insert({
        user_id: user.id,
        session_id: session?.id ?? null,
        name: name.trim(),
        amount: Number(amount),
        kind,
        payment_method: payment,
        telco: telco === "none" ? null : telco,
        note: note.trim() || null,
      });
      if (error) throw error;
      toast.success("সংরক্ষিত হয়েছে");
      setName("");
      setAmount("");
      setNote("");
      setTelco("none");
      qc.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    const { error } = await supabase.from("quick_entries").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("মুছে ফেলেছি");
      qc.invalidateQueries();
    }
  };

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header>
        <h1 className="text-2xl font-bold">দ্রুত হিসাব</h1>
        <p className="text-sm text-muted-foreground">যা বিক্রি/লেনদেন করেছেন — নাম + টাকা লিখে সেভ করুন</p>
      </header>

      <Card className="p-4 shadow-soft">
        <form onSubmit={onSave} className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {KINDS.map((k) => (
              <button
                key={k.v}
                type="button"
                onClick={() => setKind(k.v)}
                className={`text-xs font-semibold py-2 rounded-lg border transition ${
                  kind === k.v ? "bg-gradient-primary text-primary-foreground border-transparent shadow-soft" : "bg-card border-border text-muted-foreground"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div>
            <Label className="text-xs">কী বিক্রি / লেনদেন?</Label>
            <Input
              autoFocus
              required
              placeholder="যেমন: মিনিট কার্ড, রিচার্জ, কোক ৫০০ml"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">টাকা</Label>
              <Input
                required
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="০"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 text-base font-bold"
              />
            </div>
            <div>
              <Label className="text-xs">মাধ্যম</Label>
              <Select value={payment} onValueChange={setPayment}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => <SelectItem key={p.v} value={p.v}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs">কোম্পানি (মিনিট কার্ড / রিচার্জ হলে)</Label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              <button type="button" onClick={() => setTelco("none")}
                className={`text-[11px] px-2.5 py-1.5 rounded-full border ${telco === "none" ? "bg-muted border-border" : "border-border text-muted-foreground"}`}>
                নাই
              </button>
              {TELCOS.map((t) => (
                <button key={t.v} type="button" onClick={() => setTelco(t.v)}
                  className={`text-[11px] px-2.5 py-1.5 rounded-full text-white ${t.color} ${telco === t.v ? "ring-2 ring-offset-1 ring-primary" : "opacity-60"}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <Input
            placeholder="মন্তব্য (ঐচ্ছিক)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <Button type="submit" disabled={busy} className="w-full h-12 bg-gradient-primary text-base">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Plus className="h-5 w-5 mr-1" /> সেভ করুন</>}
          </Button>
          {!session && <p className="text-[11px] text-warning text-center">দোকান চালু নেই — তবুও সেভ হবে</p>}
        </form>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">আজ এসেছে</p>
          <p className="text-xl font-bold text-success">৳ {fmt(totalSell)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">আজ গেছে</p>
          <p className="text-xl font-bold text-destructive">৳ {fmt(totalOut)}</p>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">আজকের লেনদেন ({entries.length})</p>
        <Link to="/history" className="text-xs text-primary flex items-center gap-1">
          <HistoryIcon className="h-3.5 w-3.5" /> পুরনো
        </Link>
      </div>

      {entries.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">এখনো কিছু লেখা হয়নি</Card>
      ) : (
        <div className="space-y-2">
          {entries.map((e) => {
            const k = KINDS.find((x) => x.v === e.kind);
            const sign = e.kind === "expense" || e.kind === "out" ? "-" : "+";
            return (
              <Card key={e.id} className="p-3 flex items-center gap-2 shadow-soft">
                <div className={`h-9 w-9 rounded-full ${providerColor(e.payment_method)} shrink-0`} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">
                    {e.name}
                    {e.telco && <span className="ml-1 text-[10px] font-normal text-muted-foreground">• {e.telco.toUpperCase()}</span>}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {k?.label} • {providerLabel(e.payment_method)} • {new Date(e.created_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  {e.note && <p className="text-[10px] text-muted-foreground truncate">{e.note}</p>}
                </div>
                <p className={`font-bold ${sign === "+" ? "text-success" : "text-destructive"}`}>
                  {sign}৳{fmt(Number(e.amount))}
                </p>
                <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => onDelete(e.id)}>
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

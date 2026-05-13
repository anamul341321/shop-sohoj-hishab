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
import { TELCOS, telcoLabel } from "@/lib/telco";
import { Loader2, Plus, Trash2, ShoppingBag, Zap, Phone, Package } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/purchases")({
  component: PurchasesPage,
});

const CATEGORIES = [
  { v: "electric", label: "ইলেকট্রিক পণ্য", icon: Zap, color: "text-amber-500" },
  { v: "minute_card", label: "মিনিট কার্ড", icon: Phone, color: "text-blue-500" },
  { v: "other", label: "অন্যান্য", icon: Package, color: "text-muted-foreground" },
] as const;

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function PurchasesPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("electric");
  const [supplier, setSupplier] = useState("");
  const [qty, setQty] = useState("1");
  const [unitCost, setUnitCost] = useState("");
  const [payment, setPayment] = useState("cash");
  const [telco, setTelco] = useState("none");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);

  const total = (Number(qty) || 0) * (Number(unitCost) || 0);

  const { data: items = [] } = useQuery({
    queryKey: ["purchases", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchases")
        .select("*")
        .order("purchase_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  const filtered = filter === "all" ? items : items.filter((i) => i.category === filter);
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayTotal = items.filter((i) => i.purchase_date === todayStr).reduce((s, i) => s + Number(i.total_cost), 0);
  const monthTotal = items.filter((i) => i.purchase_date?.slice(0, 7) === todayStr.slice(0, 7)).reduce((s, i) => s + Number(i.total_cost), 0);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !unitCost) {
      toast.error("নাম এবং দাম লিখুন");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from("purchases").insert({
        user_id: user.id,
        session_id: session?.id ?? null,
        name: name.trim(),
        category,
        telco: telco === "none" ? null : telco,
        supplier: supplier.trim() || null,
        qty: Number(qty),
        unit_cost: Number(unitCost),
        total_cost: total,
        payment_method: payment,
        note: note.trim() || null,
      });
      if (error) throw error;
      toast.success(`৳${fmt(total)} কেনা সংরক্ষিত`);
      setName(""); setUnitCost(""); setQty("1"); setSupplier(""); setNote(""); setTelco("none");
      qc.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("মুছে ফেলবেন?")) return;
    const { error } = await supabase.from("purchases").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("মুছে ফেলেছি"); qc.invalidateQueries(); }
  };

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <ShoppingBag className="h-6 w-6 text-primary" /> কেনার খাতা
        </h1>
        <p className="text-sm text-muted-foreground">যা কিনেছেন — ইলেকট্রিক পণ্য, মিনিট কার্ড, ইত্যাদি</p>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">আজ কিনেছেন</p>
          <p className="text-xl font-bold text-primary">৳ {fmt(todayTotal)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">এই মাসে</p>
          <p className="text-xl font-bold">৳ {fmt(monthTotal)}</p>
        </Card>
      </div>

      <Card className="p-4 shadow-soft">
        <form onSubmit={onSave} className="space-y-3">
          <div>
            <Label className="text-xs">কোন ধরনের কেনা?</Label>
            <div className="grid grid-cols-3 gap-1.5 mt-1">
              {CATEGORIES.map((c) => {
                const Icon = c.icon;
                return (
                  <button
                    key={c.v}
                    type="button"
                    onClick={() => setCategory(c.v)}
                    className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[11px] font-semibold transition ${
                      category === c.v ? "bg-gradient-primary text-primary-foreground border-transparent" : "bg-card border-border text-muted-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="text-xs">কী কিনেছেন?</Label>
            <Input
              required
              placeholder={category === "minute_card" ? "যেমন: ৩০ মিনিট কার্ড" : "যেমন: LED বাল্ব ৯W"}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 text-base"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label className="text-xs">পরিমাণ</Label>
              <Input type="number" inputMode="decimal" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} className="h-11" />
            </div>
            <div>
              <Label className="text-xs">একক দাম</Label>
              <Input required type="number" inputMode="decimal" step="0.01" placeholder="০" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="h-11 font-bold" />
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
            <Label className="text-xs">কার কাছ থেকে (সরবরাহকারী / রিটেইলার)</Label>
            <Input placeholder="ঐচ্ছিক" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="h-10" />
          </div>

          {category === "minute_card" && (
            <div>
              <Label className="text-xs">কোম্পানি</Label>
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
          )}

          <Input placeholder="মন্তব্য (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />

          <div className="bg-gradient-primary text-primary-foreground rounded-lg p-3 flex items-center justify-between">
            <span className="text-xs opacity-90">মোট খরচ</span>
            <span className="text-2xl font-bold">৳ {fmt(total)}</span>
          </div>

          <Button type="submit" disabled={busy} className="w-full h-12 bg-gradient-primary text-base">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Plus className="h-5 w-5 mr-1" /> সংরক্ষণ করুন</>}
          </Button>
        </form>
      </Card>

      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
        <button onClick={() => setFilter("all")}
          className={`text-xs px-3 py-1.5 rounded-full whitespace-nowrap ${filter === "all" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
          সব ({items.length})
        </button>
        {CATEGORIES.map((c) => {
          const count = items.filter((i) => i.category === c.v).length;
          return (
            <button key={c.v} onClick={() => setFilter(c.v)}
              className={`text-xs px-3 py-1.5 rounded-full whitespace-nowrap ${filter === c.v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              {c.label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">কিছু লেখা হয়নি</Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((i) => {
            const cat = CATEGORIES.find((c) => c.v === i.category);
            const Icon = cat?.icon ?? Package;
            return (
              <Card key={i.id} className="p-3 flex items-center gap-2 shadow-soft">
                <div className={`h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0`}>
                  <Icon className={`h-5 w-5 ${cat?.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">
                    {i.name}
                    {i.telco && <span className="ml-1 text-[10px] font-normal text-muted-foreground">• {telcoLabel(i.telco)}</span>}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {fmt(Number(i.qty))} × ৳{fmt(Number(i.unit_cost))}
                    {i.supplier && ` • ${i.supplier}`}
                    <span className="ml-1">• {providerLabel(i.payment_method)}</span>
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {new Date(i.purchase_date).toLocaleDateString("bn-BD", { day: "numeric", month: "short" })}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-destructive">-৳{fmt(Number(i.total_cost))}</p>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onDelete(i.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Link to="/dashboard" className="block text-center text-xs text-muted-foreground pt-2">← হিসাবে ফিরে যান</Link>
    </div>
  );
}

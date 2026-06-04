import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { TELCOS } from "@/lib/telco";
import { Loader2, PackagePlus, Wallet, Phone, CreditCard, Zap } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/stock-buy")({
  component: StockBuyPage,
});

type BuyMode = "minute" | "mb" | "balance" | "other";

const MODES: { v: BuyMode; label: string; icon: any; desc: string }[] = [
  { v: "minute", label: "মিনিট কার্ড", icon: Phone, desc: "GP/Robi/BL ইত্যাদি" },
  { v: "mb", label: "MB কার্ড", icon: CreditCard, desc: "ইন্টারনেট কার্ড" },
  { v: "balance", label: "ব্যালেন্স লোড", icon: Wallet, desc: "রিটেইলার ব্যালেন্স" },
  { v: "other", label: "অন্যান্য", icon: Zap, desc: "ইলেকট্রিক / অন্য" },
];

const DENOMS = [10, 19, 20, 22, 30, 39, 49, 50, 100, 200, 300, 500];

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function StockBuyPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();

  const [mode, setMode] = useState<BuyMode>("minute");
  const [telco, setTelco] = useState("gp");
  const [denom, setDenom] = useState<number | "">(20);
  const [customDenom, setCustomDenom] = useState("");
  const [qty, setQty] = useState("10");
  const [buyRate, setBuyRate] = useState("");
  const [sellRate, setSellRate] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: accounts = [] } = useQuery({
    queryKey: ["account-balances", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("account_balances")
        .select("*")
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const effectiveDenom = denom === "" ? Number(customDenom) || 0 : denom;
  const totalCost = (Number(qty) || 0) * (Number(buyRate) || 0);
  const expectedProfit =
    mode === "balance" || mode === "other"
      ? 0
      : ((Number(sellRate) || effectiveDenom) - (Number(buyRate) || 0)) * (Number(qty) || 0);

  const productName = useMemo(() => {
    if (mode === "balance" || mode === "other") return name.trim();
    const tLabel = TELCOS.find((t) => t.v === telco)?.label ?? "";
    const kind = mode === "minute" ? "মিনিট কার্ড" : "MB কার্ড";
    return `${tLabel} ${effectiveDenom}৳ ${kind}`;
  }, [mode, telco, effectiveDenom, name]);

  // Suggested retailer/source accounts depending on mode
  const suggestedSource = (m: BuyMode) => {
    if (m === "balance") return accounts.find((a) => a.account_key === "cash")?.id ?? "";
    const k =
      m === "minute" || m === "mb"
        ? telco === "gp"
          ? "gp"
          : telco === "robi" || telco === "airtel"
          ? "robi"
          : telco === "banglalink"
          ? "banglalink"
          : "cash"
        : "cash";
    return accounts.find((a) => a.account_key === k)?.id ?? accounts.find((a) => a.account_key === "cash")?.id ?? "";
  };

  // initialize defaults once accounts load
  useMemo(() => {
    if (accounts.length && !sourceId) setSourceId(suggestedSource(mode));
    if (accounts.length && !targetId) {
      const tgt = accounts.find((a) => a.account_key === telco)?.id ?? "";
      setTargetId(tgt);
    }
  }, [accounts.length]);

  const adjustAccount = async (id: string, delta: number) => {
    const acc = accounts.find((a) => a.id === id);
    if (!acc) return;
    const next = Number(acc.amount) + delta;
    const { error } = await supabase.from("account_balances").update({ amount: next }).eq("id", id);
    if (error) throw error;
  };

  const insertCashMovement = async (account_key: string, amount: number, category: string, note: string, counter?: string) => {
    await supabase.from("cash_movements").insert({
      user_id: user!.id,
      session_id: session?.id ?? null,
      account_key,
      amount,
      category,
      note,
      counter_account: counter ?? null,
      source: "stock_buy",
    });
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      if (mode === "balance") {
        const amt = Number(amount) || 0;
        if (amt <= 0) throw new Error("পরিমাণ লিখুন");
        if (!sourceId || !targetId) throw new Error("হিসাব নির্বাচন করুন");
        if (sourceId === targetId) throw new Error("একই হিসাব নির্বাচন করা যাবে না");
        const src = accounts.find((a) => a.id === sourceId)!;
        const tgt = accounts.find((a) => a.id === targetId)!;
        await adjustAccount(sourceId, -amt);
        await adjustAccount(targetId, amt);
        await insertCashMovement(src.account_key, -amt, "transfer", `ব্যালেন্স লোড → ${tgt.label}`, tgt.account_key);
        await insertCashMovement(tgt.account_key, amt, "transfer", `${src.label} → ব্যালেন্স লোড`, src.account_key);
        toast.success(`৳${fmt(amt)} ${tgt.label}-এ লোড হয়েছে`);
      } else {
        const q = Number(qty) || 0;
        const cost = Number(buyRate) || 0;
        const sell = Number(sellRate) || effectiveDenom;
        const total = q * cost;
        if (q <= 0 || cost <= 0) throw new Error("পরিমাণ ও দাম লিখুন");
        if (!productName) throw new Error("পণ্যের নাম দরকার");
        if (!sourceId) throw new Error("কোন হিসাব থেকে কিনেছেন বলুন");

        // upsert product by name (per user)
        const { data: existing } = await supabase
          .from("products")
          .select("*")
          .eq("name", productName)
          .maybeSingle();
        if (existing) {
          await supabase
            .from("products")
            .update({
              stock: Number(existing.stock) + q,
              buy_rate: cost,
              sell_rate: sell,
              category: mode === "minute" || mode === "mb" ? "recharge" : "general",
            })
            .eq("id", existing.id);
        } else {
          await supabase.from("products").insert({
            user_id: user.id,
            name: productName,
            stock: q,
            buy_rate: cost,
            sell_rate: sell,
            category: mode === "minute" || mode === "mb" ? "recharge" : "general",
          });
        }

        // deduct source account
        await adjustAccount(sourceId, -total);
        const src = accounts.find((a) => a.id === sourceId)!;
        await insertCashMovement(src.account_key, -total, "buy", `${productName} × ${q}`);

        // record purchase
        await supabase.from("purchases").insert({
          user_id: user.id,
          session_id: session?.id ?? null,
          name: productName,
          category: mode === "minute" ? "minute_card" : mode === "mb" ? "minute_card" : "other",
          telco: mode === "minute" || mode === "mb" ? telco : null,
          supplier: src.label,
          qty: q,
          unit_cost: cost,
          total_cost: total,
          payment_method: src.account_key,
          note: note.trim() || null,
        });

        toast.success(`স্টকে ${q} টি যোগ — মোট ৳${fmt(total)}`);
      }

      // reset
      setQty("10");
      setBuyRate("");
      setSellRate("");
      setAmount("");
      setNote("");
      qc.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 pt-6 pb-24 space-y-4">
      <header>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <PackagePlus className="h-6 w-6 text-primary" /> স্টক কেনা
        </h1>
        <p className="text-sm text-muted-foreground">রিটেইলার থেকে কার্ড / ব্যালেন্স কিনুন — স্টক ও হিসাব অটো আপডেট</p>
      </header>

      {/* Mode tabs */}
      <div className="grid grid-cols-4 gap-2">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.v;
          return (
            <button
              key={m.v}
              onClick={() => setMode(m.v)}
              className={cn(
                "flex flex-col items-center gap-1 py-3 rounded-xl border text-[11px] font-semibold transition",
                active
                  ? "bg-gradient-primary text-primary-foreground border-transparent shadow-glow"
                  : "bg-card border-border text-muted-foreground"
              )}
            >
              <Icon className="h-5 w-5" />
              {m.label}
            </button>
          );
        })}
      </div>

      <Card className="p-4 shadow-soft">
        <form onSubmit={onSave} className="space-y-3">
          {(mode === "minute" || mode === "mb") && (
            <>
              <div>
                <Label className="text-xs">কোম্পানি</Label>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {TELCOS.map((t) => (
                    <button
                      key={t.v}
                      type="button"
                      onClick={() => setTelco(t.v)}
                      className={cn(
                        "text-xs px-3 py-1.5 rounded-full text-white transition",
                        t.color,
                        telco === t.v ? "ring-2 ring-offset-1 ring-primary" : "opacity-60"
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label className="text-xs">দাম (টাকা)</Label>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {DENOMS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDenom(d);
                        setCustomDenom("");
                      }}
                      className={cn(
                        "text-sm font-bold px-3 py-1.5 rounded-lg border transition min-w-[52px]",
                        denom === d
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card border-border"
                      )}
                    >
                      ৳{d}
                    </button>
                  ))}
                  <Input
                    placeholder="অন্য"
                    type="number"
                    inputMode="decimal"
                    value={customDenom}
                    onChange={(e) => {
                      setCustomDenom(e.target.value);
                      setDenom("");
                    }}
                    className="h-9 w-20 text-sm"
                  />
                </div>
                {effectiveDenom > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-1">
                    পণ্য: <span className="font-semibold">{productName}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs">কয়টি</Label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="h-11 font-bold"
                  />
                </div>
                <div>
                  <Label className="text-xs">কেনা দাম/টি</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder={effectiveDenom ? String(effectiveDenom - 1) : "০"}
                    value={buyRate}
                    onChange={(e) => setBuyRate(e.target.value)}
                    className="h-11 font-bold"
                  />
                </div>
                <div>
                  <Label className="text-xs">বিক্রি দাম/টি</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder={effectiveDenom ? String(effectiveDenom) : "০"}
                    value={sellRate}
                    onChange={(e) => setSellRate(e.target.value)}
                    className="h-11"
                  />
                </div>
              </div>
            </>
          )}

          {mode === "other" && (
            <>
              <div>
                <Label className="text-xs">পণ্যের নাম</Label>
                <Input
                  required
                  placeholder="যেমন: LED বাল্ব ৯W"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs">কয়টি</Label>
                  <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="h-11 font-bold" />
                </div>
                <div>
                  <Label className="text-xs">কেনা দাম/টি</Label>
                  <Input type="number" step="0.01" value={buyRate} onChange={(e) => setBuyRate(e.target.value)} className="h-11 font-bold" />
                </div>
                <div>
                  <Label className="text-xs">বিক্রি দাম/টি</Label>
                  <Input type="number" step="0.01" value={sellRate} onChange={(e) => setSellRate(e.target.value)} className="h-11" />
                </div>
              </div>
            </>
          )}

          {mode === "balance" && (
            <>
              <div>
                <Label className="text-xs">পরিমাণ (টাকা)</Label>
                <Input
                  required
                  type="number"
                  inputMode="decimal"
                  placeholder="০"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-12 text-lg font-bold"
                />
              </div>
              <div>
                <Label className="text-xs">কোথায় লোড করছেন?</Label>
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  {accounts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setTargetId(a.id)}
                      className={cn(
                        "text-xs px-3 py-2 rounded-lg border text-left truncate",
                        targetId === a.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border"
                      )}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div>
            <Label className="text-xs">কোন হিসাব থেকে টাকা দিচ্ছেন?</Label>
            <div className="grid grid-cols-2 gap-1.5 mt-1">
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSourceId(a.id)}
                  className={cn(
                    "text-xs px-3 py-2 rounded-lg border text-left flex justify-between items-center gap-1",
                    sourceId === a.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border"
                  )}
                >
                  <span className="truncate">{a.label}</span>
                  <span className="text-[10px] opacity-80 shrink-0">৳{fmt(Number(a.amount))}</span>
                </button>
              ))}
            </div>
          </div>

          <Input placeholder="মন্তব্য (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />

          {/* Summary */}
          <div className="bg-gradient-primary text-primary-foreground rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between text-xs opacity-90">
              <span>মোট খরচ</span>
              <span>{mode === "balance" ? `৳${fmt(Number(amount) || 0)}` : `৳${fmt(totalCost)}`}</span>
            </div>
            {mode !== "balance" && mode !== "other" && expectedProfit !== 0 && (
              <div className="flex items-center justify-between text-xs opacity-90">
                <span>সম্ভাব্য লাভ (সব বিক্রি হলে)</span>
                <span className="font-semibold">৳{fmt(expectedProfit)}</span>
              </div>
            )}
          </div>

          <Button type="submit" disabled={busy} className="w-full h-12 bg-gradient-primary text-base">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "সংরক্ষণ করুন"}
          </Button>
        </form>
      </Card>

      <Card className="p-3 text-xs text-muted-foreground space-y-1">
        <p>💡 মিনিট/MB কার্ড কিনলে স্টকে অটো যোগ হবে — পরে দ্রুত পেজ থেকে বিক্রি করতে পারবেন।</p>
        <p>💡 ব্যালেন্স লোড করলে রিটেইলার হিসাব বাড়বে, টাকার হিসাব কমবে।</p>
      </Card>

      <div className="flex gap-2 pt-1">
        <Link to="/products" className="flex-1">
          <Button variant="outline" className="w-full">স্টক দেখুন</Button>
        </Link>
        <Link to="/purchases" className="flex-1">
          <Button variant="outline" className="w-full">কেনার ইতিহাস</Button>
        </Link>
      </div>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Loader2, Package, Wallet, ShoppingCart, PackagePlus, ArrowDownLeft, ArrowUpRight, ArrowRightLeft, Plus, Minus } from "lucide-react";
import { toast } from "sonner";
import { categoryEmoji } from "@/lib/categories";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/quick")({
  component: QuickPage,
});

type Mode = "sell" | "buy" | "cashin" | "cashout" | "transfer" | "income" | "expense";

const MODES: { v: Mode; label: string; icon: any; color: string; hint: string }[] = [
  { v: "sell", label: "বিক্রি", icon: ShoppingCart, color: "text-success", hint: "পণ্য খুঁজে বিক্রি করুন" },
  { v: "buy", label: "কেনা", icon: PackagePlus, color: "text-primary", hint: "পণ্য কিনে স্টকে যোগ" },
  { v: "cashin", label: "ক্যাশ-ইন", icon: ArrowDownLeft, color: "text-success", hint: "bKash/Nagad থেকে হাতে" },
  { v: "cashout", label: "ক্যাশ-আউট", icon: ArrowUpRight, color: "text-destructive", hint: "হাত থেকে bKash/Nagad" },
  { v: "transfer", label: "ট্রান্সফার", icon: ArrowRightLeft, color: "text-primary", hint: "এক হিসাব → অন্য হিসাব" },
  { v: "income", label: "আয়", icon: Plus, color: "text-success", hint: "অন্য কোনো আয়" },
  { v: "expense", label: "খরচ", icon: Minus, color: "text-destructive", hint: "যে কোনো খরচ" },
];

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function QuickPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();

  const [mode, setMode] = useState<Mode>("sell");
  const [q, setQ] = useState("");

  // Sheet state
  const [openProduct, setOpenProduct] = useState<any | null>(null);
  const [openAccount, setOpenAccount] = useState<any | null>(null);
  const [qty, setQty] = useState("1");
  const [rate, setRate] = useState("");
  const [amount, setAmount] = useState("");
  const [commission, setCommission] = useState("");
  const [counterId, setCounterId] = useState<string>("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: products = [] } = useQuery({
    queryKey: ["products", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["account-balances", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("account_balances").select("*").order("sort_order").order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const cashAccount = useMemo(() => accounts.find((a: any) => a.account_key === "cash") ?? accounts[0], [accounts]);

  const filteredProducts = useMemo(() => {
    if (!q.trim()) return products.slice(0, 8);
    const s = q.toLowerCase();
    return products.filter((p: any) => p.name.toLowerCase().includes(s)).slice(0, 12);
  }, [q, products]);

  const filteredAccounts = useMemo(() => {
    if (!q.trim()) return accounts;
    const s = q.toLowerCase();
    return accounts.filter((a: any) => a.label.toLowerCase().includes(s) || a.account_key.toLowerCase().includes(s));
  }, [q, accounts]);

  const reset = () => {
    setOpenProduct(null); setOpenAccount(null);
    setQty("1"); setRate(""); setAmount(""); setCommission(""); setCounterId(""); setNote("");
  };

  const pickProduct = (p: any) => {
    setOpenProduct(p);
    setQty("1");
    setRate(String(mode === "buy" ? p.buy_rate : p.sell_rate));
    setCounterId(cashAccount?.id ?? "");
  };

  const pickAccount = (a: any) => {
    setOpenAccount(a);
    setAmount("");
    setCommission("");
    // smart defaults
    if (mode === "cashin") setCounterId(cashAccount?.id ?? ""); // customer cash-in: bKash-, cash+
    else if (mode === "cashout") setCounterId(cashAccount?.id ?? "");
    else if (mode === "transfer") setCounterId("");
    else setCounterId("");
  };

  const adjustAccount = async (id: string, delta: number) => {
    const row = accounts.find((a: any) => a.id === id);
    if (!row) return;
    const next = Number(row.amount) + delta;
    const { error } = await supabase.from("account_balances").update({ amount: next }).eq("id", id);
    if (error) throw error;
  };

  // ===== SAVE handlers =====
  const saveProductSell = async () => {
    if (!user || !openProduct) return;
    const q_ = Number(qty || 0), r_ = Number(rate || 0);
    if (!q_ || !r_) return toast.error("পরিমাণ ও দাম দিন");
    const total = q_ * r_;
    const acc = accounts.find((a: any) => a.id === counterId);
    if (!acc) return toast.error("টাকা কোন হিসাবে যাবে দিন");
    setBusy(true);
    try {
      await supabase.from("sales").insert({
        user_id: user.id, session_id: session?.id ?? null,
        product_id: openProduct.id, product_name: openProduct.name,
        qty: q_, sell_rate: r_, buy_rate: Number(openProduct.buy_rate), total,
        payment_method: acc.account_key,
      });
      if (typeof openProduct.stock === "number") {
        await supabase.from("products").update({ stock: Math.max(0, Number(openProduct.stock) - q_) }).eq("id", openProduct.id);
      }
      await adjustAccount(acc.id, total);
      await supabase.from("cash_movements").insert({
        user_id: user.id, session_id: session?.id ?? null,
        source: "sale", category: "income",
        account_key: acc.account_key,
        amount: total,
        note: note.trim() || `${openProduct.name} × ${q_} বিক্রি`,
      });
      toast.success(`৳${fmt(total)} বিক্রি — ${acc.label}-এ যোগ`);
      reset();
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const saveProductBuy = async () => {
    if (!user || !openProduct) return;
    const q_ = Number(qty || 0), r_ = Number(rate || 0);
    if (!q_ || !r_) return toast.error("পরিমাণ ও দাম দিন");
    const total = q_ * r_;
    const acc = accounts.find((a: any) => a.id === counterId);
    if (!acc) return toast.error("টাকা কোন হিসাব থেকে যাবে দিন");
    if (Number(acc.amount) < total) {
      if (!confirm(`${acc.label}-এ ৳${fmt(Number(acc.amount))} আছে, ৳${fmt(total)} বের হবে। চালু রাখব?`)) return;
    }
    setBusy(true);
    try {
      const newStock = Number(openProduct.stock || 0) + q_;
      await supabase.from("products").update({
        stock: newStock,
        buy_rate: r_, // update last buy
      }).eq("id", openProduct.id);
      await adjustAccount(acc.id, -total);
      await supabase.from("cash_movements").insert({
        user_id: user.id, session_id: session?.id ?? null,
        source: "purchase", category: "expense",
        account_key: acc.account_key,
        amount: -total,
        note: note.trim() || `${openProduct.name} × ${q_} কেনা`,
      });
      toast.success(`স্টক +${q_} • ${acc.label} -৳${fmt(total)}`);
      reset();
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const saveAccountMove = async () => {
    if (!user || !openAccount) return;
    const a_ = Number(amount || 0);
    const com = Number(commission || 0);
    if (!a_) return toast.error("টাকা দিন");

    const counter = accounts.find((a: any) => a.id === counterId);

    setBusy(true);
    try {
      if (mode === "cashin") {
        // customer bKash → আমার bKash agent থেকে - হবে, হাতে cash + হবে
        if (!counter) return toast.error("কোথায় যাবে দিন");
        await adjustAccount(openAccount.id, -a_);
        await adjustAccount(counter.id, a_ + com);
        await supabase.from("cash_movements").insert([
          { user_id: user.id, session_id: session?.id ?? null, source: "cashin_out", category: "transfer",
            account_key: openAccount.account_key, counter_account: counter.account_key,
            amount: -a_, note: note.trim() || `${openAccount.label} → ${counter.label} (ক্যাশ-ইন)` },
          { user_id: user.id, session_id: session?.id ?? null, source: "cashin_in", category: "transfer",
            account_key: counter.account_key, counter_account: openAccount.account_key,
            amount: a_ + com, note: note.trim() || `${openAccount.label} → ${counter.label} (ক্যাশ-ইন${com ? ` +কমিশন ৳${com}` : ""})` },
        ]);
      } else if (mode === "cashout") {
        // customer cashout: cash থেকে - হবে, customer cash পাবে; কিন্তু আমাদের bKash agent এ + হবে কারণ customer তার bKash থেকে পাঠাবে
        if (!counter) return toast.error("কোথায় যাবে দিন");
        await adjustAccount(openAccount.id, a_); // bKash agent +
        await adjustAccount(counter.id, -(a_ - com)); // cash -
        await supabase.from("cash_movements").insert([
          { user_id: user.id, session_id: session?.id ?? null, source: "cashout_in", category: "transfer",
            account_key: openAccount.account_key, counter_account: counter.account_key,
            amount: a_, note: note.trim() || `${counter.label} → ${openAccount.label} (ক্যাশ-আউট)` },
          { user_id: user.id, session_id: session?.id ?? null, source: "cashout_out", category: "transfer",
            account_key: counter.account_key, counter_account: openAccount.account_key,
            amount: -(a_ - com), note: note.trim() || `ক্যাশ-আউট${com ? ` (কমিশন ৳${com})` : ""}` },
        ]);
      } else if (mode === "transfer") {
        if (!counter) return toast.error("কোথায় যাবে দিন");
        await adjustAccount(openAccount.id, -a_);
        await adjustAccount(counter.id, a_);
        await supabase.from("cash_movements").insert([
          { user_id: user.id, session_id: session?.id ?? null, source: "transfer_out", category: "transfer",
            account_key: openAccount.account_key, counter_account: counter.account_key,
            amount: -a_, note: note.trim() || `${openAccount.label} → ${counter.label}` },
          { user_id: user.id, session_id: session?.id ?? null, source: "transfer_in", category: "transfer",
            account_key: counter.account_key, counter_account: openAccount.account_key,
            amount: a_, note: note.trim() || `${openAccount.label} → ${counter.label}` },
        ]);
      } else if (mode === "income") {
        await adjustAccount(openAccount.id, a_);
        await supabase.from("cash_movements").insert({
          user_id: user.id, session_id: session?.id ?? null, source: "income", category: "income",
          account_key: openAccount.account_key, amount: a_, note: note.trim() || `${openAccount.label}-এ যোগ`,
        });
      } else if (mode === "expense") {
        await adjustAccount(openAccount.id, -a_);
        await supabase.from("cash_movements").insert({
          user_id: user.id, session_id: session?.id ?? null, source: "expense", category: "expense",
          account_key: openAccount.account_key, amount: -a_, note: note.trim() || `${openAccount.label} থেকে খরচ`,
        });
      }
      toast.success("সংরক্ষিত");
      reset();
      qc.invalidateQueries();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  // ===== UI =====
  const m = MODES.find((x) => x.v === mode)!;
  const Icon = m.icon;
  const showProducts = mode === "sell" || mode === "buy";
  const showAccounts = !showProducts;

  return (
    <div className="px-4 pt-6 pb-4 space-y-4">
      <header>
        <h1 className="text-2xl font-bold">দ্রুত হিসাব</h1>
        <p className="text-xs text-muted-foreground">{m.hint}</p>
      </header>

      <div className="grid grid-cols-4 gap-1.5">
        {MODES.slice(0, 4).map((x) => (
          <ModeBtn key={x.v} active={mode === x.v} on={() => { setMode(x.v); setQ(""); }} {...x} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {MODES.slice(4).map((x) => (
          <ModeBtn key={x.v} active={mode === x.v} on={() => { setMode(x.v); setQ(""); }} {...x} />
        ))}
      </div>

      <Card className="p-3 shadow-soft">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={showProducts ? "পণ্য খুঁজুন (যেমন: GP মিনিট কার্ড)" : "হিসাব খুঁজুন (bKash, Nagad...)"}
            className="pl-9 h-11 text-base"
          />
        </div>
      </Card>

      {showProducts && (
        <div className="space-y-2">
          {filteredProducts.length === 0 && (
            <Card className="p-6 text-center text-sm text-muted-foreground space-y-3">
              <Package className="h-10 w-10 mx-auto opacity-50" />
              <p>{q.trim() ? `"${q}" নামে কোনো পণ্য নেই` : "কোনো পণ্য নেই।"}</p>
              <Link to="/products/add">
                <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" />নতুন পণ্য যোগ করুন</Button>
              </Link>
            </Card>
          )}
          {filteredProducts.map((p: any) => (
            <button key={p.id} onClick={() => pickProduct(p)} className="w-full text-left">
              <Card className="p-3 flex items-center gap-3 shadow-soft active:scale-[0.99] transition">
                {p.image_url ? (
                  <img src={p.image_url} className="h-12 w-12 rounded-lg object-cover" alt="" />
                ) : (
                  <div className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center text-xl">
                    {categoryEmoji(p.category)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">স্টক: {p.stock} • {mode === "buy" ? "কেনা" : "বিক্রি"} ৳{fmt(Number(mode === "buy" ? p.buy_rate : p.sell_rate))}</p>
                </div>
                <Icon className={cn("h-5 w-5", m.color)} />
              </Card>
            </button>
          ))}
        </div>
      )}

      {showAccounts && (
        <div className="space-y-2">
          {filteredAccounts.length === 0 && (
            <Card className="p-6 text-center text-sm text-muted-foreground">
              <Wallet className="h-10 w-10 mx-auto mb-2 opacity-50" />
              কোনো হিসাব নেই। ব্যালেন্স পেজে যোগ করুন।
            </Card>
          )}
          {filteredAccounts.map((a: any) => (
            <button key={a.id} onClick={() => pickAccount(a)} className="w-full text-left">
              <Card className="p-3 flex items-center gap-3 shadow-soft active:scale-[0.99] transition">
                {a.image_url ? (
                  <img src={a.image_url} className="h-12 w-12 rounded-full object-cover" alt="" />
                ) : (
                  <div className="h-12 w-12 rounded-full bg-gradient-primary flex items-center justify-center text-white">
                    <Wallet className="h-5 w-5" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{a.label}</p>
                  <p className="text-base font-bold">৳ {fmt(Number(a.amount))}</p>
                </div>
                <Icon className={cn("h-5 w-5", m.color)} />
              </Card>
            </button>
          ))}
        </div>
      )}

      {/* ===== Product dialog ===== */}
      <Dialog open={!!openProduct} onOpenChange={(o) => !o && reset()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{openProduct?.name} — {mode === "sell" ? "বিক্রি" : "কেনা"}</DialogTitle>
          </DialogHeader>
          {openProduct && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">এখনকার স্টক: <b>{openProduct.stock}</b></p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">পরিমাণ</Label>
                  <Input type="number" inputMode="decimal" step="1" value={qty} onChange={(e) => setQty(e.target.value)} className="h-11 text-base font-bold" />
                </div>
                <div>
                  <Label className="text-xs">{mode === "sell" ? "বিক্রি দাম" : "কেনা দাম"}</Label>
                  <Input type="number" inputMode="decimal" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className="h-11 text-base font-bold" />
                </div>
              </div>
              <div>
                <Label className="text-xs">{mode === "sell" ? "টাকা কোথায় যাবে?" : "টাকা কোথা থেকে?"}</Label>
                <Select value={counterId} onValueChange={setCounterId}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="হিসাব বাছুন" /></SelectTrigger>
                  <SelectContent>
                    {accounts.map((a: any) => (
                      <SelectItem key={a.id} value={a.id}>{a.label} (৳{fmt(Number(a.amount))})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Input placeholder="মন্তব্য (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="bg-gradient-primary text-primary-foreground rounded-lg p-3 flex items-baseline justify-between">
                <span className="text-xs opacity-90">মোট</span>
                <span className="text-2xl font-bold">৳ {fmt(Number(qty || 0) * Number(rate || 0))}</span>
              </div>
              <Button
                disabled={busy}
                onClick={mode === "sell" ? saveProductSell : saveProductBuy}
                className="w-full h-12 bg-gradient-primary"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "সংরক্ষণ"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ===== Account dialog ===== */}
      <Dialog open={!!openAccount} onOpenChange={(o) => !o && reset()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{openAccount?.label} — {m.label}</DialogTitle>
          </DialogHeader>
          {openAccount && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">এখনকার ব্যালেন্স: <b>৳ {fmt(Number(openAccount.amount))}</b></p>

              <div>
                <Label className="text-xs">টাকা</Label>
                <Input autoFocus type="number" inputMode="decimal" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-11 text-base font-bold" />
              </div>

              {(mode === "cashin" || mode === "cashout") && (
                <div>
                  <Label className="text-xs">কমিশন (ঐচ্ছিক)</Label>
                  <Input type="number" inputMode="decimal" step="0.01" value={commission} onChange={(e) => setCommission(e.target.value)} className="h-11" />
                </div>
              )}

              {(mode === "cashin" || mode === "cashout" || mode === "transfer") && (
                <div>
                  <Label className="text-xs">
                    {mode === "cashin" ? "টাকা কোথায় আসবে?" : mode === "cashout" ? "টাকা কোথা থেকে?" : "অন্য হিসাব"}
                  </Label>
                  <Select value={counterId} onValueChange={setCounterId}>
                    <SelectTrigger className="h-11"><SelectValue placeholder="হিসাব বাছুন" /></SelectTrigger>
                    <SelectContent>
                      {accounts.filter((a: any) => a.id !== openAccount.id).map((a: any) => (
                        <SelectItem key={a.id} value={a.id}>{a.label} (৳{fmt(Number(a.amount))})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <Input placeholder="মন্তব্য / কাস্টমার নম্বর (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />

              <Button disabled={busy} onClick={saveAccountMove} className="w-full h-12 bg-gradient-primary">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "সংরক্ষণ"}
              </Button>
              {!session && <p className="text-[11px] text-warning text-center">দোকান চালু নেই — তবুও সেভ হবে</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ModeBtn({ active, on, label, icon: Icon, color }: any) {
  return (
    <button
      type="button"
      onClick={on}
      className={cn(
        "flex flex-col items-center gap-1 py-2 rounded-xl border text-xs font-semibold transition",
        active ? "bg-gradient-primary text-primary-foreground border-transparent shadow-soft" : "bg-card border-border text-muted-foreground"
      )}
    >
      <Icon className={cn("h-4 w-4", active ? "" : color)} />
      {label}
    </button>
  );
}

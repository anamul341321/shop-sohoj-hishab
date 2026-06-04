import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, Plus, Trash2, Wallet, Loader2, Camera, Minus, Equal, ArrowDownLeft, ArrowUpRight, ArrowRightLeft, History as HistoryIcon } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/balances")({
  component: BalancesPage,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

const DEFAULTS: { key: string; label: string; color: string }[] = [
  { key: "cash", label: "নগদ টাকা (হাতে)", color: "bg-emerald-500" },
  { key: "bkash_personal", label: "bKash Personal", color: "bg-pink-500" },
  { key: "bkash_agent", label: "bKash Agent", color: "bg-pink-600" },
  { key: "nagad_personal", label: "Nagad Personal", color: "bg-orange-500" },
  { key: "nagad_agent", label: "Nagad Agent", color: "bg-orange-600" },
  { key: "rocket", label: "Rocket", color: "bg-purple-500" },
  { key: "robi", label: "Robi রিটেইলার", color: "bg-red-500" },
  { key: "gp", label: "GP রিটেইলার", color: "bg-blue-500" },
  { key: "airtel", label: "Airtel রিটেইলার", color: "bg-rose-500" },
  { key: "banglalink", label: "Banglalink রিটেইলার", color: "bg-orange-600" },
  { key: "teletalk", label: "Teletalk রিটেইলার", color: "bg-emerald-600" },
];

function BalancesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [adjustRow, setAdjustRow] = useState<any | null>(null);
  const [adjustMode, setAdjustMode] = useState<"add" | "sub" | "set">("add");
  const [adjustVal, setAdjustVal] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [counterKey, setCounterKey] = useState<string>(""); // selected other account id, "" = custom
  const [counterText, setCounterText] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["account-balances", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("account_balances")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: movements = [] } = useQuery({
    queryKey: ["cash-movements", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  const labelByKey = useMemo(() => {
    const m: Record<string, string> = {};
    rows.forEach((r: any) => { m[r.account_key] = r.label; });
    return m;
  }, [rows]);

  const ensureDefaults = async () => {
    if (!user) return;
    const existing = new Set(rows.map((r: any) => r.account_key));
    const missing = DEFAULTS.filter((d) => !existing.has(d.key));
    if (missing.length === 0) { toast.info("সব ডিফল্ট আগে থেকেই আছে"); return; }
    setBusy(true);
    try {
      const inserts = missing.map((d) => ({
        user_id: user.id, account_key: d.key, label: d.label, amount: 0,
        sort_order: DEFAULTS.findIndex((x) => x.key === d.key),
      }));
      const { error } = await supabase.from("account_balances").insert(inserts);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      toast.success("যোগ হয়েছে");
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const openAdjust = (r: any, mode: "add" | "sub" | "set") => {
    setAdjustRow(r);
    setAdjustMode(mode);
    setAdjustVal(mode === "set" ? String(r.amount) : "");
    setAdjustNote("");
    setCounterKey("");
    setCounterText("");
  };

  const saveAdjust = async () => {
    if (!adjustRow || !user) return;
    const v = Number(adjustVal || 0);
    if (adjustMode !== "set" && !v) return toast.error("টাকার পরিমাণ দিন");
    setBusy(true);
    try {
      // SET mode — just overwrite
      if (adjustMode === "set") {
        const { error } = await supabase.from("account_balances").update({ amount: v }).eq("id", adjustRow.id);
        if (error) throw error;
        await supabase.from("cash_movements").insert({
          user_id: user.id, source: "set", category: "adjust",
          account_key: adjustRow.account_key, amount: v - Number(adjustRow.amount),
          note: adjustNote.trim() || `${adjustRow.label} সেট করা হয়েছে`,
        });
      } else {
        // counter = either selected account (transfer) or text (income/expense)
        const counterRow = counterKey ? rows.find((r: any) => r.id === counterKey) : null;
        const isTransfer = !!counterRow;
        const counterLabel = isTransfer ? counterRow.label : counterText.trim();

        if (adjustMode === "add") {
          // +v to this account
          const next = Number(adjustRow.amount) + v;
          const { error } = await supabase.from("account_balances").update({ amount: next }).eq("id", adjustRow.id);
          if (error) throw error;
          if (isTransfer) {
            const otherNext = Number(counterRow.amount) - v;
            await supabase.from("account_balances").update({ amount: otherNext }).eq("id", counterRow.id);
            await supabase.from("cash_movements").insert([
              { user_id: user.id, source: "transfer_in", category: "transfer",
                account_key: adjustRow.account_key, counter_account: counterRow.account_key,
                amount: v, note: adjustNote.trim() || `${counterRow.label} → ${adjustRow.label}` },
              { user_id: user.id, source: "transfer_out", category: "transfer",
                account_key: counterRow.account_key, counter_account: adjustRow.account_key,
                amount: -v, note: adjustNote.trim() || `${counterRow.label} → ${adjustRow.label}` },
            ]);
          } else {
            await supabase.from("cash_movements").insert({
              user_id: user.id, source: "income", category: "income",
              account_key: adjustRow.account_key, counter_account: counterLabel || null,
              amount: v, note: adjustNote.trim() || counterLabel || `${adjustRow.label} এ যোগ`,
            });
          }
        } else {
          // sub: -v from this account
          const next = Number(adjustRow.amount) - v;
          const { error } = await supabase.from("account_balances").update({ amount: next }).eq("id", adjustRow.id);
          if (error) throw error;
          if (isTransfer) {
            const otherNext = Number(counterRow.amount) + v;
            await supabase.from("account_balances").update({ amount: otherNext }).eq("id", counterRow.id);
            await supabase.from("cash_movements").insert([
              { user_id: user.id, source: "transfer_out", category: "transfer",
                account_key: adjustRow.account_key, counter_account: counterRow.account_key,
                amount: -v, note: adjustNote.trim() || `${adjustRow.label} → ${counterRow.label}` },
              { user_id: user.id, source: "transfer_in", category: "transfer",
                account_key: counterRow.account_key, counter_account: adjustRow.account_key,
                amount: v, note: adjustNote.trim() || `${adjustRow.label} → ${counterRow.label}` },
            ]);
          } else {
            await supabase.from("cash_movements").insert({
              user_id: user.id, source: "expense", category: "expense",
              account_key: adjustRow.account_key, counter_account: counterLabel || null,
              amount: -v, note: adjustNote.trim() || counterLabel || `${adjustRow.label} থেকে বিয়োগ`,
            });
          }
        }
      }
      setAdjustRow(null);
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      qc.invalidateQueries({ queryKey: ["cash-movements"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("সংরক্ষিত");
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const remove = async (row: any) => {
    if (!confirm("মুছে ফেলবেন?")) return;
    if (row.image_path) await supabase.storage.from("account-icons").remove([row.image_path]);
    const { error } = await supabase.from("account_balances").delete().eq("id", row.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["account-balances"] });
    toast.success("মুছে ফেলা হয়েছে");
  };

  const addCustom = async () => {
    if (!user || !newLabel.trim()) return;
    setBusy(true);
    try {
      const key = `custom_${Date.now()}`;
      const { error } = await supabase.from("account_balances").insert({
        user_id: user.id, account_key: key, label: newLabel.trim(),
        amount: Number(newAmount || 0), sort_order: 999,
      });
      if (error) throw error;
      setNewLabel(""); setNewAmount(""); setAddOpen(false);
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      toast.success("যোগ হয়েছে");
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const onPickImage = async (row: any, file: File) => {
    if (!user) return;
    setUploadingId(row.id);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${user.id}/${row.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("account-icons")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("account-icons").getPublicUrl(path);
      if (row.image_path && row.image_path !== path) {
        await supabase.storage.from("account-icons").remove([row.image_path]);
      }
      const { error } = await supabase.from("account_balances")
        .update({ image_url: pub.publicUrl, image_path: path }).eq("id", row.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      toast.success("ছবি যোগ হয়েছে");
    } catch (e: any) { toast.error(e.message); } finally { setUploadingId(null); }
  };

  const total = rows.reduce((s: number, r: any) => s + Number(r.amount), 0);
  const colorFor = (key: string) => DEFAULTS.find((d) => d.key === key)?.color ?? "bg-slate-500";

  const income = movements.filter((m: any) => Number(m.amount) > 0 && m.category !== "transfer");
  const expense = movements.filter((m: any) => Number(m.amount) < 0 && m.category !== "transfer");
  const transfers = movements.filter((m: any) => m.category === "transfer");
  const totalIncome = movements.filter((m: any) => m.category === "income").reduce((s: number, m: any) => s + Number(m.amount), 0);
  const totalExpense = movements.filter((m: any) => m.category === "expense").reduce((s: number, m: any) => s + Math.abs(Number(m.amount)), 0);

  const renderRow = (m: any) => {
    const amt = Number(m.amount);
    const isOut = amt < 0;
    const isTransfer = m.category === "transfer";
    const accLabel = labelByKey[m.account_key] || m.account_key || "";
    const counterLabel = m.counter_account ? (labelByKey[m.counter_account] || m.counter_account) : "";
    const dotColor = colorFor(m.account_key);
    return (
      <Card key={m.id} className="p-3 flex items-center gap-3 shadow-soft">
        <div className={`h-9 w-9 rounded-full flex items-center justify-center text-white shrink-0 ${dotColor}`}>
          {isTransfer ? <ArrowRightLeft className="h-4 w-4" /> :
           isOut ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">
            <span className={isOut ? "text-destructive" : "text-success"}>{accLabel}</span>
            {isTransfer && counterLabel && (
              <span className="text-muted-foreground"> {isOut ? "→" : "←"} {counterLabel}</span>
            )}
          </p>
          <p className="text-[10px] text-muted-foreground truncate">
            {m.note || "—"} • {new Date(m.created_at).toLocaleString("bn-BD")}
          </p>
        </div>
        <p className={`font-bold text-sm whitespace-nowrap ${isOut ? "text-destructive" : "text-success"}`}>
          {isOut ? "-" : "+"}৳{fmt(Math.abs(amt))}
        </p>
      </Card>
    );
  };

  const otherAccounts = adjustRow ? rows.filter((r: any) => r.id !== adjustRow.id) : [];

  return (
    <div className="px-4 pt-4 pb-4 space-y-4">
      <header className="flex items-center gap-2">
        <Link to="/dashboard">
          <Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-bold">আমার ব্যালেন্স</h1>
          <p className="text-xs text-muted-foreground">কোথায় কত টাকা আছে</p>
        </div>
      </header>

      <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
        <div className="flex items-center gap-3">
          <Wallet className="h-8 w-8" />
          <div className="flex-1">
            <p className="text-xs opacity-90">মোট ব্যালেন্স</p>
            <p className="text-3xl font-bold">৳ {fmt(total)}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
          <div className="bg-white/10 rounded-lg p-2">
            <p className="opacity-80">এসেছে (সব সময়)</p>
            <p className="font-bold text-base">+৳ {fmt(totalIncome)}</p>
          </div>
          <div className="bg-white/10 rounded-lg p-2">
            <p className="opacity-80">গেছে</p>
            <p className="font-bold text-base">-৳ {fmt(totalExpense)}</p>
          </div>
        </div>
      </Card>

      {isLoading && <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}

      {!isLoading && rows.length === 0 && (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-muted-foreground">এখনো কোনো অ্যাকাউন্ট নেই</p>
          <Button onClick={ensureDefaults} disabled={busy} className="bg-gradient-primary">ডিফল্ট যোগ করুন</Button>
        </Card>
      )}

      <div className="space-y-2">
        {rows.map((r: any) => (
          <Card key={r.id} className="p-3 flex items-center gap-3 shadow-soft">
            <button type="button" onClick={() => fileInputs.current[r.id]?.click()}
              className="relative h-12 w-12 shrink-0 rounded-full overflow-hidden group" title="ছবি">
              {r.image_url ? (
                <img src={r.image_url} alt={r.label} className="h-full w-full object-cover" />
              ) : (
                <div className={`h-full w-full ${colorFor(r.account_key)}`} />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100">
                <Camera className="h-4 w-4 text-white" />
              </span>
              {uploadingId === r.id && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                </span>
              )}
              <input ref={(el) => { fileInputs.current[r.id] = el; }} type="file" accept="image/*" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickImage(r, f); e.target.value = ""; }} />
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">{r.label}</p>
              <p className="text-lg font-bold">৳ {fmt(Number(r.amount))}</p>
              <div className="flex gap-1 mt-1">
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-success border-success/30" onClick={() => openAdjust(r, "add")}>
                  <Plus className="h-3 w-3 mr-0.5" /> এসেছে
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs text-destructive border-destructive/30" onClick={() => openAdjust(r, "sub")}>
                  <Minus className="h-3 w-3 mr-0.5" /> গেছে
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => openAdjust(r, "set")}>
                  <Equal className="h-3 w-3 mr-0.5" /> সেট
                </Button>
              </div>
            </div>
            <Button size="icon" variant="ghost" onClick={() => remove(r)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </Card>
        ))}
      </div>

      {rows.length > 0 && (
        <Button onClick={ensureDefaults} variant="outline" size="sm" disabled={busy} className="w-full">
          বাকি ডিফল্ট যোগ করুন
        </Button>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogTrigger asChild>
          <Button className="w-full bg-gradient-primary h-12">
            <Plus className="h-5 w-5 mr-1" /> নতুন অ্যাকাউন্ট যোগ করুন
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>নতুন অ্যাকাউন্ট</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>নাম</Label><Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="যেমন: Skitto, ব্যাংক" /></div>
            <div><Label>বর্তমান ব্যালেন্স</Label><Input type="number" inputMode="decimal" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} placeholder="0" /></div>
            <Button onClick={addCustom} disabled={busy || !newLabel.trim()} className="w-full bg-gradient-primary">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "সংরক্ষণ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------------- HISTORY ---------------- */}
      <div className="pt-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-bold flex items-center gap-1.5"><HistoryIcon className="h-4 w-4" /> লেনদেন ইতিহাস</h2>
        </div>
        <Tabs defaultValue="all">
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="all">সব</TabsTrigger>
            <TabsTrigger value="in" className="text-success">এসেছে</TabsTrigger>
            <TabsTrigger value="out" className="text-destructive">গেছে</TabsTrigger>
            <TabsTrigger value="tr">স্থানান্তর</TabsTrigger>
          </TabsList>
          <TabsContent value="all" className="space-y-2 mt-3">
            {movements.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">কোনো লেনদেন নেই</Card>}
            {movements.filter((m: any) => !(m.category === "transfer" && Number(m.amount) < 0)).map((m: any) =>
              renderRow(m, m.category === "income" ? "in" : m.category === "expense" ? "out" : m.category === "transfer" ? "transfer" : (Number(m.amount) >= 0 ? "in" : "out"))
            )}
          </TabsContent>
          <TabsContent value="in" className="space-y-2 mt-3">
            {income.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">কিছু আসেনি</Card>}
            {income.map((m: any) => renderRow(m, "in"))}
          </TabsContent>
          <TabsContent value="out" className="space-y-2 mt-3">
            {expense.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">কিছু যায়নি</Card>}
            {expense.map((m: any) => renderRow(m, "out"))}
          </TabsContent>
          <TabsContent value="tr" className="space-y-2 mt-3">
            {transfers.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">কোনো স্থানান্তর নেই</Card>}
            {transfers.map((m: any) => renderRow(m, "transfer"))}
          </TabsContent>
        </Tabs>
      </div>

      {/* ---------------- ADJUST DIALOG ---------------- */}
      <Dialog open={!!adjustRow} onOpenChange={(o) => !o && setAdjustRow(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {adjustRow?.label} — {adjustMode === "add" ? "টাকা এসেছে" : adjustMode === "sub" ? "টাকা গেছে" : "ব্যালেন্স সেট"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground">বর্তমান</p>
              <p className="text-xl font-bold">৳ {fmt(Number(adjustRow?.amount || 0))}</p>
            </div>
            <div>
              <Label>{adjustMode === "set" ? "নতুন মোট" : "পরিমাণ (৳)"}</Label>
              <Input type="number" inputMode="decimal" step="0.01" autoFocus value={adjustVal}
                onChange={(e) => setAdjustVal(e.target.value)} placeholder="0" className="h-11 text-base font-bold" />
            </div>

            {adjustMode !== "set" && (
              <div>
                <Label>{adjustMode === "add" ? "কোথা থেকে এসেছে?" : "কোথায় গেলো?"}</Label>
                <p className="text-[11px] text-muted-foreground mb-1.5">
                  অন্য অ্যাকাউন্ট বাছলে স্বয়ংক্রিয়ভাবে সেখান থেকে {adjustMode === "add" ? "কাটা" : "যোগ"} হবে
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setCounterKey("")}
                    className={`text-[11px] px-2.5 py-1.5 rounded-full border ${counterKey === "" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}>
                    নিজে লিখব
                  </button>
                  {otherAccounts.map((r: any) => (
                    <button key={r.id} type="button" onClick={() => setCounterKey(r.id)}
                      className={`text-[11px] px-2.5 py-1.5 rounded-full border ${counterKey === r.id ? "bg-primary text-primary-foreground border-primary" : "border-border"}`}>
                      {r.label}
                    </button>
                  ))}
                </div>
                {counterKey === "" && (
                  <Input className="mt-2" value={counterText} onChange={(e) => setCounterText(e.target.value)}
                    placeholder={adjustMode === "add" ? "যেমন: কাস্টমার, বেতন" : "যেমন: পে বিল, খরচ, কাস্টমার"} />
                )}
              </div>
            )}

            {adjustMode !== "set" && adjustVal && (
              <div className="bg-gradient-primary text-primary-foreground rounded-lg p-3">
                <p className="text-xs opacity-90">{adjustRow?.label} এর নতুন ব্যালেন্স</p>
                <p className="text-2xl font-bold">
                  ৳ {fmt(Number(adjustRow?.amount || 0) + (adjustMode === "add" ? 1 : -1) * Number(adjustVal || 0))}
                </p>
                {counterKey && (() => {
                  const o = rows.find((r: any) => r.id === counterKey);
                  if (!o) return null;
                  const otherNext = Number(o.amount) + (adjustMode === "add" ? -1 : 1) * Number(adjustVal || 0);
                  return <p className="text-xs opacity-90 mt-1">{o.label}: ৳ {fmt(otherNext)}</p>;
                })()}
              </div>
            )}

            <div>
              <Label>মন্তব্য (ঐচ্ছিক)</Label>
              <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="কেন?" />
            </div>
            <Button onClick={saveAdjust} disabled={busy} className="w-full bg-gradient-primary h-11">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "সংরক্ষণ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

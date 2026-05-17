import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ArrowLeft, Plus, Trash2, Wallet, Loader2, Pencil, Camera, Minus, Equal } from "lucide-react";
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

  const ensureDefaults = async () => {
    if (!user) return;
    const existing = new Set(rows.map((r: any) => r.account_key));
    const missing = DEFAULTS.filter((d) => !existing.has(d.key));
    if (missing.length === 0) {
      toast.info("সব ডিফল্ট অ্যাকাউন্ট আগে থেকেই আছে");
      return;
    }
    setBusy(true);
    try {
      const inserts = missing.map((d, i) => ({
        user_id: user.id,
        account_key: d.key,
        label: d.label,
        amount: 0,
        sort_order: DEFAULTS.findIndex((x) => x.key === d.key),
      }));
      const { error } = await supabase.from("account_balances").insert(inserts);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      toast.success("ডিফল্ট অ্যাকাউন্ট যোগ হয়েছে");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openAdjust = (r: any, mode: "add" | "sub" | "set") => {
    setAdjustRow(r);
    setAdjustMode(mode);
    setAdjustVal(mode === "set" ? String(r.amount) : "");
    setAdjustNote("");
  };

  const saveAdjust = async () => {
    if (!adjustRow) return;
    const v = Number(adjustVal || 0);
    if (!v && adjustMode !== "set") return toast.error("টাকার পরিমাণ দিন");
    const current = Number(adjustRow.amount);
    const next =
      adjustMode === "add" ? current + v :
      adjustMode === "sub" ? current - v : v;
    setBusy(true);
    try {
      const { error } = await supabase
        .from("account_balances")
        .update({ amount: next })
        .eq("id", adjustRow.id);
      if (error) throw error;
      // log to cash_movements for history
      if (user && adjustMode !== "set") {
        await supabase.from("cash_movements").insert({
          user_id: user.id,
          source: `balance_${adjustMode}:${adjustRow.account_key}`,
          amount: adjustMode === "add" ? v : -v,
          note: adjustNote.trim() || `${adjustRow.label} ${adjustMode === "add" ? "যোগ" : "বিয়োগ"}`,
        });
      }
      setAdjustRow(null);
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`৳${fmt(next)} হয়েছে`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: any) => {
    if (!confirm("মুছে ফেলবেন?")) return;
    if (row.image_path) {
      await supabase.storage.from("account-icons").remove([row.image_path]);
    }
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
        user_id: user.id,
        account_key: key,
        label: newLabel.trim(),
        amount: Number(newAmount || 0),
        sort_order: 999,
      });
      if (error) throw error;
      setNewLabel("");
      setNewAmount("");
      setAddOpen(false);
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      toast.success("যোগ হয়েছে");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onPickImage = async (row: any, file: File) => {
    if (!user) return;
    setUploadingId(row.id);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${user.id}/${row.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("account-icons")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("account-icons").getPublicUrl(path);
      // remove old
      if (row.image_path && row.image_path !== path) {
        await supabase.storage.from("account-icons").remove([row.image_path]);
      }
      const { error } = await supabase
        .from("account_balances")
        .update({ image_url: pub.publicUrl, image_path: path })
        .eq("id", row.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["account-balances"] });
      toast.success("ছবি যোগ হয়েছে");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploadingId(null);
    }
  };

  const total = rows.reduce((s: number, r: any) => s + Number(r.amount), 0);

  const colorFor = (key: string) =>
    DEFAULTS.find((d) => d.key === key)?.color ?? "bg-slate-500";

  return (
    <div className="px-4 pt-4 pb-4 space-y-4">
      <header className="flex items-center gap-2">
        <Link to="/dashboard">
          <Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-bold">আমার ব্যালেন্স</h1>
          <p className="text-xs text-muted-foreground">কোথায় কত টাকা আছে এক জায়গায়</p>
        </div>
      </header>

      <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
        <div className="flex items-center gap-3">
          <Wallet className="h-8 w-8" />
          <div>
            <p className="text-xs opacity-90">মোট ব্যালেন্স</p>
            <p className="text-3xl font-bold">৳ {fmt(total)}</p>
          </div>
        </div>
      </Card>

      {isLoading && <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}

      {!isLoading && rows.length === 0 && (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm text-muted-foreground">এখনো কোনো অ্যাকাউন্ট যোগ করা হয়নি</p>
          <Button onClick={ensureDefaults} disabled={busy} className="bg-gradient-primary">
            ডিফল্ট অ্যাকাউন্ট যোগ করুন
          </Button>
        </Card>
      )}

      <div className="space-y-2">
        {rows.map((r: any) => (
          <Card key={r.id} className="p-3 flex items-center gap-3 shadow-soft">
            <button
              type="button"
              onClick={() => fileInputs.current[r.id]?.click()}
              className="relative h-12 w-12 shrink-0 rounded-full overflow-hidden group"
              title="ছবি যোগ করুন"
            >
              {r.image_url ? (
                <img src={r.image_url} alt={r.label} className="h-full w-full object-cover" />
              ) : (
                <div className={`h-full w-full ${colorFor(r.account_key)}`} />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                {uploadingId === r.id ? (
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                ) : (
                  <Camera className="h-4 w-4 text-white" />
                )}
              </span>
              {uploadingId === r.id && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                </span>
              )}
              <input
                ref={(el) => { fileInputs.current[r.id] = el; }}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPickImage(r, f);
                  e.target.value = "";
                }}
              />
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">{r.label}</p>
              <p className="text-lg font-bold">৳ {fmt(Number(r.amount))}</p>
              <div className="flex gap-1 mt-1">
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => openAdjust(r, "add")}>
                  <Plus className="h-3 w-3 mr-0.5" /> যোগ
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => openAdjust(r, "sub")}>
                  <Minus className="h-3 w-3 mr-0.5" /> বিয়োগ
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
          বাকি ডিফল্ট অ্যাকাউন্ট যোগ করুন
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
            <div>
              <Label>নাম</Label>
              <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="যেমন: Skitto, ব্যাংক, অন্য" />
            </div>
            <div>
              <Label>বর্তমান ব্যালেন্স</Label>
              <Input type="number" inputMode="decimal" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} placeholder="0" />
            </div>
            <Button onClick={addCustom} disabled={busy || !newLabel.trim()} className="w-full bg-gradient-primary">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "সংরক্ষণ"}
            </Button>
            <p className="text-xs text-muted-foreground text-center">অ্যাকাউন্ট তৈরির পর ছবিতে ট্যাপ করে গ্যালারি থেকে ছবি দিতে পারবেন</p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!adjustRow} onOpenChange={(o) => !o && setAdjustRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {adjustRow?.label} — {adjustMode === "add" ? "টাকা যোগ" : adjustMode === "sub" ? "টাকা বিয়োগ" : "নতুন ব্যালেন্স সেট"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground">বর্তমান</p>
              <p className="text-xl font-bold">৳ {fmt(Number(adjustRow?.amount || 0))}</p>
            </div>
            <div>
              <Label>{adjustMode === "set" ? "নতুন মোট ব্যালেন্স" : "পরিমাণ"}</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                autoFocus
                value={adjustVal}
                onChange={(e) => setAdjustVal(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") saveAdjust(); }}
                placeholder="0"
              />
            </div>
            {adjustMode !== "set" && adjustVal && (
              <div className="bg-gradient-primary text-primary-foreground rounded-lg p-3">
                <p className="text-xs opacity-90">নতুন ব্যালেন্স হবে</p>
                <p className="text-2xl font-bold">
                  ৳ {fmt(Number(adjustRow?.amount || 0) + (adjustMode === "add" ? 1 : -1) * Number(adjustVal || 0))}
                </p>
              </div>
            )}
            {adjustMode !== "set" && (
              <div>
                <Label>মন্তব্য (ঐচ্ছিক)</Label>
                <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="কেন? কোথা থেকে?" />
              </div>
            )}
            <Button onClick={saveAdjust} disabled={busy} className="w-full bg-gradient-primary h-11">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "সংরক্ষণ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

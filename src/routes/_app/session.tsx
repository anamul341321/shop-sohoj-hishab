import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Loader2, Play, Square, History as HistoryIcon, Wallet,
  Plus, Trash2, TrendingUp, TrendingDown, Minus, Settings,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/session")({
  component: SessionPage,
});

type Row = {
  key: string;       // account_key or custom slug
  label: string;
  image_url?: string | null;
  amount: string;    // input value
  custom?: boolean;  // added during this open
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function SessionPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: openSession, isLoading } = useOpenSession();
  const [submitting, setSubmitting] = useState(false);

  // -------- Account balances (for opening pre-fill & display) --------
  const { data: accounts = [] } = useQuery({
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

  // -------- Session opening rows (after session is open) --------
  const { data: sessionRows = [] } = useQuery({
    queryKey: ["session-balances", openSession?.id],
    enabled: !!openSession,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("session_balances")
        .select("*")
        .eq("session_id", openSession!.id);
      if (error) throw error;
      return data;
    },
  });

  // ============ OPENING form state ============
  const [openRows, setOpenRows] = useState<Row[]>([]);
  const [newLabel, setNewLabel] = useState("");
  const [newAmount, setNewAmount] = useState("");

  // initialize opening rows from account_balances when accounts load
  useEffect(() => {
    if (openSession) return;
    if (openRows.length > 0) return;
    if (accounts.length === 0) return;
    setOpenRows(
      accounts.map((a: any) => ({
        key: a.account_key,
        label: a.label,
        image_url: a.image_url,
        amount: String(a.amount ?? 0),
      })),
    );
  }, [accounts, openSession, openRows.length]);

  const addOpenRow = () => {
    const label = newLabel.trim();
    if (!label) return toast.error("নাম দিন");
    const key = `custom_${Date.now()}`;
    setOpenRows([...openRows, { key, label, amount: newAmount || "0", custom: true }]);
    setNewLabel(""); setNewAmount("");
  };
  const removeOpenRow = (key: string) =>
    setOpenRows(openRows.filter((r) => r.key !== key));

  const totalOpening = openRows.reduce((s, r) => s + Number(r.amount || 0), 0);

  const onOpenShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (openRows.length === 0) return toast.error("কমপক্ষে একটি অ্যাকাউন্ট দরকার");
    setSubmitting(true);
    try {
      const { data: sess, error: e1 } = await supabase
        .from("business_sessions")
        .insert({ user_id: user.id, status: "open" })
        .select().single();
      if (e1) throw e1;
      const rows = openRows.map((r) => ({
        user_id: user.id,
        session_id: sess.id,
        kind: "opening",
        provider: r.key,
        amount: Number(r.amount || 0),
      }));
      const { error: e2 } = await supabase.from("session_balances").insert(rows);
      if (e2) throw e2;

      // Also sync account_balances amounts so balances page reflects the opening
      for (const r of openRows) {
        if (r.custom) continue;
        await supabase
          .from("account_balances")
          .update({ amount: Number(r.amount || 0) })
          .eq("user_id", user.id)
          .eq("account_key", r.key);
      }
      toast.success("দোকান চালু হয়েছে");
      qc.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setSubmitting(false);
    }
  };

  // ============ CLOSING form state ============
  const [closeRows, setCloseRows] = useState<Record<string, string>>({});

  // labels lookup for closing rows (from accounts + provider keys)
  const labelFor = (key: string) => {
    const a = accounts.find((x: any) => x.account_key === key);
    if (a) return { label: a.label, image_url: a.image_url };
    return { label: key, image_url: null };
  };

  const openingByKey = useMemo(() => {
    const m: Record<string, number> = {};
    sessionRows.filter((r: any) => r.kind === "opening").forEach((r: any) => {
      m[r.provider] = Number(r.amount);
    });
    return m;
  }, [sessionRows]);

  const totalOpeningNow = Object.values(openingByKey).reduce((s, v) => s + v, 0);
  const totalClosing = Object.keys(openingByKey).reduce(
    (s, k) => s + Number(closeRows[k] || 0), 0,
  );
  const totalDiff = totalClosing - totalOpeningNow;

  const onCloseShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !openSession) return;
    setSubmitting(true);
    try {
      const rows = Object.keys(openingByKey).map((k) => ({
        user_id: user.id,
        session_id: openSession.id,
        kind: "closing",
        provider: k,
        amount: Number(closeRows[k] || 0),
      }));
      const { error: e1 } = await supabase
        .from("session_balances")
        .upsert(rows, { onConflict: "session_id,kind,provider" });
      if (e1) throw e1;

      // Sync account_balances to the closing amounts so next open starts here
      for (const k of Object.keys(openingByKey)) {
        const a = accounts.find((x: any) => x.account_key === k);
        if (!a) continue;
        await supabase
          .from("account_balances")
          .update({ amount: Number(closeRows[k] || 0) })
          .eq("id", a.id);
      }

      const { error: e2 } = await supabase
        .from("business_sessions")
        .update({ status: "closed", closed_at: new Date().toISOString() })
        .eq("id", openSession.id);
      if (e2) throw e2;
      toast.success("দোকান বন্ধ হয়েছে। হিসাব সংরক্ষিত।");
      qc.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center pt-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // ===================== OPEN FORM =====================
  if (!openSession) {
    return (
      <div className="px-4 pt-6 space-y-4 pb-8">
        <header className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">দোকান চালু করুন</h1>
            <p className="text-sm text-muted-foreground">
              শুরুতে কোথায় কত টাকা আছে যাচাই করুন
            </p>
          </div>
          <Link to="/balances">
            <Button size="sm" variant="outline">
              <Settings className="h-4 w-4 mr-1" /> অ্যাকাউন্ট
            </Button>
          </Link>
        </header>

        <form onSubmit={onOpenShop} className="space-y-3">
          {openRows.length === 0 && (
            <Card className="p-4 text-center text-sm text-muted-foreground">
              কোনো অ্যাকাউন্ট নেই। নিচে যোগ করুন বা{" "}
              <Link to="/balances" className="text-primary underline">অ্যাকাউন্ট পেজে</Link> যান।
            </Card>
          )}

          {openRows.map((r) => (
            <Card key={r.key} className="p-3 flex items-center gap-3 shadow-soft">
              {r.image_url ? (
                <img src={r.image_url} alt="" className="h-10 w-10 rounded-full object-cover" />
              ) : (
                <div className="h-10 w-10 rounded-full bg-gradient-primary flex items-center justify-center text-white font-bold text-xs">
                  {r.label.slice(0, 2)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <Label className="text-xs truncate block">{r.label}</Label>
                <Input
                  type="number" inputMode="decimal" step="0.01" placeholder="0"
                  value={r.amount}
                  onChange={(e) =>
                    setOpenRows(openRows.map((x) =>
                      x.key === r.key ? { ...x, amount: e.target.value } : x))
                  }
                  className="mt-1"
                />
              </div>
              {r.custom && (
                <Button type="button" size="icon" variant="ghost"
                  onClick={() => removeOpenRow(r.key)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </Card>
          ))}

          {/* Add custom row */}
          <Card className="p-3 space-y-2 border-dashed">
            <p className="text-xs font-semibold text-muted-foreground">+ নতুন খাত যোগ করুন</p>
            <div className="flex gap-2">
              <Input placeholder="নাম (যেমন: ড্রয়ার)" value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)} />
              <Input type="number" inputMode="decimal" placeholder="৳" className="w-24"
                value={newAmount} onChange={(e) => setNewAmount(e.target.value)} />
              <Button type="button" size="icon" onClick={addOpenRow}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </Card>

          <Card className="p-4 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
            <p className="text-sm opacity-90">মোট ওপেনিং ব্যালেন্স</p>
            <p className="text-3xl font-bold">৳ {fmt(totalOpening)}</p>
          </Card>

          <Button type="submit" disabled={submitting}
            className="w-full bg-gradient-primary h-12 text-base shadow-glow">
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" />
              : <><Play className="h-5 w-5 mr-2" /> দোকান চালু করুন</>}
          </Button>

          <Link to="/history" className="block">
            <Button variant="outline" type="button" className="w-full">
              <HistoryIcon className="h-4 w-4 mr-2" /> পুরনো দিনের হিসাব
            </Button>
          </Link>
        </form>
      </div>
    );
  }

  // ===================== CLOSE FORM =====================
  return (
    <div className="px-4 pt-6 space-y-4 pb-8">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">দোকান বন্ধ করুন</h1>
          <p className="text-xs text-muted-foreground">
            চালু: {new Date(openSession.opened_at).toLocaleString("bn-BD")}
          </p>
        </div>
        <Link to="/history">
          <Button size="sm" variant="outline">
            <HistoryIcon className="h-4 w-4 mr-1" /> ইতিহাস
          </Button>
        </Link>
      </header>

      <Card className="p-4 shadow-soft bg-muted/40">
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <Wallet className="h-3 w-3" /> চালুর সময় মোট ছিল
        </p>
        <p className="text-2xl font-bold mt-1">৳ {fmt(totalOpeningNow)}</p>
      </Card>

      <form onSubmit={onCloseShop} className="space-y-3">
        <p className="text-sm font-semibold text-muted-foreground">
          এখন প্রতিটি জায়গায় কত আছে লিখুন
        </p>

        {Object.keys(openingByKey).map((k) => {
          const meta = labelFor(k);
          const opening = openingByKey[k];
          const closingVal = closeRows[k];
          const closingNum = Number(closingVal || 0);
          const diff = closingVal === undefined || closingVal === "" ? null : closingNum - opening;
          return (
            <Card key={k} className="p-3 shadow-soft">
              <div className="flex items-center gap-3">
                {meta.image_url ? (
                  <img src={meta.image_url} alt="" className="h-10 w-10 rounded-full object-cover" />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-gradient-primary flex items-center justify-center text-white font-bold text-xs">
                    {meta.label.slice(0, 2)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{meta.label}</p>
                  <p className="text-xs text-muted-foreground">শুরু: ৳{fmt(opening)}</p>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Input
                  type="number" inputMode="decimal" step="0.01"
                  placeholder="এখন কত আছে?"
                  value={closingVal ?? ""}
                  onChange={(e) => setCloseRows({ ...closeRows, [k]: e.target.value })}
                  className="flex-1"
                />
                {diff !== null && (
                  <span className={`text-sm font-bold px-2 py-1 rounded-md flex items-center gap-1 ${
                    diff > 0 ? "bg-emerald-500/15 text-emerald-600"
                      : diff < 0 ? "bg-destructive/15 text-destructive"
                      : "bg-muted text-muted-foreground"
                  }`}>
                    {diff > 0 ? <TrendingUp className="h-3 w-3" />
                      : diff < 0 ? <TrendingDown className="h-3 w-3" />
                      : <Minus className="h-3 w-3" />}
                    {diff > 0 ? "+" : ""}{fmt(diff)}
                  </span>
                )}
              </div>
            </Card>
          );
        })}

        {/* Premium summary */}
        <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow space-y-3">
          <div className="flex justify-between items-end">
            <div>
              <p className="text-xs opacity-80">মোট এখন</p>
              <p className="text-3xl font-bold">৳ {fmt(totalClosing)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs opacity-80">শুরুতে ছিল</p>
              <p className="text-lg font-semibold">৳ {fmt(totalOpeningNow)}</p>
            </div>
          </div>
          <div className={`rounded-lg p-3 flex items-center justify-between ${
            totalDiff >= 0 ? "bg-white/20" : "bg-black/25"
          }`}>
            <span className="text-sm flex items-center gap-2">
              {totalDiff > 0 ? <TrendingUp className="h-4 w-4" />
                : totalDiff < 0 ? <TrendingDown className="h-4 w-4" />
                : <Minus className="h-4 w-4" />}
              আজকের পার্থক্য
            </span>
            <span className="text-xl font-bold">
              {totalDiff > 0 ? "+" : ""}৳ {fmt(totalDiff)}
            </span>
          </div>
        </Card>

        <Button type="submit" disabled={submitting}
          variant="destructive" className="w-full h-12 text-base">
          {submitting ? <Loader2 className="h-5 w-5 animate-spin" />
            : <><Square className="h-5 w-5 mr-2" /> দোকান বন্ধ করুন</>}
        </Button>
      </form>
    </div>
  );
}

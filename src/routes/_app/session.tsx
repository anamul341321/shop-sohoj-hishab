import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROVIDERS, providerLabel } from "@/lib/providers";
import { Loader2, Play, Square, History as HistoryIcon, Wallet } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/session")({
  component: SessionPage,
});

function SessionPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: openSession, isLoading } = useOpenSession();
  const [opening, setOpening] = useState<Record<string, string>>({});
  const [closing, setClosing] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const { data: balances = [] } = useQuery({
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

  // Pre-fill closing fields with opening when session exists
  useEffect(() => {
    if (!balances.length) return;
    const init: Record<string, string> = {};
    PROVIDERS.forEach((p) => {
      const op = balances.find((b) => b.kind === "opening" && b.provider === p.v);
      init[p.v] = op ? String(op.amount) : "";
    });
    setClosing((c) => (Object.keys(c).length === 0 ? init : c));
  }, [balances]);

  const onOpenShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    try {
      const { data: sess, error: e1 } = await supabase
        .from("business_sessions")
        .insert({ user_id: user.id, status: "open" })
        .select()
        .single();
      if (e1) throw e1;
      const rows = PROVIDERS.map((p) => ({
        user_id: user.id,
        session_id: sess.id,
        kind: "opening",
        provider: p.v,
        amount: Number(opening[p.v] || 0),
      }));
      const { error: e2 } = await supabase.from("session_balances").insert(rows);
      if (e2) throw e2;
      toast.success("দোকান চালু হয়েছে");
      qc.invalidateQueries();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setSubmitting(false);
    }
  };

  const onCloseShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !openSession) return;
    setSubmitting(true);
    try {
      const rows = PROVIDERS.map((p) => ({
        user_id: user.id,
        session_id: openSession.id,
        kind: "closing",
        provider: p.v,
        amount: Number(closing[p.v] || 0),
      }));
      // upsert closing rows
      const { error: e1 } = await supabase
        .from("session_balances")
        .upsert(rows, { onConflict: "session_id,kind,provider" });
      if (e1) throw e1;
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
    return <div className="flex justify-center pt-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  // No open session — show opening form
  if (!openSession) {
    const totalOpening = PROVIDERS.reduce((s, p) => s + Number(opening[p.v] || 0), 0);
    return (
      <div className="px-4 pt-6 space-y-4 pb-4">
        <header>
          <h1 className="text-2xl font-bold">দোকান চালু করুন</h1>
          <p className="text-sm text-muted-foreground">শুরুতে কোন মাধ্যমে কত টাকা আছে লিখুন</p>
        </header>

        <form onSubmit={onOpenShop} className="space-y-3">
          {PROVIDERS.map((p) => (
            <Card key={p.v} className="p-3 flex items-center gap-3 shadow-soft">
              <div className={`h-10 w-10 rounded-full ${p.color} flex items-center justify-center text-white font-bold text-xs`}>
                {p.label.slice(0, 2)}
              </div>
              <div className="flex-1">
                <Label className="text-xs">{p.label}</Label>
                <Input
                  type="number" inputMode="decimal" step="0.01" placeholder="0"
                  value={opening[p.v] ?? ""}
                  onChange={(e) => setOpening({ ...opening, [p.v]: e.target.value })}
                  className="mt-1"
                />
              </div>
            </Card>
          ))}

          <Card className="p-4 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
            <p className="text-sm opacity-90">মোট ওপেনিং</p>
            <p className="text-2xl font-bold">৳ {totalOpening.toLocaleString("en-IN")}</p>
          </Card>

          <Button type="submit" disabled={submitting} className="w-full bg-gradient-primary h-12 text-base">
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Play className="h-5 w-5 mr-2" /> দোকান চালু করুন</>}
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

  // Session is open — show closing form
  const totalClosing = PROVIDERS.reduce((s, p) => s + Number(closing[p.v] || 0), 0);
  const totalOpeningNow = balances.filter(b => b.kind === "opening").reduce((s, b) => s + Number(b.amount), 0);

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">দোকান বন্ধ করুন</h1>
          <p className="text-xs text-muted-foreground">
            চালু হয়েছিল: {new Date(openSession.opened_at).toLocaleString("bn-BD")}
          </p>
        </div>
        <Link to="/history">
          <Button size="sm" variant="outline"><HistoryIcon className="h-4 w-4 mr-1" /> ইতিহাস</Button>
        </Link>
      </header>

      <Card className="p-4 shadow-soft">
        <p className="text-xs text-muted-foreground flex items-center gap-1"><Wallet className="h-3 w-3" /> ওপেনিং মোট</p>
        <p className="text-xl font-bold mt-1">৳ {totalOpeningNow.toLocaleString("en-IN")}</p>
      </Card>

      <form onSubmit={onCloseShop} className="space-y-3">
        <p className="text-sm font-semibold text-muted-foreground">এখন কোথায় কত টাকা আছে?</p>
        {PROVIDERS.map((p) => {
          const op = balances.find(b => b.kind === "opening" && b.provider === p.v);
          return (
            <Card key={p.v} className="p-3 flex items-center gap-3 shadow-soft">
              <div className={`h-10 w-10 rounded-full ${p.color} flex items-center justify-center text-white font-bold text-xs`}>
                {p.label.slice(0, 2)}
              </div>
              <div className="flex-1">
                <Label className="text-xs flex justify-between">
                  <span>{p.label}</span>
                  <span className="text-muted-foreground">শুরু: ৳{Number(op?.amount || 0).toFixed(0)}</span>
                </Label>
                <Input
                  type="number" inputMode="decimal" step="0.01" placeholder="0"
                  value={closing[p.v] ?? ""}
                  onChange={(e) => setClosing({ ...closing, [p.v]: e.target.value })}
                  className="mt-1"
                />
              </div>
            </Card>
          );
        })}

        <Card className="p-4 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
          <p className="text-sm opacity-90">মোট ক্লোজিং</p>
          <p className="text-2xl font-bold">৳ {totalClosing.toLocaleString("en-IN")}</p>
          <p className="text-xs opacity-80 mt-1">
            পার্থক্য: ৳ {(totalClosing - totalOpeningNow).toLocaleString("en-IN")}
          </p>
        </Card>

        <Button type="submit" disabled={submitting} variant="destructive" className="w-full h-12 text-base">
          {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Square className="h-5 w-5 mr-2" /> দোকান বন্ধ করুন</>}
        </Button>
      </form>
    </div>
  );
}

function _label(v: string) { return providerLabel(v); }

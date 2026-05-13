import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { PROVIDERS, providerLabel, providerColor } from "@/lib/providers";

export const Route = createFileRoute("/_app/history/$sessionId")({
  component: SessionDetail,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function SessionDetail() {
  const { sessionId } = Route.useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["session-detail", sessionId],
    queryFn: async () => {
      const sess = await supabase.from("business_sessions").select("*").eq("id", sessionId).single();
      const sessDate = sess.data?.session_date;
      const [bals, sales, mb, b2b, cash, quick] = await Promise.all([
        supabase.from("session_balances").select("*").eq("session_id", sessionId),
        supabase.from("sales").select("*").eq("session_id", sessionId).order("sold_at", { ascending: false }),
        supabase.from("mobile_banking_transactions").select("*").eq("session_id", sessionId).order("txn_date", { ascending: false }),
        supabase.from("b2b_transactions").select("*").eq("session_id", sessionId).order("txn_date", { ascending: false }),
        supabase.from("cash_movements").select("*").eq("session_id", sessionId).order("created_at", { ascending: false }),
        sessDate
          ? supabase.from("quick_entries").select("*").eq("entry_date", sessDate).order("created_at", { ascending: false })
          : Promise.resolve({ data: [] as any[] }),
      ]);
      return {
        session: sess.data,
        balances: bals.data ?? [],
        sales: sales.data ?? [],
        mb: mb.data ?? [],
        b2b: b2b.data ?? [],
        cash: cash.data ?? [],
        quick: quick.data ?? [],
      };
    },
  });

  if (isLoading || !data?.session) {
    return <div className="flex justify-center pt-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  const { session, balances, sales, mb, b2b, cash, quick } = data;
  const opening = balances.filter((b) => b.kind === "opening");
  const closing = balances.filter((b) => b.kind === "closing");
  const totalOpening = opening.reduce((s, b) => s + Number(b.amount), 0);
  const totalClosing = closing.reduce((s, b) => s + Number(b.amount), 0);
  const totalSales = sales.reduce((s, x) => s + Number(x.total), 0);
  const totalProfit = sales.reduce((s, x) => s + (Number(x.sell_rate) - Number(x.buy_rate)) * Number(x.qty), 0);
  const mbCommission = mb.reduce((s, x) => s + Number(x.commission || 0), 0);
  const mbVolume = mb.reduce((s, x) => s + Number(x.amount || 0), 0);

  // Sales by payment method
  const salesByMethod = PROVIDERS.map((p) => ({
    ...p,
    total: sales.filter((s) => s.payment_method === p.v).reduce((sum, s) => sum + Number(s.total), 0),
  })).filter((x) => x.total > 0);

  return (
    <div className="px-4 pt-4 space-y-4 pb-4">
      <header className="flex items-center gap-2">
        <Link to="/history"><Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div>
          <h1 className="text-xl font-bold">{new Date(session.session_date).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}</h1>
          <p className="text-xs text-muted-foreground">
            {new Date(session.opened_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}
            {session.closed_at ? ` → ${new Date(session.closed_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}` : " → চলমান"}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">ওপেনিং</p>
          <p className="text-lg font-bold">৳ {fmt(totalOpening)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">ক্লোজিং</p>
          <p className="text-lg font-bold">৳ {fmt(totalClosing)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">মোট বিক্রি</p>
          <p className="text-lg font-bold text-primary">৳ {fmt(totalSales)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">মুনাফা</p>
          <p className="text-lg font-bold text-success">৳ {fmt(totalProfit)}</p>
        </Card>
      </div>

      {/* Per-provider opening/closing */}
      <Card className="p-3">
        <p className="text-sm font-semibold mb-2">মাধ্যম অনুযায়ী ব্যালেন্স</p>
        <div className="space-y-1.5">
          {PROVIDERS.map((p) => {
            const op = Number(opening.find((b) => b.provider === p.v)?.amount || 0);
            const cl = Number(closing.find((b) => b.provider === p.v)?.amount || 0);
            const diff = cl - op;
            if (op === 0 && cl === 0) return null;
            return (
              <div key={p.v} className="flex items-center gap-2 text-sm">
                <div className={`h-6 w-6 rounded-full ${p.color}`} />
                <span className="flex-1">{p.label}</span>
                <span className="text-muted-foreground text-xs">৳{fmt(op)} → ৳{fmt(cl)}</span>
                <span className={`font-semibold ${diff >= 0 ? "text-success" : "text-destructive"}`}>
                  {diff >= 0 ? "+" : ""}{fmt(diff)}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {salesByMethod.length > 0 && (
        <Card className="p-3">
          <p className="text-sm font-semibold mb-2">বিক্রয় (মাধ্যম অনুযায়ী)</p>
          <div className="space-y-1.5">
            {salesByMethod.map((p) => (
              <div key={p.v} className="flex items-center gap-2 text-sm">
                <div className={`h-6 w-6 rounded-full ${p.color}`} />
                <span className="flex-1">{p.label}</span>
                <span className="font-semibold">৳ {fmt(p.total)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {sales.length > 0 && (
        <div>
          <p className="text-sm font-semibold mb-2">বিক্রিত পণ্য ({sales.length})</p>
          <div className="space-y-2">
            {sales.map((s) => (
              <Card key={s.id} className="p-3 flex items-center gap-2 shadow-soft">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{s.product_name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {fmt(Number(s.qty))} × ৳{fmt(Number(s.sell_rate))} • {providerLabel(s.payment_method)} • {new Date(s.sold_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <p className="font-bold">৳ {fmt(Number(s.total))}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {mb.length > 0 && (
        <div>
          <p className="text-sm font-semibold mb-2">মোবাইল ব্যাংকিং ({mb.length}) • কমিশন ৳{fmt(mbCommission)} • লেনদেন ৳{fmt(mbVolume)}</p>
          <div className="space-y-2">
            {mb.map((t) => (
              <Card key={t.id} className="p-3 flex items-center gap-2 shadow-soft">
                <div className={`h-8 w-8 rounded-full ${providerColor(t.provider)}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold">{providerLabel(t.provider)} • {t.type.replace("_", " ")}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{t.customer_number || t.note || "—"}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm">৳ {fmt(Number(t.amount))}</p>
                  {Number(t.commission) > 0 && <p className="text-[10px] text-success">+{fmt(Number(t.commission))}</p>}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {b2b.length > 0 && (
        <div>
          <p className="text-sm font-semibold mb-2">B2B ({b2b.length})</p>
          <div className="space-y-2">
            {b2b.map((t) => (
              <Card key={t.id} className="p-3 flex items-center justify-between shadow-soft">
                <div>
                  <p className="text-sm font-semibold capitalize">{providerLabel(t.provider)} • {t.direction === "received" ? "পেয়েছি" : "পাঠিয়েছি"}</p>
                  <p className="text-[10px] text-muted-foreground">{t.reference || t.note || "—"}</p>
                </div>
                <p className="font-bold">৳ {fmt(Number(t.amount))}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {cash.length > 0 && (
        <div>
          <p className="text-sm font-semibold mb-2">ক্যাশ পরিবর্তন ({cash.length})</p>
          <div className="space-y-2">
            {cash.map((m) => (
              <Card key={m.id} className="p-3 flex items-center justify-between shadow-soft">
                <p className="text-sm">{m.note || (Number(m.amount) >= 0 ? "ক্যাশ এসেছে" : "ক্যাশ গেছে")}</p>
                <p className={`font-bold ${Number(m.amount) >= 0 ? "text-success" : "text-destructive"}`}>
                  {Number(m.amount) >= 0 ? "+" : ""}৳ {fmt(Math.abs(Number(m.amount)))}
                </p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {quick.length > 0 && (
        <div>
          <p className="text-sm font-semibold mb-2">দ্রুত হিসাব ({quick.length})</p>
          <div className="space-y-2">
            {quick.map((q) => {
              const sign = q.kind === "expense" || q.kind === "out" ? "-" : "+";
              return (
                <Card key={q.id} className="p-3 flex items-center justify-between shadow-soft">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{q.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {q.kind} • {providerLabel(q.payment_method)} • {new Date(q.created_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <p className={`font-bold ${sign === "+" ? "text-success" : "text-destructive"}`}>
                    {sign}৳{fmt(Number(q.amount))}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar, ChevronRight, History as HistoryIcon } from "lucide-react";
import { providerLabel } from "@/lib/providers";

export const Route = createFileRoute("/_app/history")({
  component: HistoryPage,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function HistoryPage() {
  const { user } = useAuth();
  const [date, setDate] = useState<string>("");

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ["history-sessions", user?.id, date],
    enabled: !!user,
    queryFn: async () => {
      let q = supabase.from("business_sessions").select("*").order("opened_at", { ascending: false }).limit(60);
      if (date) q = q.eq("session_date", date);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  const { data: quickByDate = [] } = useQuery({
    queryKey: ["history-quick", user?.id, date],
    enabled: !!user,
    queryFn: async () => {
      let q = supabase.from("quick_entries").select("*").order("created_at", { ascending: false }).limit(500);
      if (date) q = q.eq("entry_date", date);
      const { data, error } = await q;
      if (error) throw error;
      // group by entry_date
      const map = new Map<string, { date: string; total: number; count: number; items: any[] }>();
      (data ?? []).forEach((e) => {
        const k = e.entry_date as string;
        if (!map.has(k)) map.set(k, { date: k, total: 0, count: 0, items: [] });
        const g = map.get(k)!;
        const sign = e.kind === "expense" || e.kind === "out" ? -1 : 1;
        g.total += sign * Number(e.amount);
        g.count += 1;
        g.items.push(e);
      });
      const sessionDates = new Set<string>();
      const ses = await supabase.from("business_sessions").select("session_date");
      (ses.data ?? []).forEach((s) => sessionDates.add(s.session_date));
      // only show quick-only dates separately
      return Array.from(map.values())
        .filter((g) => date || !sessionDates.has(g.date))
        .sort((a, b) => (a.date > b.date ? -1 : 1));
    },
  });

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header>
        <h1 className="text-2xl font-bold">দৈনিক হিসাব</h1>
        <p className="text-sm text-muted-foreground">তারিখ দিয়ে খুঁজুন</p>
      </header>

      <Card className="p-3 flex items-center gap-2">
        <Calendar className="h-4 w-4 text-muted-foreground" />
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border-0 p-0 h-auto" />
        {date && <Button size="sm" variant="ghost" onClick={() => setDate("")}>সাফ</Button>}
      </Card>

      {isLoading && <p className="text-center text-muted-foreground py-4">লোড হচ্ছে…</p>}

      {!isLoading && sessions.length === 0 && quickByDate.length === 0 && (
        <Card className="p-8 text-center">
          <HistoryIcon className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
          <p className="text-muted-foreground">কোনো হিসাব নেই</p>
        </Card>
      )}

      <div className="space-y-2">
        {sessions.map((s) => (
          <Link key={s.id} to="/history/$sessionId" params={{ sessionId: s.id }}>
            <Card className="p-3 flex items-center justify-between shadow-soft active:scale-[0.99] transition">
              <div>
                <p className="font-semibold">{new Date(s.session_date).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}</p>
                <p className="text-xs text-muted-foreground">
                  চালু: {new Date(s.opened_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}
                  {s.closed_at && <> • বন্ধ: {new Date(s.closed_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}</>}
                </p>
                <span className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full ${s.status === "open" ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>
                  {s.status === "open" ? "চালু" : "বন্ধ"}
                </span>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Card>
          </Link>
        ))}

        {quickByDate.map((g) => (
          <Card key={g.date} className="p-3 shadow-soft">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="font-semibold">{new Date(g.date).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}</p>
                <p className="text-xs text-muted-foreground">{g.count} টি দ্রুত এন্ট্রি</p>
              </div>
              <p className={`font-bold ${g.total >= 0 ? "text-success" : "text-destructive"}`}>
                {g.total >= 0 ? "+" : ""}৳ {fmt(g.total)}
              </p>
            </div>
            <div className="space-y-1 border-t border-border pt-2">
              {g.items.slice(0, 5).map((e: any) => {
                const sign = e.kind === "expense" || e.kind === "out" ? "-" : "+";
                return (
                  <div key={e.id} className="flex items-center justify-between text-xs">
                    <span className="truncate flex-1">{e.name} <span className="text-muted-foreground">• {providerLabel(e.payment_method)}</span></span>
                    <span className={`font-semibold ${sign === "+" ? "text-success" : "text-destructive"}`}>{sign}৳{fmt(Number(e.amount))}</span>
                  </div>
                );
              })}
              {g.items.length > 5 && <p className="text-[10px] text-muted-foreground">+{g.items.length - 5} টি আরো</p>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

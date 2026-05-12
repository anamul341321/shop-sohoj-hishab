import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar, ChevronRight, History as HistoryIcon } from "lucide-react";
import { PROVIDERS, providerLabel } from "@/lib/providers";

export const Route = createFileRoute("/_app/history")({
  component: HistoryPage,
});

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

      {!isLoading && sessions.length === 0 && (
        <Card className="p-8 text-center">
          <HistoryIcon className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
          <p className="text-muted-foreground">কোনো সেশন নেই</p>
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
      </div>
    </div>
  );
}

const _p = PROVIDERS.length;
const _l = providerLabel("cash");
void _p; void _l;

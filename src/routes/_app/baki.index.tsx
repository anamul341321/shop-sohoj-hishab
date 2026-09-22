import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Search, UserPlus, Users, ChevronRight, FileDown, CheckCircle2, AlertCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { exportBakiReport } from "@/lib/export-baki";

export const Route = createFileRoute("/_app/baki/")({
  head: () => ({
    meta: [
      { title: "বাকির খাতা — সহজ হিসাব" },
      { name: "description", content: "গ্রাহকের বাকি, পরিশোধিত হিসাব, নাম-নম্বর সার্চ ও এক্সপোর্ট এক জায়গায়।" },
      { property: "og:title", content: "বাকির খাতা — সহজ হিসাব" },
      { property: "og:description", content: "গ্রাহকের বাকি, পরিশোধিত হিসাব, নাম-নম্বর সার্চ ও এক্সপোর্ট এক জায়গায়।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BakiPage,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function BakiPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [initAmount, setInitAmount] = useState("");
  const [initNote, setInitNote] = useState("");
  const [view, setView] = useState<"due" | "paid">("due");

  const { data: customers = [] } = useQuery({
    queryKey: ["customers", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: ledger = [] } = useQuery({
    queryKey: ["customer-ledger-all", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("customer_ledger").select("customer_id, kind, amount, created_at");
      if (error) throw error;
      return data;
    },
  });

  const customerStats = useMemo(() => {
    const m = new Map<string, { balance: number; credit: number; paid: number; count: number; lastAt: string | null }>();
    for (const r of ledger as any[]) {
      const sign = r.kind === "credit" ? 1 : -1;
      const prev = m.get(r.customer_id) ?? { balance: 0, credit: 0, paid: 0, count: 0, lastAt: null };
      const amount = Number(r.amount);
      const lastAt = !prev.lastAt || new Date(r.created_at).getTime() > new Date(prev.lastAt).getTime() ? r.created_at : prev.lastAt;
      m.set(r.customer_id, {
        balance: prev.balance + sign * amount,
        credit: prev.credit + (r.kind === "credit" ? amount : 0),
        paid: prev.paid + (r.kind === "payment" ? amount : 0),
        count: prev.count + 1,
        lastAt,
      });
    }
    return m;
  }, [ledger]);

  const totalBaki = useMemo(() => Array.from(customerStats.values()).reduce((s, v) => s + Math.max(0, v.balance), 0), [customerStats]);

  const searched = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((c: any) =>
      c.name?.toLowerCase().includes(needle) || c.phone?.toLowerCase().includes(needle)
    );
  }, [customers, q]);

  const grouped = useMemo(() => {
    const withStats = searched.map((c: any) => {
      const stat = customerStats.get(c.id) ?? { balance: 0, credit: 0, paid: 0, count: 0, lastAt: null };
      return { ...c, stat, isSettled: stat.credit > 0 && stat.balance <= 0 };
    });
    return {
      due: withStats.filter((c: any) => !c.isSettled),
      paid: withStats.filter((c: any) => c.isSettled),
    };
  }, [customerStats, searched]);

  const visibleCustomers = view === "due" ? grouped.due : grouped.paid;

  const onAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    const { data: cust, error } = await supabase.from("customers").insert({
      user_id: user.id,
      name: name.trim(),
      phone: phone.trim() || null,
    }).select().single();
    if (error) return toast.error(error.message);
    const amt = Number(initAmount);
    if (cust && amt > 0) {
      const { error: e2 } = await supabase.from("customer_ledger").insert({
        user_id: user.id,
        customer_id: cust.id,
        kind: "credit",
        amount: amt,
        payment_method: "cash",
        note: initNote.trim() || null,
      });
      if (e2) return toast.error(e2.message);
    }
    toast.success("গ্রাহক যোগ হয়েছে");
    setOpen(false);
    setName("");
    setPhone("");
    setInitAmount("");
    setInitNote("");
    qc.invalidateQueries({ queryKey: ["customers"] });
    qc.invalidateQueries({ queryKey: ["customer-ledger-all"] });
  };

  return (
    <div className="px-4 pt-6 pb-4 space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">বাকির খাতা</h1>
          <p className="text-xs text-muted-foreground">গ্রাহকের বাকি ও পরিশোধ</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                await exportBakiReport();
              } catch (e: any) {
                toast.error(e.message ?? "এক্সপোর্ট ব্যর্থ");
              }
            }}
          >
            <FileDown className="h-4 w-4 mr-1" /> এক্সপোর্ট
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="bg-gradient-primary"><UserPlus className="h-4 w-4 mr-1" /> নতুন</Button>
            </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>নতুন গ্রাহক</DialogTitle></DialogHeader>
            <form onSubmit={onAdd} className="space-y-3">
              <div>
                <Label>নাম *</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              </div>
              <div>
                <Label>মোবাইল নম্বর</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="017XXXXXXXX" />
              </div>
              <div>
                <Label>বাকির পরিমাণ (ঐচ্ছিক)</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={initAmount}
                  onChange={(e) => setInitAmount(e.target.value)}
                  placeholder="০"
                  className="h-11 text-lg font-bold"
                />
              </div>
              <div>
                <Label>মন্তব্য (ঐচ্ছিক)</Label>
                <Input value={initNote} onChange={(e) => setInitNote(e.target.value)} placeholder="যেমন: মিনিট কার্ড" />
              </div>
              <Button type="submit" className="w-full bg-gradient-primary">সংরক্ষণ</Button>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </header>

      <Card className="overflow-hidden border-0 bg-gradient-primary text-primary-foreground shadow-glow">
        <div className="p-5">
          <p className="text-xs opacity-90">মোট বাকি (পাওনা)</p>
          <p className="mt-1 text-3xl font-bold">৳ {fmt(totalBaki)}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-card/20 p-2">
              <p className="opacity-80">বাকি আছে</p>
              <p className="text-lg font-bold">{grouped.due.length} জন</p>
            </div>
            <div className="rounded-lg bg-card/20 p-2">
              <p className="opacity-80">পরিশোধিত</p>
              <p className="text-lg font-bold">{grouped.paid.length} জন</p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
        <Button
          type="button"
          variant={view === "due" ? "default" : "ghost"}
          onClick={() => setView("due")}
          className={view === "due" ? "bg-gradient-primary shadow-soft" : "text-muted-foreground"}
        >
          <AlertCircle className="mr-1 h-4 w-4" /> বাকি আছে
        </Button>
        <Button
          type="button"
          variant={view === "paid" ? "default" : "ghost"}
          onClick={() => setView("paid")}
          className={view === "paid" ? "bg-gradient-success shadow-soft" : "text-muted-foreground"}
        >
          <CheckCircle2 className="mr-1 h-4 w-4" /> পরিশোধিত
        </Button>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="নাম বা নম্বর দিয়ে খুঁজুন"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9 h-11"
        />
      </div>

      {visibleCustomers.length === 0 ? (
        <Card className="p-8 text-center">
          <Users className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-sm text-muted-foreground">{view === "paid" ? "পরিশোধিত গ্রাহক নেই" : "বাকি থাকা গ্রাহক নেই"}</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleCustomers.map((c: any) => {
            const bal = c.stat.balance;
            const lastAt = c.stat.lastAt ? new Date(c.stat.lastAt).toLocaleDateString("bn-BD", { day: "numeric", month: "short" }) : "নতুন";
            return (
              <Link
                key={c.id}
                to="/baki/$customerId"
                params={{ customerId: c.id }}
                className="block"
              >
                <Card className="overflow-hidden border-border/70 bg-gradient-card shadow-card active:scale-[0.99] transition">
                  <div className="flex items-center gap-3 p-3">
                  <div className="relative h-14 w-14 rounded-full overflow-hidden bg-gradient-primary text-primary-foreground flex items-center justify-center text-lg font-bold shrink-0 ring-2 ring-primary/25">
                    {c.photo_url ? (
                      <img src={c.photo_url} alt={c.name} className="h-full w-full object-cover" />
                    ) : (
                      c.name?.[0]?.toUpperCase() ?? "?"
                    )}
                    {c.isSettled && (
                      <span className="absolute bottom-0 right-0 rounded-full bg-success p-0.5 text-success-foreground">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm truncate">{c.name}</p>
                      {c.isSettled && <span className="shrink-0 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">পরিশোধিত</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                      {c.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {c.phone}</span>}
                      <span>{c.stat.count} হিসাব</span>
                      <span>{lastAt}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    {bal > 0 ? (
                      <p className="text-lg font-bold text-destructive">৳ {fmt(bal)}</p>
                    ) : bal < 0 ? (
                      <p className="text-lg font-bold text-success">+৳ {fmt(-bal)}</p>
                    ) : (
                      <span className="text-[10px] font-semibold bg-success/15 text-success px-2 py-0.5 rounded-full">পরিশোধিত</span>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-0.5">{bal > 0 ? "বাকি" : bal < 0 ? "অগ্রিম" : "শেষ"}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className={`h-1 ${c.isSettled ? "bg-success" : "bg-destructive"}`} />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

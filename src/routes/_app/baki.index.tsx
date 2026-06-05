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
import { Plus, Search, UserPlus, Users, ChevronRight, FileDown } from "lucide-react";
import { toast } from "sonner";
import { exportBakiReport } from "@/lib/export-baki";

export const Route = createFileRoute("/_app/baki/")({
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
      const { data, error } = await supabase.from("customer_ledger").select("customer_id, kind, amount");
      if (error) throw error;
      return data;
    },
  });

  const balances = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of ledger as any[]) {
      const sign = r.kind === "credit" ? 1 : -1;
      m.set(r.customer_id, (m.get(r.customer_id) ?? 0) + sign * Number(r.amount));
    }
    return m;
  }, [ledger]);

  const totalBaki = useMemo(() => Array.from(balances.values()).reduce((s, v) => s + Math.max(0, v), 0), [balances]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((c: any) =>
      c.name?.toLowerCase().includes(needle) || c.phone?.toLowerCase().includes(needle)
    );
  }, [customers, q]);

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

      <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
        <p className="text-xs opacity-90">মোট বাকি (পাওনা)</p>
        <p className="text-3xl font-bold mt-1">৳ {fmt(totalBaki)}</p>
        <p className="text-xs opacity-80 mt-1">{customers.length} জন গ্রাহক</p>
      </Card>

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="নাম বা নম্বর দিয়ে খুঁজুন"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9 h-11"
        />
      </div>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <Users className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-sm text-muted-foreground">কোনো গ্রাহক নেই</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((c: any) => {
            const bal = balances.get(c.id) ?? 0;
            return (
              <Link
                key={c.id}
                to="/baki/$customerId"
                params={{ customerId: c.id }}
                className="block"
              >
                <Card className="p-3 flex items-center gap-3 shadow-soft active:scale-[0.99] transition">
                  <div className="h-11 w-11 rounded-full overflow-hidden bg-gradient-primary text-primary-foreground flex items-center justify-center font-bold shrink-0">
                    {c.photo_url ? (
                      <img src={c.photo_url} alt={c.name} className="h-full w-full object-cover" />
                    ) : (
                      c.name?.[0]?.toUpperCase() ?? "?"
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">{c.name}</p>
                    {c.phone && <p className="text-[11px] text-muted-foreground">{c.phone}</p>}
                  </div>
                  <div className="text-right">
                    {bal > 0 ? (
                      <p className="font-bold text-destructive">৳ {fmt(bal)}</p>
                    ) : bal < 0 ? (
                      <p className="font-bold text-success">+৳ {fmt(-bal)}</p>
                    ) : (
                      <span className="text-[10px] font-semibold bg-success/15 text-success px-2 py-0.5 rounded-full">পরিশোধিত</span>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-0.5">বাকি</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

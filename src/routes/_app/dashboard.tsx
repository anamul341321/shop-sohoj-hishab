import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, ArrowDownCircle, ArrowUpCircle, Wallet, LogOut, TrendingUp, Plus, Store, Square, ShoppingCart, ScanLine, History, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { PROVIDERS, providerLabel } from "@/lib/providers";
import { FullExportCard } from "@/components/FullExportCard";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function Dashboard() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();

  const { data } = useQuery({
    queryKey: ["dashboard", user?.id, session?.id],
    enabled: !!user,
    queryFn: async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const iso = today.toISOString();

      const sessId = session?.id;
      const baseSales = sessId
        ? supabase.from("sales").select("*").eq("session_id", sessId)
        : supabase.from("sales").select("*").gte("sold_at", iso);
      const baseMb = sessId
        ? supabase.from("mobile_banking_transactions").select("type,amount,commission,provider").eq("session_id", sessId)
        : supabase.from("mobile_banking_transactions").select("type,amount,commission,provider").gte("txn_date", iso);
      const baseB2b = sessId
        ? supabase.from("b2b_transactions").select("direction,amount,status").eq("session_id", sessId)
        : supabase.from("b2b_transactions").select("direction,amount,status").gte("txn_date", iso);

      const [products, balances, sales, mb, b2b, accBal] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }),
        sessId ? supabase.from("session_balances").select("*").eq("session_id", sessId).eq("kind", "opening") : Promise.resolve({ data: [] as any[] }),
        baseSales,
        baseMb,
        baseB2b,
        supabase.from("account_balances").select("amount,label,account_key").order("sort_order", { ascending: true }),
      ]);
      const accountsTotal = (accBal.data ?? []).reduce((s: number, r: any) => s + Number(r.amount), 0);
      const accounts = accBal.data ?? [];

      const openingTotal = (balances.data ?? []).reduce((s, r) => s + Number(r.amount), 0);
      const salesTotal = (sales.data ?? []).reduce((s, r) => s + Number(r.total), 0);
      const profit = (sales.data ?? []).reduce((s, r) => s + (Number(r.sell_rate) - Number(r.buy_rate)) * Number(r.qty), 0);
      const mbCommission = (mb.data ?? []).reduce((s, r) => s + Number(r.commission || 0), 0);
      const mbVolume = (mb.data ?? []).reduce((s, r) => s + Number(r.amount || 0), 0);
      const b2bRecv = (b2b.data ?? []).filter(r => r.direction === "received" && r.status === "completed").reduce((s, r) => s + Number(r.amount), 0);
      const b2bSent = (b2b.data ?? []).filter(r => r.direction === "sent" && r.status === "completed").reduce((s, r) => s + Number(r.amount), 0);

      // Per-provider sales
      const salesByProvider: Record<string, number> = {};
      (sales.data ?? []).forEach((s: any) => {
        salesByProvider[s.payment_method] = (salesByProvider[s.payment_method] || 0) + Number(s.total);
      });

      return {
        productCount: products.count ?? 0,
        openingTotal, salesTotal, profit,
        mbCommission, mbVolume,
        b2bNet: b2bRecv - b2bSent,
        salesByProvider,
        salesCount: sales.data?.length ?? 0,
        accountsTotal,
        accounts,
      };
    },
  });

  const onLogout = async () => {
    await supabase.auth.signOut();
    toast.success("লগ আউট হয়েছে");
  };

  return (
    <div className="px-4 pt-6 space-y-5 pb-4">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">স্বাগতম,</p>
          <h1 className="text-2xl font-bold">{user?.user_metadata?.business_name || user?.user_metadata?.full_name || "ব্যবসায়ী"}</h1>
        </div>
        <Button size="icon" variant="ghost" onClick={onLogout}>
          <LogOut className="h-5 w-5" />
        </Button>
      </header>

      {/* Session status */}
      {!session ? (
        <Card className="p-5 border-2 border-dashed border-primary/40">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-full bg-gradient-primary flex items-center justify-center shadow-glow shrink-0">
              <Store className="h-6 w-6 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <p className="font-bold">দোকান এখনো চালু হয়নি</p>
              <p className="text-xs text-muted-foreground mt-0.5">ওপেনিং ব্যালেন্স দিয়ে দোকান চালু করুন</p>
              <Link to="/session">
                <Button size="sm" className="mt-3 bg-gradient-primary">দোকান চালু করুন</Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs opacity-90"><Store className="h-3.5 w-3.5" /> চলমান সেশন</div>
              <p className="text-sm opacity-90 mt-1">ওপেনিং</p>
              <p className="text-3xl font-bold">৳ {fmt(data?.openingTotal ?? 0)}</p>
              <p className="text-xs opacity-80 mt-1">শুরু: {new Date(session.opened_at).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })}</p>
            </div>
            <Link to="/session">
              <Button size="sm" variant="secondary" className="text-xs">
                <Square className="h-3.5 w-3.5 mr-1" /> বন্ধ
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* My balances summary */}
      <Link to="/balances" className="block">
        <Card className="p-4 shadow-card border-2 border-primary/30 active:scale-[0.99] transition">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-primary" />
              <p className="font-bold">আমার ব্যালেন্স</p>
            </div>
            <p className="text-2xl font-bold text-primary">৳ {fmt(data?.accountsTotal ?? 0)}</p>
          </div>
          {data?.accounts && data.accounts.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2">
              {data.accounts.slice(0, 6).map((a: any) => (
                <div key={a.account_key} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground truncate pr-2">{a.label}</span>
                  <span className="font-semibold">৳{fmt(Number(a.amount))}</span>
                </div>
              ))}
              {data.accounts.length > 6 && (
                <p className="text-[10px] text-muted-foreground col-span-2">+{data.accounts.length - 6} টি আরো</p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">কোথায় কত আছে এক জায়গায় লিখে রাখুন — চাপ দিন</p>
          )}
        </Card>
      </Link>

      {/* Today / session summary */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShoppingCart className="h-4 w-4 text-primary" /> বিক্রি</div>
          <p className="mt-1 text-xl font-bold text-primary">৳ {fmt(data?.salesTotal ?? 0)}</p>
          <p className="text-[10px] text-muted-foreground">{data?.salesCount ?? 0} টি পণ্য</p>
        </Card>
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><TrendingUp className="h-4 w-4 text-success" /> মুনাফা</div>
          <p className="mt-1 text-xl font-bold text-success">৳ {fmt(data?.profit ?? 0)}</p>
        </Card>
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">কমিশন</div>
          <p className="mt-1 text-xl font-bold">৳ {fmt(data?.mbCommission ?? 0)}</p>
          <p className="text-[10px] text-muted-foreground">লেনদেন ৳{fmt(data?.mbVolume ?? 0)}</p>
        </Card>
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">B2B Net</div>
          <p className={`mt-1 text-xl font-bold ${(data?.b2bNet ?? 0) >= 0 ? 'text-success' : 'text-destructive'}`}>৳ {fmt(data?.b2bNet ?? 0)}</p>
        </Card>
      </div>

      {/* Sales by provider */}
      {data && Object.keys(data.salesByProvider).length > 0 && (
        <Card className="p-4">
          <p className="text-sm font-semibold mb-2">বিক্রয় (মাধ্যম)</p>
          <div className="space-y-1.5">
            {PROVIDERS.filter(p => data.salesByProvider[p.v]).map(p => (
              <div key={p.v} className="flex items-center gap-2 text-sm">
                <div className={`h-5 w-5 rounded-full ${p.color}`} />
                <span className="flex-1">{p.label}</span>
                <span className="font-semibold">৳ {fmt(data.salesByProvider[p.v])}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <FullExportCard businessName={user?.user_metadata?.business_name || user?.user_metadata?.full_name} />

      <div>
        <h2 className="text-sm font-semibold mb-2 text-muted-foreground">দ্রুত কাজ</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link to="/stock-buy" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98] border-2 border-primary/40">
              <ShoppingBag className="h-7 w-7 text-primary mb-2" />
              <p className="font-semibold text-sm">স্টক কেনা</p>
              <p className="text-xs text-muted-foreground">কার্ড / ব্যালেন্স লোড</p>
            </Card>
          </Link>
          <Link to="/scan" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98]">
              <ScanLine className="h-7 w-7 text-primary mb-2" />
              <p className="font-semibold text-sm">পণ্য স্ক্যান</p>
              <p className="text-xs text-muted-foreground">ক্যামেরা দিয়ে দাম দেখুন</p>
            </Card>
          </Link>
          <Link to="/banking" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98]">
              <ArrowDownCircle className="h-7 w-7 text-success mb-2" />
              <p className="font-semibold text-sm">Cash In / Out</p>
              <p className="text-xs text-muted-foreground">bKash, Nagad, Rocket</p>
            </Card>
          </Link>
          <Link to="/b2b" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98]">
              <ArrowUpCircle className="h-7 w-7 text-warning mb-2" />
              <p className="font-semibold text-sm">B2B</p>
              <p className="text-xs text-muted-foreground">পাঠানো / পাওয়া</p>
            </Card>
          </Link>
          <Link to="/cash" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98]">
              <Wallet className="h-7 w-7 text-emerald-500 mb-2" />
              <p className="font-semibold text-sm">ক্যাশ অ্যাডজাস্ট</p>
              <p className="text-xs text-muted-foreground">ম্যানুয়াল লেনদেন</p>
            </Card>
          </Link>
          <Link to="/products/add" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98]">
              <Plus className="h-7 w-7 text-primary mb-2" />
              <p className="font-semibold text-sm">নতুন পণ্য</p>
              <p className="text-xs text-muted-foreground">ছবি সহ যোগ করুন</p>
            </Card>
          </Link>
          <Link to="/history" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card active:scale-[0.98]">
              <History className="h-7 w-7 text-muted-foreground mb-2" />
              <p className="font-semibold text-sm">পুরনো হিসাব</p>
              <p className="text-xs text-muted-foreground">তারিখ দিয়ে খুঁজুন</p>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}

const _kept = providerLabel("cash"); void _kept;

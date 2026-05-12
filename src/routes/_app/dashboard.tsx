import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, ArrowDownCircle, ArrowUpCircle, Wallet, LogOut, TrendingUp, Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function Dashboard() {
  const { user } = useAuth();

  const { data } = useQuery({
    queryKey: ["dashboard", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const today = new Date(); today.setHours(0,0,0,0);
      const iso = today.toISOString();

      const [products, mb, mbToday, b2b, cash] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }),
        supabase.from("mobile_banking_transactions").select("type,amount,commission"),
        supabase.from("mobile_banking_transactions").select("type,amount,commission").gte("txn_date", iso),
        supabase.from("b2b_transactions").select("direction,amount,status"),
        supabase.from("cash_movements").select("amount"),
      ]);

      const todayCommission = (mbToday.data ?? []).reduce((s,r)=> s + Number(r.commission || 0), 0);
      const todayVolume = (mbToday.data ?? []).reduce((s,r)=> s + Number(r.amount || 0), 0);
      const totalCashIn = (mb.data ?? []).filter(r=>r.type==='cash_in').reduce((s,r)=>s+Number(r.amount),0);
      const totalCashOut = (mb.data ?? []).filter(r=>r.type==='cash_out').reduce((s,r)=>s+Number(r.amount),0);
      const b2bSent = (b2b.data ?? []).filter(r=>r.direction==='sent' && r.status==='completed').reduce((s,r)=>s+Number(r.amount),0);
      const b2bRecv = (b2b.data ?? []).filter(r=>r.direction==='received' && r.status==='completed').reduce((s,r)=>s+Number(r.amount),0);
      const cashTotal = (cash.data ?? []).reduce((s,r)=>s+Number(r.amount),0);

      // Cash on hand: manual movements + (cash_in received from customer reduces cash, cash_out gives cash). 
      // For agent: cash_in = customer gives cash, agent's bkash balance goes down, cash goes UP.
      // cash_out = customer receives cash, cash goes DOWN.
      const cashOnHand = cashTotal + totalCashIn - totalCashOut;

      return {
        productCount: products.count ?? 0,
        todayCommission, todayVolume,
        cashOnHand,
        b2bNet: b2bRecv - b2bSent,
      };
    },
  });

  const onLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Logout sompurno");
  };

  return (
    <div className="px-4 pt-6 space-y-5">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">Sagotom,</p>
          <h1 className="text-2xl font-bold">{user?.user_metadata?.business_name || user?.user_metadata?.full_name || "Bebsai"}</h1>
        </div>
        <Button size="icon" variant="ghost" onClick={onLogout}>
          <LogOut className="h-5 w-5" />
        </Button>
      </header>

      <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
        <div className="flex items-center gap-2 text-sm opacity-90">
          <Wallet className="h-4 w-4" /> Hate cash
        </div>
        <p className="mt-1 text-3xl font-bold">৳ {fmt(data?.cashOnHand ?? 0)}</p>
        <div className="mt-3 flex gap-2">
          <Link to="/cash" className="text-xs bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-full">Detail</Link>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><TrendingUp className="h-4 w-4 text-success" /> Aajker commission</div>
          <p className="mt-1 text-xl font-bold text-success">৳ {fmt(data?.todayCommission ?? 0)}</p>
        </Card>
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">Aajker lenden</div>
          <p className="mt-1 text-xl font-bold">৳ {fmt(data?.todayVolume ?? 0)}</p>
        </Card>
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Package className="h-4 w-4" /> Product</div>
          <p className="mt-1 text-xl font-bold">{data?.productCount ?? 0}</p>
        </Card>
        <Card className="p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">B2B Net</div>
          <p className={`mt-1 text-xl font-bold ${(data?.b2bNet ?? 0) >= 0 ? 'text-success' : 'text-destructive'}`}>৳ {fmt(data?.b2bNet ?? 0)}</p>
        </Card>
      </div>

      <div>
        <h2 className="text-sm font-semibold mb-2 text-muted-foreground">Druto kaaj</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link to="/banking" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card transition-shadow active:scale-[0.98]">
              <ArrowDownCircle className="h-7 w-7 text-success mb-2" />
              <p className="font-semibold text-sm">Cash In / Out</p>
              <p className="text-xs text-muted-foreground">bKash, Nagad, Rocket</p>
            </Card>
          </Link>
          <Link to="/b2b" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card transition-shadow active:scale-[0.98]">
              <ArrowUpCircle className="h-7 w-7 text-primary mb-2" />
              <p className="font-semibold text-sm">B2B</p>
              <p className="text-xs text-muted-foreground">Send / Receive log</p>
            </Card>
          </Link>
          <Link to="/products/add" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card transition-shadow active:scale-[0.98]">
              <Plus className="h-7 w-7 text-primary mb-2" />
              <p className="font-semibold text-sm">Notun Product</p>
              <p className="text-xs text-muted-foreground">Photo soho add korun</p>
            </Card>
          </Link>
          <Link to="/scan" className="block">
            <Card className="p-4 shadow-soft hover:shadow-card transition-shadow active:scale-[0.98]">
              <Package className="h-7 w-7 text-warning mb-2" />
              <p className="font-semibold text-sm">Product Scan</p>
              <p className="text-xs text-muted-foreground">Photo diye dam dekhun</p>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}

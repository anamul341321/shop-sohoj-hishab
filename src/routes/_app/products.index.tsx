import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Package, Layers } from "lucide-react";
import { useState } from "react";
import { categoryEmoji } from "@/lib/categories";
import { TELCOS } from "@/lib/telco";
import { cn } from "@/lib/utils";

function detectTelco(name: string) {
  const lower = name.toLowerCase();
  return TELCOS.find((t) => lower.includes(t.label.toLowerCase()) || lower.includes(t.short.toLowerCase()));
}

export const Route = createFileRoute("/_app/products/")({
  component: ProductsList,
});

const RECHARGE_CATS = new Set(["recharge", "flexiload", "card"]);

function ProductsList() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"recharge" | "shop">("shop");

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const filtered = products.filter((p) => {
    const inRecharge = RECHARGE_CATS.has(p.category ?? "general");
    if (tab === "recharge" && !inRecharge) return false;
    if (tab === "shop" && inRecharge) return false;
    return p.name.toLowerCase().includes(q.toLowerCase());
  });

  const rechargeCount = products.filter(p => RECHARGE_CATS.has(p.category ?? "general")).length;
  const shopCount = products.length - rechargeCount;

  return (
    <div className="px-4 pt-6 pb-4 space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">পণ্য / স্টক</h1>
        <div className="flex gap-2">
          <Link to="/products/bulk-add">
            <Button size="sm" variant="outline"><Layers className="h-4 w-4 mr-1" /> একসাথে</Button>
          </Link>
          <Link to="/products/add">
            <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> নতুন</Button>
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 p-1 bg-muted rounded-xl">
        <button
          onClick={() => setTab("shop")}
          className={cn(
            "py-2.5 rounded-lg text-sm font-semibold transition",
            tab === "shop" ? "bg-card shadow-soft text-foreground" : "text-muted-foreground"
          )}
        >
          🛒 দোকানের পণ্য <span className="ml-1 text-xs opacity-70">({shopCount})</span>
        </button>
        <button
          onClick={() => setTab("recharge")}
          className={cn(
            "py-2.5 rounded-lg text-sm font-semibold transition",
            tab === "recharge" ? "bg-card shadow-soft text-foreground" : "text-muted-foreground"
          )}
        >
          📱 রিচার্জ / কার্ড <span className="ml-1 text-xs opacity-70">({rechargeCount})</span>
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="পণ্য খুঁজুন..." className="pl-9" />
      </div>

      {isLoading && <p className="text-sm text-muted-foreground text-center py-8">Loading...</p>}

      {!isLoading && filtered.length === 0 && (
        <Card className="p-8 text-center space-y-3">
          <Package className="h-12 w-12 mx-auto text-muted-foreground" />
          <p className="text-muted-foreground">
            {tab === "recharge" ? "রিচার্জ / কার্ড স্টক নেই" : "দোকানে কোনো পণ্য যোগ করা হয়নি"}
          </p>
          <div className="flex gap-2 justify-center flex-wrap">
            <Link to="/products/add">
              <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> একটি যোগ করুন</Button>
            </Link>
            <Link to="/products/bulk-add">
              <Button size="sm" variant="outline"><Layers className="h-4 w-4 mr-1" /> অনেকগুলো একসাথে</Button>
            </Link>
          </div>
        </Card>
      )}

      <div className="space-y-3">
        {filtered.map((p) => {
          const telco = detectTelco(p.name);
          return (
          <Link key={p.id} to="/products/$id" params={{ id: p.id }}>
            <Card className="p-3 flex gap-3 items-center shadow-soft active:scale-[0.99] transition">
              {p.image_url ? (
                <img src={p.image_url} alt={p.name} className="h-16 w-16 rounded-lg object-cover bg-muted" />
              ) : telco ? (
                <div className={cn("h-16 w-16 rounded-lg flex items-center justify-center font-extrabold text-sm shadow-md", telco.color, telco.textColor)}>
                  {telco.short}
                </div>
              ) : (
                <div className="h-16 w-16 rounded-lg bg-muted flex items-center justify-center text-2xl">
                  {categoryEmoji(p.category)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{p.name}</p>
                <p className="text-xs text-muted-foreground">স্টক: {p.stock} • {categoryEmoji(p.category)}</p>
                <p className="text-base font-bold text-primary mt-0.5">৳ {Number(p.sell_rate).toFixed(2)}</p>
              </div>
            </Card>
          </Link>
        );})}
      </div>
    </div>
  );
}

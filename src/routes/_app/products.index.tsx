import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Package } from "lucide-react";
import { useState } from "react";
import { CATEGORIES, categoryEmoji } from "@/lib/categories";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/products/")({
  component: ProductsList,
});

function ProductsList() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");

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
    if (cat !== "all" && (p.category ?? "general") !== cat) return false;
    return p.name.toLowerCase().includes(q.toLowerCase());
  });

  return (
    <div className="px-4 pt-6 space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">পণ্য / স্টক</h1>
        <Link to="/products/add">
          <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> নতুন</Button>
        </Link>
      </header>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="পণ্য খুঁজুন..." className="pl-9" />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <button
          onClick={() => setCat("all")}
          className={cn(
            "shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition",
            cat === "all" ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground"
          )}
        >সব</button>
        {CATEGORIES.map(c => (
          <button
            key={c.v}
            onClick={() => setCat(c.v)}
            className={cn(
              "shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition",
              cat === c.v ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground"
            )}
          >
            <span className="mr-1">{c.emoji}</span>{c.label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground text-center py-8">Loading...</p>}

      {!isLoading && filtered.length === 0 && (
        <Card className="p-8 text-center space-y-3">
          <Package className="h-12 w-12 mx-auto text-muted-foreground" />
          <p className="text-muted-foreground">কোনো পণ্য নেই। নতুন যোগ করুন!</p>
          <Link to="/products/add">
            <Button className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> পণ্য যোগ করুন</Button>
          </Link>
        </Card>
      )}

      <div className="space-y-3">
        {filtered.map((p) => (
          <Link key={p.id} to="/products/$id" params={{ id: p.id }}>
            <Card className="p-3 flex gap-3 items-center shadow-soft active:scale-[0.99] transition">
              {p.image_url ? (
                <img src={p.image_url} alt={p.name} className="h-16 w-16 rounded-lg object-cover bg-muted" />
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
        ))}
      </div>
    </div>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CATEGORIES } from "@/lib/categories";

export const Route = createFileRoute("/_app/products/bulk-add")({
  component: BulkAdd,
});

type Row = { name: string; category: string; buy: string; sell: string; stock: string };
const empty = (): Row => ({ name: "", category: "general", buy: "", sell: "", stock: "0" });

function BulkAdd() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([empty(), empty(), empty()]);
  const [busy, setBusy] = useState(false);

  const setRow = (i: number, patch: Partial<Row>) =>
    setRows((cur) => cur.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const del = (i: number) => setRows((cur) => cur.filter((_, idx) => idx !== i));
  const add = () => setRows((cur) => [...cur, empty()]);

  const validCount = rows.filter((r) => r.name.trim() && r.sell).length;

  const onSave = async () => {
    if (!user) return;
    const valid = rows.filter((r) => r.name.trim() && r.sell);
    if (valid.length === 0) { toast.error("অন্তত একটি পণ্যের নাম ও বিক্রি দাম দিন"); return; }
    setBusy(true);
    try {
      const payload = valid.map((r) => ({
        user_id: user.id,
        name: r.name.trim(),
        category: r.category,
        buy_rate: Number(r.buy || 0),
        sell_rate: Number(r.sell || 0),
        stock: Number(r.stock || 0),
      }));
      const { error } = await supabase.from("products").insert(payload);
      if (error) throw error;
      toast.success(`${valid.length} টি পণ্য যোগ হয়েছে!`);
      navigate({ to: "/products" });
    } catch (err: any) {
      toast.error(err.message || "ভুল হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 pt-6 pb-24 space-y-4">
      <header className="flex items-center gap-2">
        <Link to="/products"><Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div>
          <h1 className="text-xl font-bold">একসাথে অনেক পণ্য</h1>
          <p className="text-xs text-muted-foreground">দোকানের সব মাল একবারে লিখে ফেলুন</p>
        </div>
      </header>

      <div className="space-y-3">
        {rows.map((r, i) => (
          <Card key={i} className="p-3 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground w-6">#{i + 1}</span>
              <Input
                placeholder="পণ্যের নাম (যেমন: সাবান, বিস্কুট)"
                value={r.name}
                onChange={(e) => setRow(i, { name: e.target.value })}
                className="flex-1"
              />
              <Button size="icon" variant="ghost" onClick={() => del(i)} className="text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">কেনা দাম</Label>
                <Input type="number" step="0.01" value={r.buy} onChange={(e) => setRow(i, { buy: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">বিক্রি দাম *</Label>
                <Input type="number" step="0.01" value={r.sell} onChange={(e) => setRow(i, { sell: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">স্টক</Label>
                <Input type="number" value={r.stock} onChange={(e) => setRow(i, { stock: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">ধরন</Label>
                <Select value={r.category} onValueChange={(v) => setRow(i, { category: v })}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c.v} value={c.v}>{c.emoji} {c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Button variant="outline" className="w-full" onClick={add}>
        <Plus className="h-4 w-4 mr-1" /> আরেকটি সারি
      </Button>

      <Button onClick={onSave} disabled={busy} className="w-full bg-gradient-primary h-12">
        {busy ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Save হচ্ছে...</> : `${validCount} টি Save করুন`}
      </Button>
    </div>
  );
}

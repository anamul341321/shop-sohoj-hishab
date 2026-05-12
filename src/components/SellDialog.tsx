import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROVIDERS } from "@/lib/providers";
import { ShoppingCart, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Product = {
  id: string;
  name: string;
  buy_rate: number;
  sell_rate: number;
  stock?: number;
};

export function SellDialog({ product, trigger, onSold }: { product: Product; trigger?: React.ReactNode; onSold?: () => void }) {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState("1");
  const [rate, setRate] = useState(String(product.sell_rate));
  const [payment, setPayment] = useState("cash");
  const [busy, setBusy] = useState(false);

  const total = Number(qty || 0) * Number(rate || 0);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("sales").insert({
        user_id: user.id,
        session_id: session?.id ?? null,
        product_id: product.id,
        product_name: product.name,
        qty: Number(qty),
        sell_rate: Number(rate),
        buy_rate: Number(product.buy_rate),
        total,
        payment_method: payment,
      });
      if (error) throw error;
      // reduce stock
      if (typeof product.stock === "number") {
        await supabase.from("products").update({ stock: Math.max(0, product.stock - Number(qty)) }).eq("id", product.id);
      }
      toast.success(`৳${total.toFixed(0)} বিক্রি সংরক্ষিত`);
      setOpen(false);
      setQty("1");
      qc.invalidateQueries();
      onSold?.();
    } catch (err: any) {
      toast.error(err.message || "সমস্যা হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button className="bg-gradient-primary"><ShoppingCart className="h-4 w-4 mr-1" /> বিক্রি করুন</Button>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{product.name} — বিক্রি</DialogTitle></DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>পরিমাণ</Label>
              <Input type="number" inputMode="decimal" step="0.01" required value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div>
              <Label>একক মূল্য</Label>
              <Input type="number" inputMode="decimal" step="0.01" required value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>টাকা পেলেন কোথায়?</Label>
            <Select value={payment} onValueChange={setPayment}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => <SelectItem key={p.v} value={p.v}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="bg-gradient-primary text-primary-foreground rounded-lg p-3">
            <p className="text-xs opacity-90">মোট</p>
            <p className="text-2xl font-bold">৳ {total.toFixed(2)}</p>
          </div>
          <Button type="submit" disabled={busy} className="w-full bg-gradient-primary h-11">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "সংরক্ষণ করুন"}
          </Button>
          {!session && <p className="text-xs text-warning text-center">দোকান চালু নেই — হিসাব আজকের সেশনে যাবে না।</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}

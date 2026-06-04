import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { CATEGORIES } from "@/lib/categories";
import { TELCOS, RECHARGE_PRESETS, CARD_AMOUNTS } from "@/lib/telco";
import { cn } from "@/lib/utils";

const RECHARGE_CATS = new Set(["recharge", "flexiload", "card"]);

export const Route = createFileRoute("/_app/products/add")({
  component: AddProduct,
});

function AddProduct() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("general");
  const [buy, setBuy] = useState("");
  const [sell, setSell] = useState("");
  const [stock, setStock] = useState("0");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      let image_url: string | null = null;
      let image_path: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop() || "jpg";
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("product-images").upload(path, file, { upsert: false });
        if (upErr) throw upErr;
        const { data: signed } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365);
        image_url = signed?.signedUrl ?? null;
        image_path = path;
      }
      const { error } = await supabase.from("products").insert({
        user_id: user.id,
        name,
        category,
        buy_rate: Number(buy || 0),
        sell_rate: Number(sell || 0),
        stock: Number(stock || 0),
        note: note || null,
        image_url, image_path,
      });
      if (error) throw error;
      toast.success("Product add hoyeche!");
      navigate({ to: "/products" });
    } catch (err: any) {
      toast.error(err.message || "Bhul hoyeche");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 pt-6 space-y-4">
      <header className="flex items-center gap-2">
        <Link to="/products"><Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <h1 className="text-2xl font-bold">Notun Product</h1>
      </header>

      <form onSubmit={onSubmit} className="space-y-4">
        <Card className="p-4">
          <Label htmlFor="photo" className="block">
            <div className="aspect-square rounded-xl bg-muted border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer overflow-hidden">
              {preview ? (
                <img src={preview} alt="preview" className="h-full w-full object-cover" />
              ) : (
                <>
                  <Camera className="h-10 w-10 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">Product er chobi tulun</p>
                  <p className="text-xs text-muted-foreground mt-1">(Camera ba gallery)</p>
                </>
              )}
            </div>
            <input id="photo" type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
          </Label>
        </Card>

        <div className="space-y-2">
          <Label>Product er naam *</Label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Coca Cola 500ml" />
        </div>

        <div className="space-y-2">
          <Label>Category</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CATEGORIES.map(c => (
                <SelectItem key={c.v} value={c.v}>
                  <span className="mr-2">{c.emoji}</span>{c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {RECHARGE_CATS.has(category) && (
          <Card className="p-3 space-y-3 bg-muted/40">
            <div>
              <Label className="text-xs text-muted-foreground">📡 সিম কোম্পানি বাছুন</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {TELCOS.map((t) => {
                  const active = name.startsWith(t.label);
                  return (
                    <button
                      type="button"
                      key={t.v}
                      onClick={() => {
                        const rest = TELCOS.reduce((acc, x) => acc.replace(new RegExp(`^${x.label}\\s*`), ""), name);
                        setName(`${t.label} ${rest}`.trim());
                      }}
                      className={cn(
                        "px-3 py-1.5 rounded-full text-xs font-bold shadow-sm transition active:scale-95",
                        active ? `${t.color} ${t.textColor} ring-2 ring-offset-1 ring-foreground/20` : `${t.color} ${t.textColor} opacity-80`
                      )}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">🎴 ধরন</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {RECHARGE_PRESETS.map((p) => (
                  <button
                    type="button"
                    key={p.suffix}
                    onClick={() => {
                      const cleaned = RECHARGE_PRESETS.reduce((acc, x) => acc.replace(x.suffix, "").trim(), name);
                      const withAmt = cleaned.replace(/৳\s*\d+/g, "").trim();
                      setName(`${withAmt} ${p.suffix}`.replace(/\s+/g, " ").trim());
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-card border border-border active:scale-95"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">💰 দাম (৳)</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {CARD_AMOUNTS.map((amt) => (
                  <button
                    type="button"
                    key={amt}
                    onClick={() => {
                      const cleaned = name.replace(/৳\s*\d+/g, "").trim();
                      setName(`${cleaned} ৳${amt}`.replace(/\s+/g, " ").trim());
                      setSell(String(amt));
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary/10 text-primary border border-primary/30 active:scale-95"
                  >
                    ৳{amt}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Kena dam (৳) *</Label>
            <Input required type="number" step="0.01" value={buy} onChange={(e) => setBuy(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Bikrir dam (৳) *</Label>
            <Input required type="number" step="0.01" value={sell} onChange={(e) => setSell(e.target.value)} />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Stock</Label>
          <Input type="number" value={stock} onChange={(e) => setStock(e.target.value)} />
        </div>

        <div className="space-y-2">
          <Label>Mantobbo</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </div>

        <Button type="submit" disabled={busy} className="w-full bg-gradient-primary">
          {busy ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Save hocche...</> : "Save korun"}
        </Button>
      </form>
    </div>
  );
}

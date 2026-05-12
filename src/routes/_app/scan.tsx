import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { matchProduct } from "@/lib/match-product.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Camera, Loader2, ScanLine, Eye, EyeOff, Package, RotateCcw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/scan")({
  component: ScanPage,
});

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = r.result as string;
      resolve(s.split(",")[1]);
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function ScanPage() {
  const match = useServerFn(matchProduct);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; name: string; image_url: string | null; buy_rate: number; sell_rate: number; stock: number } | null>(null);
  const [showBuy, setShowBuy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setPreview(URL.createObjectURL(f));
    setResult(null);
    setMsg(null);
    setShowBuy(false);
    setBusy(true);
    try {
      const b64 = await fileToBase64(f);
      const r = await match({ data: { imageBase64: b64, mimeType: f.type || "image/jpeg" } });
      if (r.match) setResult(r.match as any);
      else setMsg(r.message || "Mil paoa jay ni");
    } catch (err: any) {
      toast.error(err.message || "Scan e bhul");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => { setPreview(null); setResult(null); setMsg(null); setShowBuy(false); };

  return (
    <div className="px-4 pt-6 space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Product Scan</h1>
        <p className="text-sm text-muted-foreground">Photo tulun, AI mil khujbe</p>
      </header>

      {!preview && !busy && (
        <label htmlFor="scan-file" className="block">
          <Card className="aspect-square flex flex-col items-center justify-center border-2 border-dashed cursor-pointer hover:bg-accent/30 transition">
            <div className="h-20 w-20 rounded-full bg-gradient-primary flex items-center justify-center shadow-glow mb-4">
              <Camera className="h-10 w-10 text-primary-foreground" />
            </div>
            <p className="font-semibold">Camera khulun</p>
            <p className="text-xs text-muted-foreground mt-1">Product er chobi tulun</p>
          </Card>
          <input id="scan-file" type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
        </label>
      )}

      {preview && (
        <div className="relative">
          <img src={preview} alt="scanned" className="w-full aspect-square object-cover rounded-2xl shadow-card" />
          {busy && (
            <div className="absolute inset-0 bg-black/50 rounded-2xl flex flex-col items-center justify-center text-white">
              <Loader2 className="h-10 w-10 animate-spin mb-3" />
              <p className="font-semibold">AI khujche...</p>
              <ScanLine className="h-6 w-6 mt-2 animate-pulse" />
            </div>
          )}
        </div>
      )}

      {result && (
        <>
          <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
            <p className="text-sm opacity-90">Mil paoa giyeche</p>
            <h2 className="text-xl font-bold mt-1">{result.name}</h2>
            <p className="text-sm opacity-90 mt-3">Bikrir dam</p>
            <p className="text-4xl font-bold">৳ {Number(result.sell_rate).toFixed(2)}</p>
            <p className="text-xs opacity-80 mt-2">Stock: {result.stock}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Kena dam (gopon)</p>
                <p className="text-2xl font-bold mt-1">
                  {showBuy ? `৳ ${Number(result.buy_rate).toFixed(2)}` : "৳ ••••"}
                </p>
              </div>
              <Button size="icon" variant="outline" onClick={() => setShowBuy(!showBuy)}>
                {showBuy ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            {showBuy && (
              <p className="text-sm text-success mt-3 font-semibold">
                Munafa: ৳ {(Number(result.sell_rate) - Number(result.buy_rate)).toFixed(2)}
              </p>
            )}
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={reset}><RotateCcw className="h-4 w-4 mr-1" /> Abar scan</Button>
            <Link to="/products/$id" params={{ id: result.id }}>
              <Button className="w-full bg-gradient-primary"><Package className="h-4 w-4 mr-1" /> Detail</Button>
            </Link>
          </div>
        </>
      )}

      {msg && !result && !busy && (
        <Card className="p-5 text-center space-y-3">
          <p className="text-muted-foreground">{msg}</p>
          <Button variant="outline" onClick={reset} className="w-full"><RotateCcw className="h-4 w-4 mr-1" /> Abar try korun</Button>
        </Card>
      )}
    </div>
  );
}

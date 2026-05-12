import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { matchProduct } from "@/lib/match-product.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Camera, Loader2, ScanLine, Eye, EyeOff, Package, RotateCcw, Image as ImageIcon, Pause, Play, ShoppingCart } from "lucide-react";
import { SellDialog } from "@/components/SellDialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/scan")({
  component: ScanPage,
});

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

type MatchResult = { id: string; name: string; image_url: string | null; buy_rate: number; sell_rate: number; stock: number };

function ScanPage() {
  const match = useServerFn(matchProduct);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const intervalRef = useRef<number | null>(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [showBuy, setShowBuy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  const stopCamera = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  const captureAndMatch = useCallback(async () => {
    if (busyRef.current || !videoRef.current || !canvasRef.current) return;
    const v = videoRef.current;
    if (v.readyState < 2 || v.videoWidth === 0) return;
    busyRef.current = true;
    setScanning(true);
    try {
      const c = canvasRef.current;
      const w = 640;
      const h = Math.round((v.videoHeight / v.videoWidth) * w);
      c.width = w; c.height = h;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(v, 0, 0, w, h);
      const dataUrl = c.toDataURL("image/jpeg", 0.7);
      const b64 = dataUrl.split(",")[1];
      const r = await match({ data: { imageBase64: b64, mimeType: "image/jpeg" } });
      setAttempts((a) => a + 1);
      if (r.match) {
        setResult(r.match as MatchResult);
        setMsg(null);
        stopCamera();
      } else {
        setMsg(r.message || "মিল পাওয়া যায়নি");
      }
    } catch (err: any) {
      toast.error(err.message || "স্ক্যান এ সমস্যা");
    } finally {
      busyRef.current = false;
      setScanning(false);
    }
  }, [match, stopCamera]);

  const startCamera = useCallback(async () => {
    setResult(null); setMsg(null); setShowBuy(false); setAttempts(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraOn(true);
    } catch (e: any) {
      toast.error("ক্যামেরা চালু করা যায়নি। অনুমতি দিন।");
    }
  }, []);

  // Auto-scan loop
  useEffect(() => {
    if (!cameraOn || !autoScan) {
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
      return;
    }
    intervalRef.current = window.setInterval(() => { captureAndMatch(); }, 2000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [cameraOn, autoScan, captureAndMatch]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Fallback gallery upload
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setResult(null); setMsg(null); setShowBuy(false); setScanning(true);
    try {
      const b64 = await fileToBase64(f);
      const r = await match({ data: { imageBase64: b64, mimeType: f.type || "image/jpeg" } });
      if (r.match) setResult(r.match as MatchResult);
      else setMsg(r.message || "মিল পাওয়া যায়নি");
    } catch (err: any) {
      toast.error(err.message || "স্ক্যান এ সমস্যা");
    } finally {
      setScanning(false);
    }
  };

  const reset = () => { setResult(null); setMsg(null); setShowBuy(false); setAttempts(0); };

  return (
    <div className="px-4 pt-6 space-y-4">
      <header>
        <h1 className="text-2xl font-bold">পণ্য স্ক্যান</h1>
        <p className="text-sm text-muted-foreground">ক্যামেরা ধরুন, AI স্বয়ংক্রিয়ভাবে মিলিয়ে দেবে</p>
      </header>

      {!cameraOn && !result && (
        <div className="space-y-3">
          <Card
            onClick={startCamera}
            className="aspect-square flex flex-col items-center justify-center border-2 border-dashed cursor-pointer hover:bg-accent/30 transition"
          >
            <div className="h-20 w-20 rounded-full bg-gradient-primary flex items-center justify-center shadow-glow mb-4">
              <Camera className="h-10 w-10 text-primary-foreground" />
            </div>
            <p className="font-semibold">ক্যামেরা চালু করুন</p>
            <p className="text-xs text-muted-foreground mt-1">পণ্যের দিকে ধরলেই স্ক্যান হবে</p>
          </Card>

          <label htmlFor="scan-file" className="block">
            <Button variant="outline" className="w-full" asChild>
              <span><ImageIcon className="h-4 w-4 mr-2" /> গ্যালারি থেকে ছবি নিন</span>
            </Button>
            <input id="scan-file" type="file" accept="image/*" className="hidden" onChange={onFile} />
          </label>
        </div>
      )}

      {cameraOn && (
        <div className="space-y-3">
          <div className="relative">
            <video ref={videoRef} playsInline muted className="w-full aspect-square object-cover rounded-2xl bg-black shadow-card" />
            <canvas ref={canvasRef} className="hidden" />
            {/* scanline overlay */}
            <div className="pointer-events-none absolute inset-4 border-2 border-white/70 rounded-xl">
              <div className={`absolute left-0 right-0 h-1 bg-primary shadow-glow ${scanning ? "animate-pulse" : ""}`}
                style={{ top: scanning ? "50%" : "10%", transition: "top 1.5s ease-in-out" }}
              />
            </div>
            <div className="absolute top-3 left-3 bg-black/60 text-white text-xs px-2 py-1 rounded-full flex items-center gap-1">
              {scanning ? (<><Loader2 className="h-3 w-3 animate-spin" /> খুঁজছি…</>) : (<><ScanLine className="h-3 w-3" /> প্রস্তুত</>)}
            </div>
            {attempts > 0 && msg && !scanning && (
              <div className="absolute bottom-3 left-3 right-3 bg-black/70 text-white text-xs px-3 py-2 rounded-lg text-center">
                {msg} • চেষ্টা {attempts}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" size="sm" onClick={() => setAutoScan(!autoScan)}>
              {autoScan ? <><Pause className="h-4 w-4 mr-1" /> থামান</> : <><Play className="h-4 w-4 mr-1" /> চালু</>}
            </Button>
            <Button size="sm" onClick={captureAndMatch} disabled={scanning} className="bg-gradient-primary">
              <ScanLine className="h-4 w-4 mr-1" /> এখনই স্ক্যান
            </Button>
            <Button variant="outline" size="sm" onClick={stopCamera}>বন্ধ</Button>
          </div>
        </div>
      )}

      {result && (
        <>
          <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
            <p className="text-sm opacity-90">মিল পাওয়া গেছে ✓</p>
            <h2 className="text-xl font-bold mt-1">{result.name}</h2>
            <p className="text-sm opacity-90 mt-3">বিক্রয় মূল্য</p>
            <p className="text-4xl font-bold">৳ {Number(result.sell_rate).toFixed(2)}</p>
            <p className="text-xs opacity-80 mt-2">স্টক: {result.stock}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">ক্রয় মূল্য (গোপন)</p>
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
                মুনাফা: ৳ {(Number(result.sell_rate) - Number(result.buy_rate)).toFixed(2)}
              </p>
            )}
          </Card>

          <SellDialog
            product={{ id: result.id, name: result.name, buy_rate: Number(result.buy_rate), sell_rate: Number(result.sell_rate), stock: Number(result.stock) }}
            trigger={<Button className="w-full bg-gradient-primary h-12 text-base"><ShoppingCart className="h-5 w-5 mr-2" /> এই পণ্য বিক্রি করুন</Button>}
          />

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => { reset(); startCamera(); }}>
              <RotateCcw className="h-4 w-4 mr-1" /> আবার স্ক্যান
            </Button>
            <Link to="/products/$id" params={{ id: result.id }}>
              <Button variant="outline" className="w-full"><Package className="h-4 w-4 mr-1" /> বিস্তারিত</Button>
            </Link>
          </div>
        </>
      )}

      {msg && !result && !cameraOn && !scanning && (
        <Card className="p-5 text-center space-y-3">
          <p className="text-muted-foreground">{msg}</p>
          <Button variant="outline" onClick={() => { reset(); startCamera(); }} className="w-full">
            <RotateCcw className="h-4 w-4 mr-1" /> আবার চেষ্টা করুন
          </Button>
        </Card>
      )}
    </div>
  );
}

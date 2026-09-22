import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOpenSession } from "@/hooks/useSession";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Plus, Trash2, Pencil, ArrowDown, ArrowUp, Phone, Camera, CheckCircle2, Loader2, Share2, ImageUp, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import { PROVIDERS, providerLabel } from "@/lib/providers";
import { TELCOS, telcoLabel } from "@/lib/telco";
import { SignaturePad } from "@/components/SignaturePad";
import { exportCustomerBaki } from "@/lib/export-baki";

export const Route = createFileRoute("/_app/baki/$customerId")({
  head: () => ({
    meta: [
      { title: "গ্রাহকের বাকি খাতা — সহজ হিসাব" },
      { name: "description", content: "গ্রাহকের বাকি, পরিশোধ, ছবি, স্বাক্ষর ও সম্পূর্ণ হিসাব দেখুন।" },
      { property: "og:title", content: "গ্রাহকের বাকি খাতা — সহজ হিসাব" },
      { property: "og:description", content: "গ্রাহকের বাকি, পরিশোধ, ছবি, স্বাক্ষর ও সম্পূর্ণ হিসাব দেখুন।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CustomerDetail,
});

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

type Entry = {
  id?: string;
  kind: "credit" | "payment";
  amount: string;
  item_name: string;
  telco: string;
  payment_method: string;
  note: string;
};

const empty: Entry = { kind: "credit", amount: "", item_name: "", telco: "none", payment_method: "cash", note: "" };

function CustomerDetail() {
  const { customerId } = Route.useParams();
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [form, setForm] = useState<Entry>(empty);
  const [sigData, setSigData] = useState<string | null>(null);
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const galleryPhotoInputRef = useRef<HTMLInputElement>(null);
  const cameraPhotoInputRef = useRef<HTMLInputElement>(null);

  const { data: customer } = useQuery({
    queryKey: ["customer", customerId],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("*").eq("id", customerId).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: rows = [] } = useQuery({
    queryKey: ["customer-ledger", customerId],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_ledger")
        .select("*")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const balance = useMemo(
    () => rows.reduce((s: number, r: any) => s + (r.kind === "credit" ? 1 : -1) * Number(r.amount), 0),
    [rows]
  );
  const totalCredit = useMemo(
    () => rows.filter((r: any) => r.kind === "credit").reduce((s: number, r: any) => s + Number(r.amount), 0),
    [rows]
  );
  const totalPaid = useMemo(
    () => rows.filter((r: any) => r.kind === "payment").reduce((s: number, r: any) => s + Number(r.amount), 0),
    [rows]
  );
  const isPaid = balance <= 0 && totalCredit > 0;

  const openNew = (kind: "credit" | "payment") => {
    setEditing(null);
    setForm({ ...empty, kind, amount: kind === "payment" && balance > 0 ? String(balance) : "" });
    setSigData(null);
    setOpen(true);
  };
  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      id: r.id,
      kind: r.kind,
      amount: String(r.amount),
      item_name: r.item_name ?? "",
      telco: r.telco ?? "none",
      payment_method: r.payment_method ?? "cash",
      note: r.note ?? "",
    });
    setSigData(null);
    setOpen(true);
  };

  const uploadSignature = async (dataUrl: string) => {
    if (!user) throw new Error("আগে লগইন করুন");
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${user.id}/sig_${crypto.randomUUID()}.png`;
    const { error } = await supabase.storage.from("customer-files").upload(path, blob, { contentType: "image/png" });
    if (error) throw error;
    const { data: signed } = await supabase.storage.from("customer-files").createSignedUrl(path, 60 * 60 * 24 * 365);
    return { signature_url: signed?.signedUrl ?? null, signature_path: path };
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.amount) return toast.error("টাকা লিখুন");
    setBusy(true);
    try {
      const payload: any = {
        kind: form.kind,
        amount: Number(form.amount),
        item_name: form.item_name.trim() || null,
        telco: form.telco === "none" ? null : form.telco,
        payment_method: form.payment_method,
        note: form.note.trim() || null,
      };
      if (sigData) {
        const sig = await uploadSignature(sigData);
        payload.signature_url = sig.signature_url;
        payload.signature_path = sig.signature_path;
      }
      let error;
      if (editing?.id) {
        ({ error } = await supabase.from("customer_ledger").update(payload).eq("id", editing.id));
      } else {
        payload.user_id = user.id;
        payload.customer_id = customerId;
        payload.session_id = session?.id ?? null;
        ({ error } = await supabase.from("customer_ledger").insert(payload));
      }
      if (error) return toast.error(error.message);
      toast.success("সংরক্ষিত");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["customer-ledger", customerId] });
      qc.invalidateQueries({ queryKey: ["customer-ledger-all"] });
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("এই হিসাব মুছে ফেলবেন?")) return;
    const { error } = await supabase.from("customer_ledger").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("মুছে ফেলেছি");
    qc.invalidateQueries({ queryKey: ["customer-ledger", customerId] });
    qc.invalidateQueries({ queryKey: ["customer-ledger-all"] });
  };

  const onDeleteCustomer = async () => {
    if (!confirm("পুরো গ্রাহক ও তার সব হিসাব মুছে ফেলবেন?")) return;
    const { error } = await supabase.from("customers").delete().eq("id", customerId);
    if (error) return toast.error(error.message);
    toast.success("মুছে ফেলেছি");
    qc.invalidateQueries({ queryKey: ["customers"] });
    navigate({ to: "/baki" });
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !user) return;
    setBusy(true);
    try {
      const path = `${user.id}/cust_${customerId}_${Date.now()}.${f.name.split(".").pop() || "jpg"}`;
      const { error } = await supabase.storage.from("customer-files").upload(path, f, { upsert: true });
      if (error) throw error;
      const { data: signed } = await supabase.storage.from("customer-files").createSignedUrl(path, 60 * 60 * 24 * 365);
      const { error: updateError } = await supabase.from("customers").update({ photo_url: signed?.signedUrl, photo_path: path }).eq("id", customerId);
      if (updateError) throw updateError;
      toast.success("ছবি সংরক্ষিত");
      setPhotoZoomOpen(false);
      qc.invalidateQueries({ queryKey: ["customer", customerId] });
      qc.invalidateQueries({ queryKey: ["customers"] });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      e.target.value = "";
      setBusy(false);
    }
  };

  return (
    <div className="px-4 pt-6 pb-4 space-y-4">
      <header className="flex items-center justify-between">
        <Link to="/baki"><Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => exportCustomerBaki({ customerId }).catch((e) => toast.error(e.message))}>
            <Share2 className="h-4 w-4 mr-1" /> শেয়ার
          </Button>
          <Button size="icon" variant="ghost" onClick={onDeleteCustomer}>
            <Trash2 className="h-5 w-5 text-destructive" />
          </Button>
        </div>
      </header>

      <Card className="overflow-hidden border-0 bg-gradient-card shadow-card">
        <div className="flex items-center gap-4 p-4">
        <Button
          type="button"
          variant="ghost"
          onClick={() => customer?.photo_url ? setPhotoZoomOpen(true) : galleryPhotoInputRef.current?.click()}
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-gradient-primary p-0 text-2xl font-bold text-primary-foreground ring-4 ring-primary/20"
        >
          {customer?.photo_url ? (
            <img src={customer.photo_url} alt={customer.name} className="h-full w-full object-cover" />
          ) : (
            customer?.name?.[0]?.toUpperCase() ?? "?"
          )}
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-foreground/55 py-1 text-[9px] text-background">
            {customer?.photo_url ? <ZoomIn className="h-2.5 w-2.5" /> : <ImageUp className="h-2.5 w-2.5" />}
            {customer?.photo_url ? "জুম" : "ছবি"}
          </span>
        </Button>
        <input ref={galleryPhotoInputRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
        <input ref={cameraPhotoInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-lg font-bold">{customer?.name}</p>
            {isPaid && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-success/15 text-success px-2 py-0.5 rounded-full">
                <CheckCircle2 className="h-3 w-3" /> পরিশোধিত
              </span>
            )}
          </div>
          {customer?.phone && (
            <a href={`tel:${customer.phone}`} className="text-xs text-primary flex items-center gap-1 mt-0.5">
              <Phone className="h-3 w-3" /> {customer.phone}
            </a>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => galleryPhotoInputRef.current?.click()} disabled={busy}>
              <ImageUp className="mr-1 h-4 w-4" /> গ্যালারি
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => cameraPhotoInputRef.current?.click()} disabled={busy}>
              <Camera className="mr-1 h-4 w-4" /> ক্যামেরা
            </Button>
          </div>
        </div>
        </div>
      </Card>

      <Card className={`p-5 border-0 shadow-glow text-primary-foreground ${isPaid ? "bg-gradient-success" : "bg-gradient-primary"}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs opacity-90">{balance > 0 ? "এখন বাকি" : balance < 0 ? "অগ্রিম জমা" : "পরিশোধিত"}</p>
            <p className="mt-1 text-3xl font-bold">৳ {fmt(Math.abs(balance))}</p>
          </div>
          {isPaid && <span className="inline-flex items-center gap-1 rounded-full bg-card/25 px-3 py-1 text-xs font-semibold"><CheckCircle2 className="h-4 w-4" /> Paid</span>}
        </div>
        <div className="flex justify-between text-xs opacity-90 mt-3">
          <span>মোট বাকি: ৳ {fmt(totalCredit)}</span>
          <span>পরিশোধ: ৳ {fmt(totalPaid)}</span>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => openNew("credit")} className="h-12 bg-destructive hover:bg-destructive/90">
          <ArrowUp className="h-5 w-5 mr-1" /> বাকি যোগ
        </Button>
        <Button onClick={() => openNew("payment")} className="h-12 bg-success hover:bg-success/90">
          <ArrowDown className="h-5 w-5 mr-1" /> পরিশোধ
        </Button>
      </div>

      <div>
        <p className="text-sm font-semibold mb-2">খাতা ({rows.length})</p>
        {rows.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">কোনো লেনদেন নেই</Card>
        ) : (
          <div className="space-y-2">
            {rows.map((r: any) => {
              const isCredit = r.kind === "credit";
              return (
                <Card key={r.id} className="p-3 shadow-soft">
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-full ${isCredit ? "bg-destructive" : "bg-success"} text-white flex items-center justify-center`}>
                      {isCredit ? <ArrowUp className="h-5 w-5" /> : <ArrowDown className="h-5 w-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {r.item_name || (isCredit ? "বাকি" : "পরিশোধ")}
                        {r.telco && <span className="ml-1 text-[10px] text-muted-foreground">• {telcoLabel(r.telco)}</span>}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {providerLabel(r.payment_method)} • {new Date(r.created_at).toLocaleString("bn-BD", { dateStyle: "short", timeStyle: "short" })}
                      </p>
                      {r.note && <p className="text-[10px] text-muted-foreground truncate">{r.note}</p>}
                    </div>
                    <div className="text-right">
                      <p className={`font-bold ${isCredit ? "text-destructive" : "text-success"}`}>
                        {isCredit ? "+" : "-"}৳{fmt(Number(r.amount))}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(r)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onDelete(r.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  {r.signature_url && (
                    <div className="mt-2 pt-2 border-t border-border/60 flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">স্বাক্ষর:</span>
                      <img src={r.signature_url} alt="signature" className="h-10 bg-card rounded border" />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={photoZoomOpen} onOpenChange={setPhotoZoomOpen}>
        <DialogContent className="max-w-md border-0 bg-card p-3">
          <DialogHeader>
            <DialogTitle>প্রোফাইল ছবি</DialogTitle>
          </DialogHeader>
          {customer?.photo_url && (
            <div className="overflow-hidden rounded-xl bg-secondary">
              <img src={customer.photo_url} alt={customer.name} className="max-h-[65vh] w-full object-contain" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => galleryPhotoInputRef.current?.click()} disabled={busy}>
              <ImageUp className="mr-1 h-4 w-4" /> ছবি বদল
            </Button>
            <Button type="button" variant="outline" onClick={() => cameraPhotoInputRef.current?.click()} disabled={busy}>
              <Camera className="mr-1 h-4 w-4" /> ক্যামেরা
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "এডিট" : form.kind === "credit" ? "নতুন বাকি" : "পরিশোধ গ্রহণ"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={form.kind === "credit" ? "default" : "outline"}
                onClick={() => setForm({ ...form, kind: "credit" })}
                className={form.kind === "credit" ? "bg-destructive hover:bg-destructive/90" : ""}>
                বাকি দিলাম
              </Button>
              <Button type="button" variant={form.kind === "payment" ? "default" : "outline"}
                onClick={() => setForm({ ...form, kind: "payment" })}
                className={form.kind === "payment" ? "bg-success hover:bg-success/90" : ""}>
                টাকা পেলাম
              </Button>
            </div>
            <div>
              <Label>টাকা *</Label>
              <Input required type="number" inputMode="decimal" step="0.01" value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-11 text-lg font-bold" autoFocus />
            </div>
            <div>
              <Label>কী জিনিস? (ঐচ্ছিক)</Label>
              <Input value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                placeholder="যেমন: মিনিট কার্ড, রিচার্জ, চাল ৫কেজি" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>কোম্পানি</Label>
                <Select value={form.telco} onValueChange={(v) => setForm({ ...form, telco: v })}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="বাছাই" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— প্রযোজ্য নয় —</SelectItem>
                    {TELCOS.map((t) => <SelectItem key={t.v} value={t.v}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>মাধ্যম</Label>
                <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v })}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PROVIDERS.map((p) => <SelectItem key={p.v} value={p.v}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Input placeholder="মন্তব্য (ঐচ্ছিক)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />

            {!editing && (
              <div>
                <Label className="mb-1 block">গ্রাহকের স্বাক্ষর (ঐচ্ছিক)</Label>
                <SignaturePad onChange={setSigData} />
              </div>
            )}

            <Button type="submit" disabled={busy} className="w-full h-12 bg-gradient-primary">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : (<><Plus className="h-5 w-5 mr-1" /> সংরক্ষণ</>)}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

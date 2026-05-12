import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, ArrowDownLeft, ArrowUpRight, Check } from "lucide-react";
import { toast } from "sonner";
import { useOpenSession } from "@/hooks/useSession";

export const Route = createFileRoute("/_app/b2b")({
  component: B2BPage,
});

const PROVIDERS = ["bkash", "nagad", "rocket", "upay", "other"];

function B2BPage() {
  const { user } = useAuth();
  const { data: session } = useOpenSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState("bkash");
  const [direction, setDirection] = useState("received");
  const [status, setStatus] = useState("pending");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const { data = [] } = useQuery({
    queryKey: ["b2b", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("b2b_transactions").select("*").order("txn_date", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const { error } = await supabase.from("b2b_transactions").insert({
      user_id: user.id, session_id: session?.id ?? null, provider, direction, status,
      amount: Number(amount),
      reference: reference || null, note: note || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Save hoyeche");
    setOpen(false); setAmount(""); setReference(""); setNote("");
    qc.invalidateQueries({ queryKey: ["b2b"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const markStatus = async (id: string, newStatus: string) => {
    const { error } = await supabase.from("b2b_transactions").update({ status: newStatus }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["b2b"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  return (
    <div className="px-4 pt-6 space-y-4 pb-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">B2B Lenden</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-gradient-primary"><Plus className="h-4 w-4 mr-1" /> Notun</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Notun B2B</DialogTitle></DialogHeader>
            <form onSubmit={onSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Provider</Label>
                  <Select value={provider} onValueChange={setProvider}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{PROVIDERS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Dik</Label>
                  <Select value={direction} onValueChange={setDirection}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sent">Patiyechi (Sent)</SelectItem>
                      <SelectItem value="received">Peyechi (Received)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Amount *</Label>
                <Input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div>
                <Label>Reference / TrxID</Label>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>
              <div>
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Mantobbo</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <Button type="submit" className="w-full bg-gradient-primary">Save</Button>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      {data.length === 0 && (
        <Card className="p-8 text-center">
          <p className="text-muted-foreground">Kono B2B nei.</p>
        </Card>
      )}

      <div className="space-y-2">
        {data.map((t) => {
          const isRecv = t.direction === 'received';
          return (
            <Card key={t.id} className="p-3 flex items-center gap-3 shadow-soft">
              <div className={`h-10 w-10 rounded-full ${isRecv ? 'bg-success' : 'bg-warning'} flex items-center justify-center text-white`}>
                {isRecv ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm capitalize">{t.provider} • {t.direction}</p>
                <p className="text-xs text-muted-foreground truncate">{t.reference || t.note || '—'}</p>
                <p className="text-[10px] text-muted-foreground">{new Date(t.txn_date).toLocaleString('bn-BD')}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">৳ {Number(t.amount).toFixed(0)}</p>
                {t.status === 'pending' ? (
                  <Button size="sm" variant="outline" className="h-6 text-[10px] mt-1" onClick={() => markStatus(t.id, 'completed')}>
                    <Check className="h-3 w-3 mr-1" /> Done
                  </Button>
                ) : (
                  <p className={`text-[10px] mt-1 ${t.status === 'completed' ? 'text-success' : 'text-destructive'}`}>{t.status}</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

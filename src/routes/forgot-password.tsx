import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { resetPasswordByEmail } from "@/lib/reset-password.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { KeyRound, ArrowLeft, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const reset = useServerFn(resetPasswordByEmail);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) { toast.error("দুটি পাসওয়ার্ড মিলছে না"); return; }
    if (pw.length < 6) { toast.error("পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে"); return; }
    setBusy(true);
    try {
      await reset({ data: { email: email.trim(), newPassword: pw } });
      // Auto login
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (error) {
        toast.success("পাসওয়ার্ড পরিবর্তিত হয়েছে! এখন লগইন করুন।");
        navigate({ to: "/auth" });
      } else {
        toast.success("পাসওয়ার্ড পরিবর্তিত হয়েছে!");
        navigate({ to: "/dashboard" });
      }
    } catch (err: any) {
      toast.error(err.message || "ভুল হয়েছে");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 bg-gradient-to-br from-background via-accent/30 to-background">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
            <KeyRound className="h-7 w-7 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold">পাসওয়ার্ড পরিবর্তন</h1>
          <p className="text-sm text-muted-foreground">ইমেইল ও নতুন পাসওয়ার্ড দিয়ে রিসেট করুন</p>
        </div>

        <Card className="p-4 bg-amber-50 dark:bg-amber-950/30 border-amber-300">
          <div className="flex gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <p>সতর্কতা: ইমেইল ভেরিফিকেশন ছাড়া রিসেট হবে — আপনার ইমেইল অন্য কেউ জানলে অ্যাকাউন্ট নিতে পারবে। শুধু নিজের ফোন/কম্পিউটারে ব্যবহার করুন।</p>
          </div>
        </Card>

        <Card className="p-6 shadow-card">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>ইমেইল</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="apnar@email.com" />
            </div>
            <div className="space-y-2">
              <Label>নতুন পাসওয়ার্ড</Label>
              <Input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>আবার লিখুন</Label>
              <Input type="password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <Button type="submit" disabled={busy} className="w-full bg-gradient-primary">
              {busy ? "অপেক্ষা..." : "পাসওয়ার্ড পরিবর্তন করুন"}
            </Button>
            <Link to="/auth" className="block text-center text-sm text-muted-foreground hover:text-primary">
              <ArrowLeft className="h-3 w-3 inline mr-1" /> লগইন পেজে ফিরে যান
            </Link>
          </form>
        </Card>
      </div>
    </div>
  );
}

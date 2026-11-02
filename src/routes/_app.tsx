import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { BottomNav } from "@/components/BottomNav";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SYNCED_EVENT } from "@/lib/offline/net";
import { warmOfflineCopy } from "@/lib/full-export";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!loading && !user) {
      navigate({ to: "/auth", replace: true });
    }
  }, [loading, user, navigate]);

  // Keep a full copy of the accounts on the phone for offline use.
  useEffect(() => {
    if (!user) return;
    warmOfflineCopy();
    const onOnline = () => warmOfflineCopy();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [user]);

  // When entries made offline reach the server, refresh what's on screen.
  useEffect(() => {
    const onSynced = (e: Event) => {
      const n = Number((e as CustomEvent).detail) || 0;
      toast.success(`নেট ছাড়া লেখা ${n}টা হিসাব সার্ভারে উঠে গেছে`);
      void queryClient.invalidateQueries();
    };
    window.addEventListener(SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(SYNCED_EVENT, onSynced);
  }, [queryClient]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <OfflineBanner />
      <main className="mx-auto max-w-md pb-24">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}

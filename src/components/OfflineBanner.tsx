import { useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { OUTBOX_EVENT, getPendingCount, flushOutbox } from "@/lib/offline/net";

export function OfflineBanner() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    setOnline(navigator.onLine);
    setPending(getPendingCount());
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    const ob = (e: Event) => setPending(Number((e as CustomEvent).detail) || 0);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener(OUTBOX_EVENT, ob);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener(OUTBOX_EVENT, ob);
    };
  }, []);

  if (online && pending === 0) return null;

  return (
    <div className="sticky top-0 z-40 mx-auto max-w-md px-3 pt-2">
      <div
        className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium shadow-soft ${
          online ? "bg-accent text-accent-foreground" : "bg-warning text-warning-foreground"
        }`}
      >
        {online ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CloudOff className="h-4 w-4" />}
        <span className="flex-1">
          {online
            ? `${pending}টা হিসাব সার্ভারে পাঠানো হচ্ছে…`
            : pending > 0
              ? `নেট নেই — ${pending}টা নতুন হিসাব ফোনে জমা আছে, নেট এলে নিজে থেকে উঠে যাবে`
              : "নেট নেই — শেষবারের সেভ করা হিসাব দেখাচ্ছে, নতুন হিসাবও লিখতে পারবেন"}
        </span>
        {online && pending > 0 && (
          <button className="underline" onClick={() => void flushOutbox()}>
            আবার চেষ্টা
          </button>
        )}
      </div>
    </div>
  );
}

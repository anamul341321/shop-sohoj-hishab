import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import { AUTH_STORAGE_KEY } from "@/lib/offline/net";

// If the saved login can't be checked in time (bad network, server trouble),
// stop the endless spinner.
const AUTH_TIMEOUT_MS = 8000;

// Without internet the login can't be refreshed, but the saved login on this
// phone is still there — use it so the shop's accounts stay visible offline.
function storedSession(): Session | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s?.user ? (s as Session) : null;
  } catch {
    return null;
  }
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let done = false;
    const finish = (s: Session | null, event?: string) => {
      const use = s ?? (event === "SIGNED_OUT" ? null : storedSession());
      done = true;
      setSession(use);
      setUser(use?.user ?? null);
      setLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((e, s) => finish(s, e));

    supabase.auth
      .getSession()
      .then(({ data: { session: s }, error }) => {
        if (error) console.warn("[auth] getSession failed", error);
        finish(s);
      })
      .catch((err) => {
        console.warn("[auth] getSession threw", err);
        finish(null);
      });

    const timer = setTimeout(() => {
      if (!done) {
        console.warn("[auth] session check timed out");
        finish(null);
      }
    }, AUTH_TIMEOUT_MS);

    return () => {
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  return { session, user, loading };
}

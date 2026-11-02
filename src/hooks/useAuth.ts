import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";

// If the saved login can't be checked in time (bad network, stale token after
// a backend outage), stop the endless spinner and fall back to the sign-in page.
const AUTH_TIMEOUT_MS = 8000;

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let done = false;
    const finish = (s: Session | null) => {
      done = true;
      setSession(s);
      setUser(s?.user ?? null);
      setLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => finish(s));

    supabase.auth
      .getSession()
      .then(({ data: { session: s }, error }) => {
        if (error) {
          console.warn("[auth] getSession failed", error);
          finish(null);
          return;
        }
        finish(s);
      })
      .catch((err) => {
        console.warn("[auth] getSession threw", err);
        finish(null);
      });

    const timer = setTimeout(() => {
      if (!done) {
        console.warn("[auth] session check timed out");
        setLoading(false);
      }
    }, AUTH_TIMEOUT_MS);

    return () => {
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  return { session, user, loading };
}

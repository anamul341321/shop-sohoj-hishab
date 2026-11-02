// Offline layer for the database API.
// - Reads (GET/HEAD) are saved on the phone; when there's no internet (or the
//   server is down) the last saved answer is returned.
// - Writes (POST/PATCH/DELETE) made without internet are saved in an outbox and
//   sent automatically, in order, once the internet is back.
// Browser-only: call installOfflineFetch() from a useEffect / client code.
import { createStore, get, set, del, keys, clear, entries } from "idb-keyval";

type CachedRes = { status: number; headers: Record<string, string>; body: string | null; at: number };
export type OutboxItem = {
  id: string;
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
  createdAt: number;
};

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
const PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID as string;
const REST_PREFIX = `${SUPABASE_URL}/rest/v1/`;
export const AUTH_STORAGE_KEY = `sb-${PROJECT_ID}-auth-token`;

let cacheStore: ReturnType<typeof createStore> | null = null;
let outboxStore: ReturnType<typeof createStore> | null = null;
function stores() {
  if (!cacheStore) cacheStore = createStore("bizbook-cache", "responses");
  if (!outboxStore) outboxStore = createStore("bizbook-outbox", "items");
  return { cacheStore, outboxStore };
}

let origFetch: typeof fetch | null = null;
let installed = false;
let flushing = false;
let pendingCount = 0;

export const OUTBOX_EVENT = "bizbook:outbox";
export const SYNCED_EVENT = "bizbook:synced";

function emitOutbox() {
  window.dispatchEvent(new CustomEvent(OUTBOX_EVENT, { detail: pendingCount }));
}
export function getPendingCount() {
  return pendingCount;
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function headersToObject(h: HeadersInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!h) return out;
  new Headers(h).forEach((v, k) => {
    out[k.toLowerCase()] = v;
  });
  return out;
}

function uuid() {
  return crypto.randomUUID();
}

function isNetworkError(e: unknown) {
  return e instanceof TypeError || (e instanceof DOMException && e.name !== "AbortError");
}

async function refreshPendingCount() {
  try {
    pendingCount = (await keys(stores().outboxStore)).length;
  } catch {
    pendingCount = 0;
  }
  emitOutbox();
}

// ---------- reads ----------
async function handleRead(input: RequestInfo | URL, init: RequestInit | undefined, method: string) {
  const url = urlOf(input);
  const h = headersToObject(init?.headers);
  const key = `${method} ${url} |${h["accept"] ?? ""}|${h["prefer"] ?? ""}|${h["range"] ?? ""}`;

  let netRes: Response | null = null;
  if (navigator.onLine) {
    try {
      netRes = await origFetch!(input, init);
      if (netRes.ok) {
        const copy = netRes.clone();
        void (async () => {
          try {
            const body = method === "HEAD" ? null : await copy.text();
            const headers: Record<string, string> = {};
            ["content-type", "content-range"].forEach((k) => {
              const v = copy.headers.get(k);
              if (v) headers[k] = v;
            });
            await set(key, { status: copy.status, headers, body, at: Date.now() } satisfies CachedRes, stores().cacheStore);
          } catch {
            /* storage full — ignore */
          }
        })();
        return netRes;
      }
      if (netRes.status < 500) return netRes;
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }

  const cached = (await get(key, stores().cacheStore).catch(() => undefined)) as CachedRes | undefined;
  if (cached) {
    return new Response(method === "HEAD" || cached.status === 204 ? null : cached.body, {
      status: cached.status,
      headers: { ...cached.headers, "x-bizbook-offline": "1" },
    });
  }
  if (netRes) return netRes;
  throw new TypeError("অফলাইন — এই তথ্য আগে কখনো খোলা হয়নি");
}

// ---------- writes ----------
function addIds(body: string | null, prefer: string): { body: string | null; rows: any[] } {
  if (!body) return { body, rows: [] };
  try {
    const parsed = JSON.parse(body);
    const isUpsert = prefer.includes("resolution=");
    const fix = (r: any) => (r && typeof r === "object" && !r.id && !isUpsert ? { ...r, id: uuid() } : r);
    const next = Array.isArray(parsed) ? parsed.map(fix) : fix(parsed);
    return { body: JSON.stringify(next), rows: Array.isArray(next) ? next : [next] };
  } catch {
    return { body, rows: [] };
  }
}

function fakeWriteResponse(method: string, url: string, h: Record<string, string>, rows: any[], body: string | null) {
  const prefer = h["prefer"] ?? "";
  const wantsRows = prefer.includes("return=representation");
  const single = (h["accept"] ?? "").includes("vnd.pgrst.object");
  const now = new Date().toISOString();
  let out: any[] = [];
  if (method === "POST") {
    out = rows.map((r) => ({ created_at: now, ...r }));
  } else if (method === "PATCH") {
    let patch: any = {};
    try {
      patch = body ? JSON.parse(body) : {};
    } catch {
      /* ignore */
    }
    const idMatch = /[?&]id=eq\.([^&]+)/.exec(url);
    out = [{ ...(idMatch ? { id: decodeURIComponent(idMatch[1]) } : {}), ...patch }];
  }
  const headers = { "content-type": "application/json", "x-bizbook-queued": "1" };
  if (!wantsRows) return new Response(null, { status: method === "POST" ? 201 : 204, headers });
  return new Response(JSON.stringify(single ? out[0] ?? null : out), {
    status: method === "POST" ? 201 : 200,
    headers,
  });
}

async function queueWrite(url: string, method: string, h: Record<string, string>, body: string | null) {
  const keep: Record<string, string> = {};
  ["prefer", "accept", "content-type", "content-profile", "accept-profile"].forEach((k) => {
    if (h[k]) keep[k] = h[k];
  });
  const item: OutboxItem = { id: `${Date.now()}_${uuid()}`, url, method, headers: keep, body, createdAt: Date.now() };
  await set(item.id, item, stores().outboxStore);
  await refreshPendingCount();
}

async function handleWrite(input: RequestInfo | URL, init: RequestInit | undefined, method: string) {
  const url = urlOf(input);
  const h = headersToObject(init?.headers);
  const rawBody = typeof init?.body === "string" ? init.body : null;

  // Keep order: if something is already waiting, new writes wait behind it.
  if (navigator.onLine && pendingCount === 0) {
    try {
      const res = await origFetch!(input, init);
      if (![502, 503, 504].includes(res.status)) return res;
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }

  const { body, rows } = method === "POST" ? addIds(rawBody, h["prefer"] ?? "") : { body: rawBody, rows: [] };
  await queueWrite(url, method, h, body);
  void flushOutbox();
  return fakeWriteResponse(method, url, h, rows, body);
}

// ---------- sync ----------
export async function flushOutbox() {
  if (flushing || !origFetch || !navigator.onLine) return;
  flushing = true;
  let sent = 0;
  try {
    const all = (await entries(stores().outboxStore)) as [string, OutboxItem][];
    all.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (all.length === 0) return;
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    for (const [k, item] of all) {
      let res: Response;
      try {
        res = await origFetch(item.url, {
          method: item.method,
          headers: { ...item.headers, apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
          body: item.body,
        });
      } catch {
        break; // still offline — try later
      }
      if (res.ok) {
        await del(k, stores().outboxStore);
        sent++;
        continue;
      }
      // Login problem or server trouble — keep it and retry later.
      if ([401, 403, 408, 429].includes(res.status) || res.status >= 500) break;
      // Other 4xx (e.g. already saved = duplicate) — can never succeed, drop it.
      console.warn("[offline] dropped queued write", res.status, await res.text().catch(() => ""));
      await del(k, stores().outboxStore);
    }
  } finally {
    flushing = false;
    await refreshPendingCount();
    if (sent > 0) window.dispatchEvent(new CustomEvent(SYNCED_EVENT, { detail: sent }));
  }
}

export async function clearOfflineCache() {
  try {
    await clear(stores().cacheStore);
  } catch {
    /* ignore */
  }
}

export function installOfflineFetch() {
  if (installed || typeof window === "undefined" || !SUPABASE_URL) return;
  installed = true;
  origFetch = window.fetch.bind(window);
  const wrapped: typeof fetch = async (input, init) => {
    const url = urlOf(input);
    if (!url.startsWith(REST_PREFIX)) return origFetch!(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method === "GET" || method === "HEAD") return handleRead(input, init, method);
    if (method === "POST" || method === "PATCH" || method === "DELETE") return handleWrite(input, init, method);
    return origFetch!(input, init);
  };
  window.fetch = wrapped;
  window.addEventListener("online", () => void flushOutbox());
  setInterval(() => void flushOutbox(), 30_000);
  void refreshPendingCount().then(() => flushOutbox());
}

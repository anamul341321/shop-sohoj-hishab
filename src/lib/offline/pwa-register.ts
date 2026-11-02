// The only place that registers the offline service worker.
// Never registers in dev, inside the editor preview, or in iframes.
const SW_URL = "/sw.js";

function isPreviewHost(host: string) {
  const previewLabel = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
  const first = host.split(".")[0] ?? "";
  const lovableish = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((d) => host.endsWith(d));
  if (lovableish && previewLabel.test(first)) return true;
  if (lovableish && /^project--.+-dev$/.test(first)) return true;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  return false;
}

async function unregisterAppSW() {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((r) => [r.active, r.waiting, r.installing].some((w) => w?.scriptURL.endsWith(SW_URL)))
        .map((r) => r.unregister()),
    );
  } catch {
    /* ignore */
  }
}

export function registerOfflineApp() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const host = window.location.hostname.toLowerCase();
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  const off = new URLSearchParams(window.location.search).get("sw") === "off";
  if (!import.meta.env.PROD || inIframe || isPreviewHost(host) || off) {
    void unregisterAppSW();
    return;
  }
  navigator.serviceWorker.register(SW_URL, { scope: "/" }).catch((e) => console.warn("[sw] register failed", e));
}

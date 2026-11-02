# Project rules

- Offline support lives in `src/lib/offline/net.ts`, which wraps `window.fetch` for database REST calls only: reads are cached in IndexedDB and served when offline/server down; writes made offline go to an ordered outbox (POST rows get client UUIDs so replays are idempotent) and flush on reconnect. Why: covers every page's reads/writes without rewriting each query.
- Keep page writes going through the generated database client (no custom fetch paths), so the offline layer can queue them.
- `useAuth` falls back to the session stored on the device when the session can't be refreshed (offline), so signed-in users aren't bounced to /auth without internet. Why: offline use must not require a token refresh.
- The service worker comes only from `vite-plugin-pwa` (generateSW, output `dist/client/sw.js`) and is registered only via `src/lib/offline/pwa-register.ts`, which refuses dev, iframes and Lovable preview hosts. Why: stale workers in preview break the editor.
- Full-account export (Excel via dynamically imported `exceljs`, PDF via a print page) lives in `src/lib/full-export.ts`; the app layout warms its queries on open so export works offline.

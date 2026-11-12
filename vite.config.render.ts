// Render-এর জন্য আলাদা বিল্ড কনফিগ — Lovable-এর নিজের Publish এই ফাইল ছুঁবেনা
// (সে vite.config.ts ব্যবহার করে, Cloudflare-এর জন্য)।
// এখানে সার্ভারটাকী Node-এর জন্য বানানো হয, কারণ Render Node চালায।
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: {
    preset: "node-server",
  },
  plugins: [
    VitePWA({
      strategies: "generateSW",
      registerType: "autoUpdate",
      injectRegister: null,
      manifest: false, // public/manifest.webmanifest ঐ জাযগা থেকেই যাবে
      filename: "sw.js",
      outDir: ".output/public",
      devOptions: { enabled: false },
      workbox: {
        globDirectory: ".output/public",
        globPatterns: ["**/*.{js,css,woff2,png,svg,ico,webmanifest}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.mode === "navigate" && !url.pathname.startsWith("/~oauth"),
            handler: "NetworkFirst",
            options: { cacheName: "pages", networkTimeoutSeconds: 5, expiration: { maxEntries: 50 } },
          },
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.googleapis.com",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-css" },
          },
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.gstatic.com",
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-files",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
});

// Render-এর জন্য আলাদা বিল্ড কনফিগ — Lovable-এর নিজের Publish এই ফাইল ছুঁবে না
// (সে vite.config.ts ব্যবহার করে, Cloudflare-এর জন্য)।
// এখানে সার্ভারটাকে Node-এর জন্য বানানো হয়, কারণ Render Node চালায়।
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: {
    preset: "node-server",
  },
});

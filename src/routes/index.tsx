import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "সহজ হিসাব — দোকান ব্যবস্থাপনা" },
      { name: "description", content: "দোকানের বিক্রি, বাকি, স্টক, ক্যাশ ও মোবাইল ব্যাংকিং হিসাব সহজে রাখুন।" },
      { property: "og:title", content: "সহজ হিসাব — দোকান ব্যবস্থাপনা" },
      { property: "og:description", content: "দোকানের বিক্রি, বাকি, স্টক, ক্যাশ ও মোবাইল ব্যাংকিং হিসাব সহজে রাখুন।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});

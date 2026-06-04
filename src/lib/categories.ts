export const CATEGORIES = [
  { v: "general", label: "সাধারণ", emoji: "📦" },
  { v: "recharge", label: "রিচার্জ / মিনিট", emoji: "📱" },
  { v: "flexiload", label: "ফ্লেক্সিলোড", emoji: "💸" },
  { v: "electric", label: "ইলেকট্রিক", emoji: "🔌" },
  { v: "card", label: "কার্ড", emoji: "💳" },
  { v: "other", label: "অন্যান্য", emoji: "🧾" },
] as const;

export type CategoryKey = typeof CATEGORIES[number]["v"];

export const categoryLabel = (v?: string | null) =>
  CATEGORIES.find((c) => c.v === v)?.label ?? "সাধারণ";

export const categoryEmoji = (v?: string | null) =>
  CATEGORIES.find((c) => c.v === v)?.emoji ?? "📦";

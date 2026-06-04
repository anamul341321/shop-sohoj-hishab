export const TELCOS = [
  { v: "robi", label: "Robi", short: "Robi", color: "bg-red-600", textColor: "text-white", hex: "#E2231A" },
  { v: "airtel", label: "Airtel", short: "Airtel", color: "bg-rose-600", textColor: "text-white", hex: "#E40000" },
  { v: "banglalink", label: "Banglalink", short: "BL", color: "bg-orange-500", textColor: "text-white", hex: "#F36F21" },
  { v: "gp", label: "Grameenphone", short: "GP", color: "bg-blue-600", textColor: "text-white", hex: "#00ADEF" },
  { v: "teletalk", label: "Teletalk", short: "TT", color: "bg-emerald-600", textColor: "text-white", hex: "#10B981" },
  { v: "skitto", label: "Skitto", short: "Skitto", color: "bg-violet-600", textColor: "text-white", hex: "#7C3AED" },
] as const;

export type TelcoKey = typeof TELCOS[number]["v"];

export function telcoLabel(v?: string | null) {
  if (!v) return "";
  return TELCOS.find((t) => t.v === v)?.label ?? v;
}

export function telcoMeta(v?: string | null) {
  return TELCOS.find((t) => t.v === v);
}

// Quick product name suggestions for recharge/card categories
export const RECHARGE_PRESETS = [
  { label: "মিনিট কার্ড", suffix: "মিনিট কার্ড" },
  { label: "MB কার্ড", suffix: "MB কার্ড" },
  { label: "রিচার্জ", suffix: "রিচার্জ" },
];

// Common card denominations (BDT)
export const CARD_AMOUNTS = [19, 20, 27, 29, 30, 39, 49, 50, 99, 100, 200, 500];

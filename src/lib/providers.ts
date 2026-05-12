export const PROVIDERS = [
  { v: "cash", label: "নগদ টাকা", color: "bg-emerald-500" },
  { v: "bkash", label: "bKash", color: "bg-pink-500" },
  { v: "nagad", label: "Nagad", color: "bg-orange-500" },
  { v: "rocket", label: "Rocket", color: "bg-purple-500" },
  { v: "upay", label: "Upay", color: "bg-blue-500" },
  { v: "other", label: "অন্যান্য", color: "bg-gray-500" },
] as const;

export type ProviderKey = typeof PROVIDERS[number]["v"];

export function providerLabel(v: string) {
  return PROVIDERS.find((p) => p.v === v)?.label ?? v;
}
export function providerColor(v: string) {
  return PROVIDERS.find((p) => p.v === v)?.color ?? "bg-gray-500";
}

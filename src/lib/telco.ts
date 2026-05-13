export const TELCOS = [
  { v: "robi", label: "Robi", color: "bg-red-500" },
  { v: "airtel", label: "Airtel", color: "bg-rose-500" },
  { v: "banglalink", label: "Banglalink", color: "bg-orange-500" },
  { v: "gp", label: "Grameenphone", color: "bg-blue-500" },
  { v: "teletalk", label: "Teletalk", color: "bg-emerald-500" },
  { v: "skitto", label: "Skitto", color: "bg-violet-500" },
] as const;

export function telcoLabel(v?: string | null) {
  if (!v) return "";
  return TELCOS.find((t) => t.v === v)?.label ?? v;
}

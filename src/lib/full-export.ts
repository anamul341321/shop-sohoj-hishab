// Full shop report: every account in one Excel file or one printable PDF page.
// Works offline too — reads go through the offline layer, which answers from
// the copy saved on the phone the last time the app was opened with internet.
import { supabase } from "@/integrations/supabase/client";
import { providerLabel } from "@/lib/providers";

type Row = Record<string, any>;
export type FullData = {
  customers: Row[];
  ledger: Row[];
  sales: Row[];
  quick: Row[];
  banking: Row[];
  b2b: Row[];
  cash: Row[];
  purchases: Row[];
  products: Row[];
  balances: Row[];
  sessions: Row[];
};

async function all(table: string, order: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table as any)
      .select("*")
      .order(order, { ascending: false })
      .range(from, from + 999);
    if (error) throw error;
    out.push(...((data as Row[]) ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function loadAllData(): Promise<FullData> {
  const [customers, ledger, sales, quick, banking, b2b, cash, purchases, products, balances, sessions] =
    await Promise.all([
      all("customers", "created_at"),
      all("customer_ledger", "created_at"),
      all("sales", "sold_at"),
      all("quick_entries", "created_at"),
      all("mobile_banking_transactions", "txn_date"),
      all("b2b_transactions", "txn_date"),
      all("cash_movements", "created_at"),
      all("purchases", "created_at"),
      all("products", "created_at"),
      all("account_balances", "sort_order"),
      all("business_sessions", "opened_at"),
    ]);
  return { customers, ledger, sales, quick, banking, b2b, cash, purchases, products, balances, sessions };
}

/** Save a fresh copy on the phone so the full report also works without internet. */
export function warmOfflineCopy() {
  if (typeof navigator !== "undefined" && navigator.onLine) loadAllData().catch(() => {});
}

// ---------- helpers ----------
const n = (v: any) => Number(v || 0);
function dt(v: any) {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}
function dOnly(v: any) {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString("en-GB");
}
const kindLabel: Record<string, string> = { credit: "বাকি নিলো", payment: "জমা দিলো" };
const quickKind: Record<string, string> = { sell: "বিক্রি", expense: "খরচ", income: "আয়", out: "খরচ", in: "আয়" };
const cashCat: Record<string, string> = { income: "আয়", expense: "খরচ", transfer: "এক খাত থেকে আরেক খাতে", adjust: "ঠিক করা" };

function summarize(d: FullData) {
  const name = new Map(d.customers.map((c) => [c.id, c.name]));
  const due = new Map<string, number>();
  d.ledger.forEach((l) => due.set(l.customer_id, (due.get(l.customer_id) ?? 0) + (l.kind === "credit" ? 1 : -1) * n(l.amount)));
  const dueList = [...due.entries()]
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ name: name.get(id) ?? "—", phone: d.customers.find((c) => c.id === id)?.phone ?? "", due: v }))
    .sort((a, b) => b.due - a.due);
  const totalDue = dueList.reduce((s, r) => s + r.due, 0);
  const balanceTotal = d.balances.reduce((s, r) => s + n(r.amount), 0);
  const salesTotal = d.sales.reduce((s, r) => s + n(r.total), 0) + d.quick.filter((q) => q.kind === "sell").reduce((s, r) => s + n(r.amount), 0);
  const profit = d.sales.reduce((s, r) => s + (n(r.sell_rate) - n(r.buy_rate)) * n(r.qty), 0);
  const purchaseTotal = d.purchases.reduce((s, r) => s + n(r.total_cost), 0);
  const commission = d.banking.reduce((s, r) => s + n(r.commission), 0);
  const stockValue = d.products.reduce((s, r) => s + n(r.buy_rate) * n(r.stock), 0);
  return { name, dueList, totalDue, balanceTotal, salesTotal, profit, purchaseTotal, commission, stockValue };
}

type Sheet = { title: string; columns: { h: string; w?: number; money?: boolean }[]; rows: any[][] };

function buildSheets(d: FullData): { summary: ReturnType<typeof summarize>; sheets: Sheet[] } {
  const s = summarize(d);
  const sheets: Sheet[] = [
    {
      title: "সারাংশ",
      columns: [{ h: "বিষয়", w: 32 }, { h: "টাকা", w: 18, money: true }],
      rows: [
        ["মোট ব্যালেন্স (হাতে + বিকাশ/নগদ)", s.balanceTotal],
        ["মোট বাকি পাওনা", s.totalDue],
        ["মোট বিক্রি", s.salesTotal],
        ["পণ্য বিক্রিতে লাভ", s.profit],
        ["মোট কেনা", s.purchaseTotal],
        ["বিকাশ/নগদ কমিশন", s.commission],
        ["স্টকের দাম (কেনা দামে)", s.stockValue],
        ["কাস্টমার সংখ্যা", d.customers.length],
      ],
    },
    {
      title: "ব্যালেন্স",
      columns: [{ h: "খাত", w: 28 }, { h: "টাকা", w: 16, money: true }, { h: "শেষ বদল", w: 22 }],
      rows: d.balances.map((b) => [b.label, n(b.amount), dt(b.updated_at)]),
    },
    {
      title: "যাদের কাছে বাকি",
      columns: [{ h: "নাম", w: 26 }, { h: "ফোন", w: 16 }, { h: "বাকি টাকা", w: 16, money: true }],
      rows: s.dueList.map((r) => [r.name, r.phone, r.due]),
    },
    {
      title: "বাকি খাতা",
      columns: [{ h: "তারিখ", w: 14 }, { h: "কাস্টমার", w: 24 }, { h: "ধরন", w: 12 }, { h: "জিনিস", w: 22 }, { h: "সিম কোম্পানি", w: 12 }, { h: "টাকা", w: 14, money: true }, { h: "মাধ্যম", w: 12 }, { h: "নোট", w: 24 }],
      rows: d.ledger.map((l) => [dOnly(l.entry_date), s.name.get(l.customer_id) ?? "", kindLabel[l.kind] ?? l.kind, l.item_name ?? "", l.telco ?? "", n(l.amount), providerLabel(l.payment_method), l.note ?? ""]),
    },
    {
      title: "কাস্টমার",
      columns: [{ h: "নাম", w: 26 }, { h: "ফোন", w: 16 }, { h: "নোট", w: 28 }, { h: "যোগের তারিখ", w: 22 }],
      rows: d.customers.map((c) => [c.name, c.phone ?? "", c.note ?? "", dt(c.created_at)]),
    },
    {
      title: "পণ্য বিক্রি",
      columns: [{ h: "সময়", w: 22 }, { h: "পণ্য", w: 24 }, { h: "পরিমাণ", w: 9 }, { h: "বিক্রি দাম", w: 12, money: true }, { h: "কেনা দাম", w: 12, money: true }, { h: "মোট", w: 12, money: true }, { h: "লাভ", w: 12, money: true }, { h: "মাধ্যম", w: 12 }],
      rows: d.sales.map((r) => [dt(r.sold_at), r.product_name, n(r.qty), n(r.sell_rate), n(r.buy_rate), n(r.total), (n(r.sell_rate) - n(r.buy_rate)) * n(r.qty), providerLabel(r.payment_method)]),
    },
    {
      title: "দ্রুত এন্ট্রি",
      columns: [{ h: "সময়", w: 22 }, { h: "নাম", w: 26 }, { h: "ধরন", w: 10 }, { h: "টাকা", w: 12, money: true }, { h: "মাধ্যম", w: 12 }, { h: "সিম", w: 10 }, { h: "নোট", w: 22 }],
      rows: d.quick.map((q) => [dt(q.created_at), q.name, quickKind[q.kind] ?? q.kind, n(q.amount), providerLabel(q.payment_method), q.telco ?? "", q.note ?? ""]),
    },
    {
      title: "বিকাশ-নগদ লেনদেন",
      columns: [{ h: "সময়", w: 22 }, { h: "কোম্পানি", w: 12 }, { h: "ধরন", w: 12 }, { h: "নম্বর", w: 16 }, { h: "টাকা", w: 12, money: true }, { h: "কমিশন", w: 10, money: true }, { h: "নোট", w: 22 }],
      rows: d.banking.map((b) => [dt(b.txn_date), providerLabel(b.provider), b.type === "cash_in" ? "ক্যাশ ইন" : b.type === "cash_out" ? "ক্যাশ আউট" : b.type, b.customer_number ?? "", n(b.amount), n(b.commission), b.note ?? ""]),
    },
    {
      title: "B2B",
      columns: [{ h: "সময়", w: 22 }, { h: "কোম্পানি", w: 12 }, { h: "দিক", w: 10 }, { h: "টাকা", w: 12, money: true }, { h: "অবস্থা", w: 12 }, { h: "রেফারেন্স", w: 16 }, { h: "নোট", w: 22 }],
      rows: d.b2b.map((b) => [dt(b.txn_date), providerLabel(b.provider), b.direction === "sent" ? "পাঠানো" : "পাওয়া", n(b.amount), b.status, b.reference ?? "", b.note ?? ""]),
    },
    {
      title: "টাকার আসা-যাওয়া",
      columns: [{ h: "সময়", w: 22 }, { h: "খাত", w: 18 }, { h: "কোথা থেকে/কোথায়", w: 20 }, { h: "ধরন", w: 18 }, { h: "টাকা (+/-)", w: 14, money: true }, { h: "নোট", w: 24 }],
      rows: d.cash.map((c) => [dt(c.created_at), c.account_key ?? "", c.counter_account ?? "", cashCat[c.category] ?? c.category, n(c.amount), c.note ?? ""]),
    },
    {
      title: "কেনা",
      columns: [{ h: "তারিখ", w: 14 }, { h: "জিনিস", w: 24 }, { h: "ধরন", w: 12 }, { h: "সিম", w: 10 }, { h: "কার কাছ থেকে", w: 18 }, { h: "পরিমাণ", w: 9 }, { h: "দাম", w: 12, money: true }, { h: "মোট", w: 12, money: true }, { h: "মাধ্যম", w: 12 }],
      rows: d.purchases.map((p) => [dOnly(p.purchase_date), p.name, p.category, p.telco ?? "", p.supplier ?? "", n(p.qty), n(p.unit_cost), n(p.total_cost), providerLabel(p.payment_method)]),
    },
    {
      title: "স্টক",
      columns: [{ h: "পণ্য", w: 26 }, { h: "ধরন", w: 12 }, { h: "কেনা দাম", w: 12, money: true }, { h: "বিক্রি দাম", w: 12, money: true }, { h: "স্টক", w: 9 }, { h: "নোট", w: 22 }],
      rows: d.products.map((p) => [p.name, p.category, n(p.buy_rate), n(p.sell_rate), n(p.stock), p.note ?? ""]),
    },
    {
      title: "দোকান খোলা-বন্ধ",
      columns: [{ h: "তারিখ", w: 14 }, { h: "অবস্থা", w: 10 }, { h: "খোলা", w: 22 }, { h: "বন্ধ", w: 22 }],
      rows: d.sessions.map((x) => [dOnly(x.session_date), x.status === "open" ? "চালু" : "বন্ধ", dt(x.opened_at), dt(x.closed_at)]),
    },
  ];
  return { summary: s, sheets };
}

function fileStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// ---------- Excel ----------
export async function buildExcel(d: FullData, businessName?: string | null): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = businessName || "BizBook";
  const { sheets } = buildSheets(d);
  for (const sh of sheets) {
    const ws = wb.addWorksheet(sh.title.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = sh.columns.map((c) => ({ header: c.h, width: c.w ?? 14 }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB8923A" } };
    sh.rows.forEach((r) => ws.addRow(r));
    sh.columns.forEach((c, i) => {
      if (c.money) ws.getColumn(i + 1).numFmt = "#,##0.##";
    });
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function excelFileName() {
  return `BizBook-hisab-${fileStamp()}.xlsx`;
}

// ---------- PDF (print page) ----------
const esc = (v: any) =>
  String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const money = (v: number) => `৳ ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(v)}`;

export function buildPdfHtml(d: FullData, businessName?: string | null) {
  const { summary: s, sheets } = buildSheets(d);
  const cards = [
    ["মোট ব্যালেন্স", s.balanceTotal],
    ["মোট বাকি পাওনা", s.totalDue],
    ["মোট বিক্রি", s.salesTotal],
    ["পণ্যে লাভ", s.profit],
    ["মোট কেনা", s.purchaseTotal],
    ["কমিশন", s.commission],
  ]
    .map(([l, v]) => `<div class="card"><div class="l">${esc(l)}</div><div class="v">${money(Number(v))}</div></div>`)
    .join("");
  const tables = sheets
    .slice(1)
    .filter((sh) => sh.rows.length > 0)
    .map(
      (sh) => `<section><h2>${esc(sh.title)} <span>(${sh.rows.length})</span></h2>
      <table><thead><tr>${sh.columns.map((c) => `<th>${esc(c.h)}</th>`).join("")}</tr></thead>
      <tbody>${sh.rows
        .map((r) => `<tr>${r.map((v, i) => `<td class="${sh.columns[i]?.money ? "num" : ""}">${sh.columns[i]?.money ? money(Number(v)) : esc(v)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table></section>`,
    )
    .join("");
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(businessName || "BizBook")} — পুরো হিসাব ${fileStamp()}</title>
<style>
@page{size:A4;margin:10mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:"Hind Siliguri","Noto Sans Bengali",system-ui,sans-serif;color:#3a2f22;background:#faf8f5;margin:0;padding:16px}
header{background:linear-gradient(135deg,#c9a84c,#a8842f);color:#fff;border-radius:16px;padding:18px 20px;margin-bottom:14px}
header h1{margin:0;font-size:22px}header p{margin:4px 0 0;opacity:.9;font-size:13px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}
.card{background:#fff;border:1px solid #eadfca;border-radius:12px;padding:10px}
.card .l{font-size:11px;color:#8b7355}.card .v{font-size:17px;font-weight:700;margin-top:2px}
section{margin-bottom:16px;break-inside:auto}
h2{font-size:15px;margin:0 0 6px;color:#8b6a1f}h2 span{font-weight:400;color:#8b7355;font-size:12px}
table{width:100%;border-collapse:collapse;background:#fff;font-size:10.5px}
th{background:#f3ead6;text-align:left;padding:5px 6px;border-bottom:1px solid #e2d4b4}
td{padding:4px 6px;border-bottom:1px solid #f1e9d9;vertical-align:top}
tr{break-inside:avoid}td.num{text-align:right;white-space:nowrap}
.bar{position:sticky;top:0;display:flex;gap:8px;justify-content:flex-end;margin-bottom:10px}
.bar button{background:#b8923a;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-size:15px;font-family:inherit}
@media print{.bar{display:none}body{background:#fff;padding:0}}
</style></head><body>
<div class="bar"><button onclick="window.print()">PDF সেভ / প্রিন্ট</button></div>
<header><h1>${esc(businessName || "আমার দোকান")} — পুরো হিসাব</h1><p>তৈরির সময়: ${esc(dt(new Date()))}</p></header>
<div class="cards">${cards}</div>
${tables}
<script>setTimeout(function(){try{window.print()}catch(e){}},700)</script>
</body></html>`;
}

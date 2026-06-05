import { supabase } from "@/integrations/supabase/client";
import { providerLabel } from "@/lib/providers";
import { telcoLabel } from "@/lib/telco";

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function esc(s: any) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function dateStr(d: string | Date) {
  return new Date(d).toLocaleString("bn-BD", { dateStyle: "short", timeStyle: "short" });
}

export async function exportBakiReport(opts: { businessName?: string | null } = {}) {
  const { data: customers, error: e1 } = await supabase
    .from("customers")
    .select("*")
    .order("created_at", { ascending: false });
  if (e1) throw e1;
  const { data: ledger, error: e2 } = await supabase
    .from("customer_ledger")
    .select("*")
    .order("created_at", { ascending: false });
  if (e2) throw e2;

  const byCust = new Map<string, any[]>();
  for (const r of ledger ?? []) {
    const arr = byCust.get(r.customer_id) ?? [];
    arr.push(r);
    byCust.set(r.customer_id, arr);
  }

  let grandBaki = 0;
  let grandPaid = 0;
  let grandCredit = 0;

  const cards = (customers ?? [])
    .map((c: any) => {
      const rows = byCust.get(c.id) ?? [];
      const credit = rows.filter((r) => r.kind === "credit").reduce((s, r) => s + Number(r.amount), 0);
      const paid = rows.filter((r) => r.kind === "payment").reduce((s, r) => s + Number(r.amount), 0);
      const bal = credit - paid;
      grandCredit += credit;
      grandPaid += paid;
      grandBaki += Math.max(0, bal);

      const isPaid = bal <= 0 && credit > 0;
      const statusBadge = isPaid
        ? `<span class="badge paid">পরিশোধিত</span>`
        : bal > 0
        ? `<span class="badge due">বাকি ৳${fmt(bal)}</span>`
        : bal < 0
        ? `<span class="badge advance">অগ্রিম ৳${fmt(-bal)}</span>`
        : `<span class="badge none">কোনো লেনদেন নেই</span>`;

      const avatar = c.photo_url
        ? `<img src="${esc(c.photo_url)}" alt="${esc(c.name)}" crossorigin="anonymous" />`
        : `<div class="initial">${esc((c.name?.[0] ?? "?").toUpperCase())}</div>`;

      const rowsHtml = rows.length
        ? rows
            .map((r) => {
              const isCredit = r.kind === "credit";
              return `<tr>
                <td>${esc(dateStr(r.created_at))}</td>
                <td>${esc(r.item_name || (isCredit ? "বাকি" : "পরিশোধ"))}${
                r.telco ? `<div class="muted">${esc(telcoLabel(r.telco))}</div>` : ""
              }</td>
                <td>${esc(providerLabel(r.payment_method))}</td>
                <td class="num ${isCredit ? "neg" : "pos"}">${isCredit ? "+" : "-"}৳${fmt(Number(r.amount))}</td>
              </tr>`;
            })
            .join("")
        : `<tr><td colspan="4" class="muted center">কোনো লেনদেন নেই</td></tr>`;

      return `
      <section class="card">
        <header class="card-head">
          <div class="avatar">${avatar}</div>
          <div class="who">
            <h2>${esc(c.name)}</h2>
            ${c.phone ? `<p class="muted">📞 ${esc(c.phone)}</p>` : ""}
          </div>
          ${statusBadge}
        </header>
        <div class="summary">
          <div><span>মোট বাকি</span><b>৳${fmt(credit)}</b></div>
          <div><span>পরিশোধ</span><b class="pos">৳${fmt(paid)}</b></div>
          <div><span>বর্তমান</span><b class="${bal > 0 ? "neg" : "pos"}">৳${fmt(Math.abs(bal))}</b></div>
        </div>
        <table>
          <thead><tr><th>তারিখ</th><th>বিবরণ</th><th>মাধ্যম</th><th class="num">টাকা</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </section>`;
    })
    .join("");

  const today = new Date().toLocaleDateString("bn-BD", { dateStyle: "full" });
  const biz = esc(opts.businessName || "আমার দোকান");

  const html = `<!doctype html>
<html lang="bn"><head><meta charset="utf-8" />
<title>বাকির হিসাব — ${biz}</title>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Hind Siliguri', system-ui, sans-serif; margin: 0; padding: 24px; background: #faf8f5; color: #3d3528; }
  .page-head { background: linear-gradient(135deg, #c9a84c, #e8c878); color: #fff; padding: 24px; border-radius: 16px; margin-bottom: 20px; box-shadow: 0 6px 24px -6px rgba(201,168,76,.4); }
  .page-head h1 { margin: 0 0 4px; font-size: 26px; }
  .page-head p { margin: 0; opacity: .92; font-size: 13px; }
  .totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 16px; }
  .totals div { background: rgba(255,255,255,.18); border-radius: 10px; padding: 10px 12px; }
  .totals span { display:block; font-size: 11px; opacity:.9; }
  .totals b { font-size: 18px; }
  .card { background: #fff; border-radius: 14px; padding: 16px; margin-bottom: 16px; box-shadow: 0 2px 12px -2px rgba(120,90,40,.12); page-break-inside: avoid; break-inside: avoid; }
  .card-head { display:flex; align-items:center; gap: 12px; margin-bottom: 12px; }
  .avatar { width: 54px; height: 54px; border-radius: 50%; overflow: hidden; background: linear-gradient(135deg,#c9a84c,#e8c878); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size: 20px; flex-shrink:0; }
  .avatar img { width:100%; height:100%; object-fit:cover; }
  .who { flex: 1; min-width: 0; }
  .who h2 { margin:0; font-size: 17px; }
  .muted { color: #8b7355; font-size: 11px; margin: 2px 0 0; }
  .badge { padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space:nowrap; }
  .badge.paid { background:#dcfce7; color:#15803d; }
  .badge.due  { background:#fee2e2; color:#b91c1c; }
  .badge.advance { background:#dbeafe; color:#1d4ed8; }
  .badge.none { background:#f1ede6; color:#8b7355; }
  .summary { display:grid; grid-template-columns: repeat(3,1fr); gap:8px; margin-bottom: 12px; }
  .summary > div { background:#faf6ee; border-radius: 10px; padding: 8px 10px; }
  .summary span { display:block; font-size: 10px; color:#8b7355; }
  .summary b { font-size: 15px; }
  table { width:100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 8px 6px; border-bottom: 1px solid #f1ede6; text-align:left; }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color:#8b7355; font-weight:600; }
  .num { text-align:right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .center { text-align:center; }
  .pos { color: #15803d; }
  .neg { color: #b91c1c; }
  .footer { text-align:center; font-size: 11px; color:#8b7355; margin-top: 24px; padding-top: 12px; border-top: 1px dashed #d9cfbf; }
  .toolbar { position: sticky; top: 0; background: #faf8f5; padding: 8px 0 14px; display:flex; gap:8px; z-index: 10; }
  .toolbar button { background: #c9a84c; color:#fff; border:0; padding: 10px 18px; border-radius: 10px; font-weight:600; cursor:pointer; font-family: inherit; font-size: 14px; }
  .toolbar button.alt { background:#fff; color:#8b7355; border:1px solid #d9cfbf; }
  @media print {
    body { background:#fff; padding: 0; }
    .toolbar { display: none; }
    .page-head { box-shadow: none; }
    .card { box-shadow: none; border: 1px solid #ece5d5; }
  }
</style></head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">🖨️ প্রিন্ট / PDF সংরক্ষণ</button>
    <button class="alt" onclick="window.close()">বন্ধ</button>
  </div>
  <div class="page-head">
    <h1>📒 বাকির পূর্ণ হিসাব</h1>
    <p>${biz} • ${esc(today)}</p>
    <div class="totals">
      <div><span>মোট গ্রাহক</span><b>${customers?.length ?? 0} জন</b></div>
      <div><span>মোট বাকি</span><b>৳ ${fmt(grandBaki)}</b></div>
      <div><span>মোট পরিশোধ</span><b>৳ ${fmt(grandPaid)}</b></div>
    </div>
  </div>
  ${cards || `<p class="muted center">কোনো গ্রাহক নেই</p>`}
  <div class="footer">তৈরি হয়েছে ${esc(new Date().toLocaleString("bn-BD"))} • মোট বাকি: ৳${fmt(grandCredit)} | পরিশোধ: ৳${fmt(grandPaid)}</div>
</body></html>`;

  const w = window.open("", "_blank");
  if (!w) throw new Error("পপ-আপ অনুমতি দিন");
  w.document.open();
  w.document.write(html);
  w.document.close();
}

// ---------------- Single-customer premium share card ----------------

export async function exportCustomerBaki(opts: {
  customerId: string;
  businessName?: string | null;
  mode?: "print" | "share"; // share => try Web Share, else download
}) {
  const { customerId } = opts;
  const { data: c, error: e1 } = await supabase.from("customers").select("*").eq("id", customerId).single();
  if (e1) throw e1;
  const { data: rows, error: e2 } = await supabase
    .from("customer_ledger")
    .select("*")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });
  if (e2) throw e2;

  const credit = (rows ?? []).filter((r) => r.kind === "credit").reduce((s, r) => s + Number(r.amount), 0);
  const paid = (rows ?? []).filter((r) => r.kind === "payment").reduce((s, r) => s + Number(r.amount), 0);
  const bal = credit - paid;
  const isPaid = bal <= 0 && credit > 0;
  const status = isPaid
    ? { label: "পরিশোধিত", cls: "paid" }
    : bal > 0
    ? { label: "এখন বাকি", cls: "due" }
    : bal < 0
    ? { label: "অগ্রিম জমা", cls: "adv" }
    : { label: "কোনো লেনদেন নেই", cls: "none" };

  const avatar = c.photo_url
    ? `<img src="${esc(c.photo_url)}" alt="${esc(c.name)}" crossorigin="anonymous" />`
    : `<div class="initial">${esc((c.name?.[0] ?? "?").toUpperCase())}</div>`;

  const rowsHtml = (rows ?? []).length
    ? (rows ?? [])
        .map((r) => {
          const isCredit = r.kind === "credit";
          return `<tr>
            <td><div class="dot ${isCredit ? "neg" : "pos"}">${isCredit ? "↑" : "↓"}</div></td>
            <td>
              <div class="t">${esc(r.item_name || (isCredit ? "বাকি" : "পরিশোধ"))}</div>
              <div class="m">${esc(providerLabel(r.payment_method))}${r.telco ? " • " + esc(telcoLabel(r.telco)) : ""} • ${esc(dateStr(r.created_at))}</div>
            </td>
            <td class="num ${isCredit ? "neg" : "pos"}">${isCredit ? "+" : "−"}৳${fmt(Number(r.amount))}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="3" class="muted center" style="padding:20px">কোনো লেনদেন নেই</td></tr>`;

  const biz = esc(opts.businessName || "আমার দোকান");
  const today = new Date().toLocaleDateString("bn-BD", { dateStyle: "full" });
  const headTint = status.cls === "paid" ? "#15803d,#22c55e" : status.cls === "adv" ? "#1d4ed8,#3b82f6" : "#b45309,#d97706";

  const html = `<!doctype html>
<html lang="bn"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(c.name)} — বাকির হিসাব</title>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  *{box-sizing:border-box}
  body{font-family:'Hind Siliguri',system-ui,sans-serif;margin:0;padding:20px;background:linear-gradient(135deg,#f5efe2,#faf6ec);color:#2b2418;min-height:100vh}
  .wrap{max-width:520px;margin:0 auto}
  .toolbar{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
  .toolbar button{flex:1 1 30%;background:#1f2937;color:#fff;border:0;padding:11px 14px;border-radius:12px;font-weight:600;cursor:pointer;font-family:inherit;font-size:14px}
  .toolbar button.dl{background:linear-gradient(135deg,#c9a84c,#e8c878);color:#fff}
  .toolbar button.alt{background:#fff;color:#6b5b3e;border:1px solid #d9cfbf}
  .card{background:#fff;border-radius:24px;overflow:hidden;box-shadow:0 24px 60px -22px rgba(80,55,15,.45),0 4px 14px -4px rgba(120,90,40,.18);position:relative}
  .hero{padding:22px 22px 24px;background:linear-gradient(135deg,${headTint});color:#fff;position:relative;overflow:hidden}
  .hero::before{content:"";position:absolute;inset:-40% -10% auto auto;width:300px;height:300px;background:radial-gradient(circle,rgba(255,255,255,.28),transparent 65%);border-radius:50%}
  .hero::after{content:"";position:absolute;inset:auto auto -55% -15%;width:280px;height:280px;background:radial-gradient(circle,rgba(255,255,255,.18),transparent 65%);border-radius:50%}
  .brand{position:relative;display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:18px}
  .brand .biz{font-weight:700;letter-spacing:.02em}
  .brand .tag{background:rgba(255,255,255,.22);padding:5px 11px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid rgba(255,255,255,.3)}
  .who{position:relative;display:flex;align-items:center;gap:14px;margin-bottom:20px}
  .avatar{width:60px;height:60px;border-radius:50%;overflow:hidden;background:rgba(255,255,255,.25);border:3px solid rgba(255,255,255,.65);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;flex-shrink:0}
  .avatar img{width:100%;height:100%;object-fit:cover}
  .who h1{margin:0;font-size:22px;font-weight:700;line-height:1.15}
  .who p{margin:3px 0 0;font-size:13px;opacity:.95}
  .amount{position:relative;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);backdrop-filter:blur(6px);border-radius:18px;padding:14px 18px;text-align:center}
  .amount small{display:block;font-size:11px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;opacity:.92}
  .amount b{display:block;font-size:38px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums;line-height:1.1;text-shadow:0 2px 8px rgba(0,0,0,.18)}
  .body{padding:20px 22px 22px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}
  .stat{background:#faf6ee;border-radius:14px;padding:12px 14px;border:1px solid #f1ead7}
  .stat span{display:block;font-size:11px;color:#8b7355;font-weight:600}
  .stat b{display:block;font-size:18px;margin-top:2px;font-variant-numeric:tabular-nums}
  .pos{color:#15803d}.neg{color:#b91c1c}
  .section-t{font-size:12px;color:#8b7355;font-weight:600;letter-spacing:.06em;text-transform:uppercase;margin:0 0 8px}
  table{width:100%;border-collapse:collapse}
  td{padding:10px 6px;border-bottom:1px solid #f3ecd9;vertical-align:middle}
  .dot{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#fff}
  .dot.neg{background:#dc2626}.dot.pos{background:#16a34a}
  .t{font-size:13px;font-weight:600}.m{font-size:10.5px;color:#8b7355;margin-top:2px}
  .num{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;font-size:14px}
  .footer{margin-top:18px;padding-top:14px;border-top:1px dashed #d9cfbf;text-align:center;font-size:11px;color:#8b7355}
  .footer b{color:#2b2418}
  .muted{color:#8b7355}.center{text-align:center}
  @media print{
    body{background:#fff;padding:0}
    .toolbar{display:none}
    .card{box-shadow:none;border:1px solid #ece5d5;border-radius:0}
  }
</style>
<script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>
</head>
<body><div class="wrap">
  <div class="toolbar">
    <button onclick="window.print()">🖨️ প্রিন্ট / PDF</button>
    <button class="dl" id="dl">⬇️ ছবি ডাউনলোড</button>
    <button class="alt" onclick="window.close()">বন্ধ</button>
  </div>
  <article class="card" id="card">
    <div class="hero">
      <div class="brand"><span class="biz">📒 ${biz}</span><span class="tag">${esc(status.label)}</span></div>
      <div class="who">
        <div class="avatar">${avatar}</div>
        <div>
          <h1>${esc(c.name)}</h1>
          ${c.phone ? `<p>📞 ${esc(c.phone)}</p>` : ""}
        </div>
      </div>
      <div class="amount"><small>${esc(status.label)}</small><b>৳ ${fmt(Math.abs(bal))}</b></div>
    </div>
    <div class="body">
      <div class="grid">
        <div class="stat"><span>মোট বাকি</span><b class="neg">৳ ${fmt(credit)}</b></div>
        <div class="stat"><span>মোট পরিশোধ</span><b class="pos">৳ ${fmt(paid)}</b></div>
      </div>
      <p class="section-t">লেনদেন (${(rows ?? []).length})</p>
      <table><tbody>${rowsHtml}</tbody></table>
      <div class="footer">তৈরি হয়েছে <b>${esc(today)}</b><br/>${biz}</div>
    </div>
  </article>
</div>
<script>
  document.getElementById('dl').addEventListener('click', async function(){
    var btn = this; var orig = btn.textContent; btn.textContent = '⏳ প্রস্তুত হচ্ছে...';
    try {
      var node = document.getElementById('card');
      var canvas = await html2canvas(node, { backgroundColor: '#ffffff', scale: 2, useCORS: true, logging: false });
      var blob = await new Promise(function(res){ canvas.toBlob(res, 'image/png'); });
      var name = ${JSON.stringify("baki-" + (c.name || "customer"))} + '.png';
      if (navigator.canShare && blob) {
        var file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: 'বাকির হিসাব' }); btn.textContent = orig; return; } catch(e){}
        }
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
    } catch(e){ alert('ডাউনলোড ব্যর্থ: ' + e.message); }
    btn.textContent = orig;
  });
</script>
</body></html>`;

  const w = window.open("", "_blank");
  if (!w) throw new Error("পপ-আপ অনুমতি দিন");
  w.document.open();
  w.document.write(html);
  w.document.close();
}

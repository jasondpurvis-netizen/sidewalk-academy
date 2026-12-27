// Supabase Edge Function: toast-sync
// Pulls hourly sales (from Orders) and clock punches (from Labor timesheets) out of Toast
// and writes them into the same `day_items` table the scheduler already reads.
//
// Runs nightly (via a scheduled cron) for "yesterday", or a date range for a one-time backfill:
//   POST .../toast-sync                       -> yesterday
//   POST .../toast-sync  { "from":"2025-01-01", "to":"2025-01-31" }  -> backfill a range (31 days at most per call)
//   add "salesOnly": true to skip the punches
//
// SECRETS (set once in Supabase - Project Settings - Edge Functions - Secrets - never in code):
//   TOAST_CLIENT_ID, TOAST_CLIENT_SECRET, TOAST_RESTAURANT_GUID, TOAST_TZ (e.g. America/Phoenix)
//   TENANT_ID (optional: the restaurant these sales belong to)
// Provided automatically by Supabase: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//
// Sales are pulled one BUSINESS DATE at a time and each call writes only the dates it was asked for.
// The earlier version asked Toast for a time window, which returns orders by when they were last
// touched, so a later run replaced a whole day with the few orders that had been modified since.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TOAST_HOST = "https://ws-api.toasttab.com";

// Allow the app / a browser test to call this and read the response.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const env = (k: string) => Deno.env.get(k) ?? "";
const supa = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const TENANT = env("TENANT_ID") || "11111111-1111-1111-1111-111111111111";

// --- Toast auth: exchange client id/secret for a short-lived bearer token ---
async function toastToken(): Promise<string> {
  const r = await fetch(`${TOAST_HOST}/authentication/v1/authentication/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: env("TOAST_CLIENT_ID"),
      clientSecret: env("TOAST_CLIENT_SECRET"),
      userAccessType: "TOAST_MACHINE_CLIENT",
    }),
  });
  if (!r.ok) throw new Error(`Toast auth failed: ${r.status} ${await r.text()}`);
  const j = await r.json();
  return j.token?.accessToken ?? j.accessToken;
}

function toastHeaders(token: string) {
  return {
    "Authorization": `Bearer ${token}`,
    "Toast-Restaurant-External-ID": env("TOAST_RESTAURANT_GUID"),
    "Content-Type": "application/json",
  };
}

// Return the local hour (0-23) and YYYY-MM-DD date for an ISO timestamp, in the restaurant tz.
function localParts(iso: string) {
  const tz = env("TOAST_TZ") || "America/Phoenix";
  const d = new Date(iso);
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) parts[p.type] = p.value;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: parseInt(parts.hour, 10) % 24 };
}

function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(from + "T12:00:00Z");
  const end = new Date(to + "T12:00:00Z");
  while (d <= end && out.length < 31) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

// --- Orders -> hourly net sales, one business date at a time ---
async function syncSales(token: string, from: string, to: string) {
  const errs: string[] = [];
  const totals: Record<string, { total: number; txns: number }> = {};
  for (const date of datesBetween(from, to)) {
    const byHour: Record<number, number> = {};
    const byHourTxns: Record<number, number> = {};
    let page = 1;
    while (true) {
      const url = `${TOAST_HOST}/orders/v2/ordersBulk?businessDate=${date.replace(/-/g, "")}&pageSize=100&page=${page}`;
      const r = await fetch(url, { headers: toastHeaders(token) });
      if (!r.ok) throw new Error(`Orders ${date} ${r.status}: ${await r.text()}`);
      const orders = await r.json();
      if (!Array.isArray(orders) || orders.length === 0) break;
      for (const o of orders) {
        if (o.voided || o.deleted) continue;
        const when = o.openedDate || o.paidDate || o.createdDate;
        if (!when) continue;
        const { hour } = localParts(when);
        // net sales = sum of check amounts (pre-tax, pre-tip); transactions = count of non-voided checks
        let net = 0;
        let txns = 0;
        for (const c of (o.checks || [])) {
          if (c.voided || c.deleted) continue;
          // gift card sales are deferred revenue, not net sales: Toast leaves them out of Net sales
          let amt = Number(c.amount || 0);
          for (const sel of (c.selections || [])) { if (sel.deferred && !sel.voided) amt -= Number(sel.price || 0); }
          net += amt;
          txns += 1;
        }
        if (!txns) continue;
        byHour[hour] = (byHour[hour] || 0) + net;
        byHourTxns[hour] = (byHourTxns[hour] || 0) + txns;
      }
      if (orders.length < 100) break;
      page++;
    }
    const total = Object.values(byHour).reduce((a, b) => a + b, 0);
    const txns = Object.values(byHourTxns).reduce((a, b) => a + b, 0);
    totals[date] = { total: Math.round(total * 100) / 100, txns };
    const del = await supa.from("day_items").delete().eq("kind", "hourly").eq("on_date", date).eq("tenant_id", TENANT);
    if (del.error) { errs.push(`hourly ${date}: ${del.error.message}`); continue; }
    if (!txns) continue; // closed day: nothing to store
    const ins = await supa.from("day_items").insert({ kind: "hourly", on_date: date, title: date, tenant_id: TENANT, detail: JSON.stringify({ byHour, total, byHourTxns, txns }) });
    if (ins.error) errs.push(`hourly ${date}: ${ins.error.message}`);
  }
  return { days: Object.keys(totals).length, totals, errs };
}

// --- Labor time entries -> clock punches (kind='punch'), per person per day ---
async function syncPunches(token: string, from: string, to: string) {
  const url = `${TOAST_HOST}/labor/v1/timeEntries?startDate=${from}T00:00:00.000Z&endDate=${to}T23:59:59.999Z`;
  const r = await fetch(url, { headers: toastHeaders(token) });
  if (!r.ok) throw new Error(`Labor ${r.status}: ${await r.text()}`);
  const entries = await r.json();
  const byDayPerson: Record<string, Record<string, { in: string; out: string | null }[]>> = {};
  for (const e of (entries || [])) {
    const inAt = e.inDate || e.businessDate;
    if (!inAt) continue;
    const { date } = localParts(inAt);
    const name = [e.employeeReference?.firstName, e.employeeReference?.lastName].filter(Boolean).join(" ") || e.employeeReference?.guid || "Unknown";
    ((byDayPerson[date] = byDayPerson[date] || {})[name] = byDayPerson[date][name] || []).push({ in: inAt, out: e.outDate || null });
  }
  let n = 0; const errs: string[] = [];
  for (const date of Object.keys(byDayPerson)) {
    for (const name of Object.keys(byDayPerson[date])) {
      await supa.from("day_items").delete().eq("kind", "punch").eq("on_date", date).eq("title", name).eq("tenant_id", TENANT);
      const ins = await supa.from("day_items").insert({ kind: "punch", on_date: date, title: name, tenant_id: TENANT, detail: JSON.stringify({ sessions: byDayPerson[date][name] }) });
      if (ins.error) errs.push(`punch ${date} ${name}: ${ins.error.message}`);
      n++;
    }
  }
  return { n, errs };
}

Deno.serve(async (req) => {
  // CORS preflight - never does any work.
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    let from: string, to: string;
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    if (body.from && body.to) { from = body.from; to = body.to; }
    else { // default: yesterday (restaurant tz)
      const y = new Date(Date.now() - 24 * 3600 * 1000);
      const d = localParts(y.toISOString()).date; from = d; to = d;
    }
    const token = await toastToken();
    const s = await syncSales(token, from, to);
    const p = body.salesOnly ? { n: 0, errs: [] as string[] } : await syncPunches(token, from, to);
    return new Response(JSON.stringify({ ok: true, from, to, salesDays: s.days, totals: s.totals, punchRecords: p.n, saveErrors: [...s.errs, ...p.errs] }), { headers: { ...CORS, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
  }
});

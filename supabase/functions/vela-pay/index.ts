// Vela Pay: starts a Vela Premium payment on the website with PayHere (pay each time: 1 month or 1 year).
// The page asks this server for a signed checkout; the price is set here, never by the page. The page then sends
// the person to PayHere's own payment page. PayHere tells vela-pay-notify when the payment went through.
//
// Actions (POST JSON):
//   { action: "config" }                         -> { ready, sandbox }   payments set up? test or real?
//   { action: "start", plan, zone, buyer: {...} } -> { url, fields, order_id }   needs a signed-in person
//   zone "LK" pays in rupees (Rs. 249 / Rs. 2,690); any other zone pays in US dollars ($1.49 / $14.99).
//
// Edge Function secrets (Supabase -> Edge Functions -> Secrets). Never put them in code:
//   PAYHERE_MERCHANT_ID   from PayHere -> Integrations
//   PAYHERE_SECRET        the Merchant Secret PayHere shows next to vela-money.app (Integrations)
//   PAYHERE_SANDBOX       "1" while testing with a sandbox.payhere.lk account; remove it (or "0") for real payments
//
// Deploy: npx supabase functions deploy vela-pay --project-ref <project-ref>
import { checkoutHash, CHECKOUT_URL, money, PLANS, priceFor } from "../_shared/payhere.ts";

const MERCHANT = (Deno.env.get("PAYHERE_MERCHANT_ID") ?? "").trim();
const SECRET = (Deno.env.get("PAYHERE_SECRET") ?? "").trim();
const SANDBOX = (Deno.env.get("PAYHERE_SANDBOX") ?? "") === "1";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SITE = "https://vela-money.app";
const ALLOWED = [SITE, "http://localhost:5510"];

const cors = (req: Request) => {
  const o = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED.includes(o) ? o : SITE,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};

// The signed-in person from their login token (Supabase checks the token before this code runs).
const who = (req: Request): { id: string; email: string } | null => {
  try {
    const part = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").split(".")[1];
    const j = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof j.sub === "string" && j.role === "authenticated" ? { id: j.sub, email: String(j.email ?? "") } : null;
  } catch {
    return null;
  }
};

// PayHere refuses emojis, script tags and odd characters, so names and addresses are kept to plain text.
const plain = (v: unknown, max: number) => String(v ?? "").replace(/[<>{}\[\]`\\]/g, "").replace(/[^\p{L}\p{M}\p{N} .,'\/#&()\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, max);
const phoneOk = (p: string) => /^\+?[0-9]{9,15}$/.test(p);

// At most 8 payments started per person per hour (kept while this server stays warm).
const starts = new Map<string, number[]>();
const allow = (id: string) => {
  const now = Date.now();
  const list = (starts.get(id) ?? []).filter((t) => now - t < 3600_000);
  if (list.length >= 8) return false;
  list.push(now);
  starts.set(id, list);
  return true;
};

const rest = (path: string, init: RequestInit) =>
  fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SB_SERVICE, Authorization: `Bearer ${SB_SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });

Deno.serve(async (req) => {
  const head = cors(req);
  const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...head, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: head });
  if (req.method !== "POST") return send({ error: "Use POST" }, 405);
  const ready = !!(MERCHANT && SECRET && SB_URL && SB_SERVICE);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty */ }

  if (body.action === "config") return send({ ready, sandbox: SANDBOX });
  if (body.action !== "start") return send({ error: "Unknown action" }, 400);
  if (!ready) return send({ error: "Payments aren't set up yet." }, 503);

  const user = who(req);
  if (!user) return send({ error: "Sign in first, so Premium stays with your account." }, 401);
  const plan = PLANS[String(body.plan)];
  if (!plan) return send({ error: "Pick a plan." }, 400);
  const b = (body.buyer ?? {}) as Record<string, unknown>;
  const buyer = {
    first_name: plain(b.first_name, 50),
    last_name: plain(b.last_name, 50),
    phone: String(b.phone ?? "").replace(/[\s()-]/g, "").slice(0, 16),
    address: plain(b.address, 100),
    city: plain(b.city, 50),
    country: plain(b.country, 50) || "Sri Lanka",
  };
  const email = (user.email || String(b.email ?? "")).trim().slice(0, 100);
  if (!buyer.first_name || !buyer.last_name) return send({ error: "Type your first and last name." }, 400);
  if (!phoneOk(buyer.phone)) return send({ error: "Type a phone number, like 0771234567." }, 400);
  if (!buyer.address || !buyer.city) return send({ error: "Type your address and city." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send({ error: "Your account has no email address." }, 400);
  if (!allow(user.id)) return send({ error: "Too many tries. Wait a while, then try again." }, 429);

  // Premium for life (a gift from Vela): there is nothing to buy, so no order is made.
  try {
    const has = await rest(`vela_premium?user_id=eq.${encodeURIComponent(user.id)}&select=plan`, { method: "GET" });
    const rows = has.ok ? await has.json() : [];
    if (Array.isArray(rows) && rows[0] && rows[0].plan === "life") return send({ error: "You have Vela Premium for life. There is nothing to pay." }, 409);
  } catch { /* can't tell: carry on, a payment just adds time */ }

  const price = priceFor(String(body.zone ?? ""), String(body.plan));
  const orderId = `V${Date.now().toString(36).toUpperCase()}${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().slice(0, 4)}`;
  const saved = await rest("vela_payments", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ order_id: orderId, user_id: user.id, plan: String(body.plan), amount: price.amount, currency: price.currency }),
  });
  if (!saved.ok) return send({ error: "Couldn't start the payment. Try again in a minute." }, 500);

  const origin = ALLOWED.includes(req.headers.get("Origin") ?? "") ? req.headers.get("Origin")! : SITE;
  const fields: Record<string, string> = {
    merchant_id: MERCHANT,
    return_url: `${origin}/app/?paid=${orderId}`,
    cancel_url: `${origin}/app/?paid=cancel`,
    notify_url: `${SB_URL}/functions/v1/vela-pay-notify`,
    order_id: orderId,
    items: plan.items,
    currency: price.currency,
    amount: money(price.amount),
    first_name: buyer.first_name,
    last_name: buyer.last_name,
    email,
    phone: buyer.phone,
    address: buyer.address,
    city: buyer.city,
    country: buyer.country,
    custom_1: String(body.plan),
    hash: checkoutHash(MERCHANT, orderId, price.amount, price.currency, SECRET),
  };
  return send({ url: CHECKOUT_URL(SANDBOX), fields, order_id: orderId, sandbox: SANDBOX });
});

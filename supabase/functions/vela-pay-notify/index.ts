// Vela Pay notice: PayHere calls this after each payment (server to server, never the person's browser).
// It checks PayHere's signature with the Merchant Secret, checks the amount matches the order Vela made, and then
// turns Premium on (or extends it) for that account. A fake or changed notice is refused.
//
// Secrets: the same PAYHERE_MERCHANT_ID and PAYHERE_SECRET as vela-pay.
// Deploy (PayHere has no Supabase login, so no JWT check; the PayHere signature is the check):
//   npx supabase functions deploy vela-pay-notify --no-verify-jwt --project-ref <project-ref>
import { money, notifySig, sameText } from "../_shared/payhere.ts";

const MERCHANT = (Deno.env.get("PAYHERE_MERCHANT_ID") ?? "").trim();
const SECRET = (Deno.env.get("PAYHERE_SECRET") ?? "").trim();
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SB_SERVICE, Authorization: `Bearer ${SB_SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
const text = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/plain" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return text("Use POST", 405);
  if (!MERCHANT || !SECRET || !SB_URL || !SB_SERVICE) return text("Not set up", 503);
  let f: URLSearchParams;
  try { f = new URLSearchParams(await req.text()); } catch { return text("Bad request", 400); }
  const get = (k: string) => (f.get(k) ?? "").trim();
  const orderId = get("order_id"), amount = get("payhere_amount"), currency = get("payhere_currency"), status = get("status_code");

  if (get("merchant_id") !== MERCHANT || !/^V[A-Z0-9]{6,20}$/.test(orderId)) return text("Unknown order", 400);
  if (!sameText(notifySig(MERCHANT, orderId, amount, currency, status, SECRET), get("md5sig").toUpperCase())) return text("Bad signature", 401);

  const found = await rest(`vela_payments?order_id=eq.${encodeURIComponent(orderId)}&select=amount,currency,status`);
  const order = found.ok ? (await found.json())[0] : null;
  if (!order) return text("Unknown order", 404);
  // The amount paid must be exactly what Vela asked for this order.
  if (money(order.amount) !== money(amount) || order.currency !== currency) return text("Amount doesn't match", 400);

  if (status === "2") {
    const r = await rest("rpc/vela_premium_paid", { method: "POST", body: JSON.stringify({ p_order: orderId, p_payment: get("payment_id").slice(0, 40), p_method: get("method").slice(0, 20) }) });
    if (!r.ok) return text("Couldn't save", 500); // PayHere tries again later
  } else if (status === "-3") {
    await rest("rpc/vela_premium_taken_back", { method: "POST", body: JSON.stringify({ p_order: orderId }) });
  } else if (status === "-1" || status === "-2") {
    await rest(`vela_payments?order_id=eq.${encodeURIComponent(orderId)}&status=eq.pending`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status: status === "-1" ? "cancelled" : "failed" }),
    });
  }
  return text("OK");
});

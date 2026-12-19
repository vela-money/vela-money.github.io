// Vela WhatsApp: proves that a phone number is the person's own, for free.
// The person sends Vela's WhatsApp a message with a one-time code; WhatsApp says which number it came from. Vela never
// sends a WhatsApp message itself (those can cost money), and keeps nothing of any other message.
//
// Called by the app:   {"action":"config"}  is it switched on
//                      {"action":"start","phone":"+94..."}  (signed in) a new one-time code
//                      {"action":"status","id":"..."}       (signed in) how that check is going
// Called by WhatsApp:  GET (setting up the webhook) and POST with Meta's signature (incoming messages)
//
// Edge Function secrets (Supabase -> Edge Functions -> Secrets). Never put them in code:
//   WA_NUMBER        Vela's WhatsApp number with country code, digits only (for example 94771234567)
//   WA_PHONE_ID      its "Phone number ID" in the Meta app
//   WA_APP_SECRET    the Meta app's App secret (App settings > Basic)
//   WA_VERIFY_TOKEN  any long random words; the same ones are typed in the Meta webhook form
//
// Needs supabase/whatsapp-verify.sql.
// Deploy: npx supabase functions deploy vela-whatsapp --no-verify-jwt --project-ref <project-ref>
// (no JWT check, because WhatsApp calls it too; the app's calls check the person's token below)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const NUMBER = env("WA_NUMBER").replace(/\D/g, "");
const PHONE_ID = env("WA_PHONE_ID");
const APP_SECRET = env("WA_APP_SECRET");
const VERIFY_TOKEN = env("WA_VERIFY_TOKEN");
const ready = () => !!(NUMBER && PHONE_ID && APP_SECRET && VERIFY_TOKEN);
const PER_HOUR = 8; // checks one account can start in an hour

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

const text = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", text.encode(s)));
// 10 letters and digits that can't be mixed up (about 50 bits): it can't be guessed in 10 minutes.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => LETTERS[b % 32]).join("");

const signedByMeta = async (req: Request, body: string): Promise<boolean> => {
  const given = /^sha256=([0-9a-f]{64})$/i.exec(req.headers.get("x-hub-signature-256") ?? "")?.[1];
  if (!given) return false;
  const key = await crypto.subtle.importKey("raw", text.encode(APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, Uint8Array.from(given.match(/../g)!, (h) => parseInt(h, 16)), text.encode(body));
};

// One incoming message. Only a message with a waiting code matters; every other one is dropped unread.
type Message = { from?: string; type?: string; text?: { body?: string } };
const incoming = async (m: Message) => {
  const code = /\bVELA-([A-Z2-9]{10})\b/.exec(String(m.text?.body ?? "").toUpperCase())?.[1];
  if (m.type !== "text" || !code) return;
  // Taken once: a code can't be used a second time, even by two messages at the same moment.
  const { data: check, error } = await admin.from("vela_phone_checks").update({ state: "checking" })
    .eq("code_hash", await sha(code)).eq("state", "waiting").gt("expires_at", new Date().toISOString())
    .select("id, user_id, phone").maybeSingle();
  if (error) throw error;
  if (!check) return;
  const from = String(m.from ?? "").replace(/\D/g, "");
  let state = "verified";
  if (!from) state = "hidden"; // a WhatsApp username hides the number
  else if (from !== check.phone) state = "other_number";
  else {
    const { error: e } = await admin.auth.admin.updateUserById(check.user_id, { phone: check.phone, phone_confirm: true });
    if (e) {
      state = /already|registered|exists|duplicate/i.test(e.message) ? "taken" : "error";
      if (state === "error") console.error("The proven number could not be saved:", e.message.replace(/\d{4,}/g, "…"));
    }
  }
  await admin.from("vela_phone_checks").update({ state }).eq("id", check.id);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") { // Meta checks the address once, when the webhook is set up
    const q = new URL(req.url).searchParams;
    if (ready() && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === VERIFY_TOKEN) return new Response(q.get("hub.challenge") ?? "");
    return new Response("no", { status: 403 });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await req.text();

  if (req.headers.has("x-hub-signature-256")) {
    if (!ready() || !(await signedByMeta(req, body))) return json({ error: "bad_signature" }, 401);
    try {
      for (const entry of JSON.parse(body).entry ?? []) {
        for (const change of entry.changes ?? []) {
          if (String(change.value?.metadata?.phone_number_id ?? "") !== PHONE_ID) continue;
          for (const m of change.value.messages ?? []) await incoming(m);
        }
      }
    } catch (e) {
      console.error("A WhatsApp message could not be handled:", (e as Error)?.message?.replace(/\d{4,}/g, "…"));
      return json({ error: "try_again" }, 500); // WhatsApp sends it again later
    }
    return json({ ok: true });
  }

  let ask: { action?: string; phone?: string; id?: string };
  try { ask = JSON.parse(body); } catch { return json({ error: "bad_request" }, 400); }
  if (ask.action === "config") return json({ on: ready() });
  if (!ready()) return json({ error: "not_configured" });

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = token ? await admin.auth.getUser(token) : { data: null };
  const uid = who?.user?.id;
  if (!uid) return json({ error: "not_signed_in" }, 401);

  if (ask.action === "start") {
    const phone = String(ask.phone ?? "").replace(/\D/g, "");
    if (!/^[1-9]\d{7,14}$/.test(phone)) return json({ error: "bad_number" });
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    await admin.from("vela_phone_checks").delete().lt("created_at", ago(86400_000));
    const { count, error: e1 } = await admin.from("vela_phone_checks").select("id", { count: "exact", head: true }).eq("user_id", uid).gt("created_at", ago(3600_000));
    if (e1) return json({ error: "failed" });
    if ((count ?? 0) >= PER_HOUR) return json({ error: "too_many" });
    // An older code stops working as soon as a new one is made.
    await admin.from("vela_phone_checks").update({ expires_at: new Date().toISOString() }).eq("user_id", uid).eq("state", "waiting");
    const code = newCode();
    const { data: row, error: e2 } = await admin.from("vela_phone_checks").insert({ user_id: uid, phone, code_hash: await sha(code) }).select("id").single();
    if (e2 || !row) return json({ error: "failed" });
    const message = `Verify my phone number for Vela: VELA-${code}\n\nSend this only if you asked for it inside Vela yourself.`;
    return json({ id: row.id, link: `https://wa.me/${NUMBER}?text=${encodeURIComponent(message)}` });
  }
  if (ask.action === "status") {
    if (!/^[0-9a-f-]{36}$/i.test(String(ask.id ?? ""))) return json({ error: "bad_request" }, 400);
    const { data: row } = await admin.from("vela_phone_checks").select("state, expires_at").eq("id", ask.id!).eq("user_id", uid).maybeSingle();
    if (!row) return json({ state: "expired" });
    return json({ state: row.state === "waiting" && Date.parse(row.expires_at) <= Date.now() ? "expired" : row.state });
  }
  return json({ error: "bad_request" }, 400);
});

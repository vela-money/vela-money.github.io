// Vela SMS: sends Supabase's phone codes through Text.lk (Sri Lanka).
// Supabase makes the 6-digit code, keeps only its hash and checks it; this only delivers it. It is the "Send SMS" hook:
// Supabase calls it with a signed request, and anything without the right signature is refused.
//
// Edge Function secrets (Supabase -> Edge Functions -> Secrets). Never put them in code:
//   SMS_HOOK_SECRET  the secret Supabase shows when the hook is made (starts with "v1,whsec_")
//   TEXTLK_TOKEN     the API token from Text.lk
//   TEXTLK_SENDER    the sender name Text.lk approved (for example Vela)
//
// Deploy: npx supabase functions deploy vela-sms --no-verify-jwt --project-ref <project-ref>
// (no JWT check, because Supabase signs the request instead; see signedBySupabase)

const SECRET = (Deno.env.get("SMS_HOOK_SECRET") ?? "").trim();
const TOKEN = (Deno.env.get("TEXTLK_TOKEN") ?? "").trim();
const SENDER = (Deno.env.get("TEXTLK_SENDER") ?? "").trim();
const PER_NUMBER = 5; // codes to one number in an hour
const DAILY_LIMIT = 500; // everyone together, so nobody can empty the Text.lk balance

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
// Supabase passes an error on to the app only when it comes in a 200 answer.
const refuse = (http_code: number, message: string) => reply({ error: { http_code, message } });

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const signedBySupabase = async (req: Request, body: string): Promise<boolean> => {
  const id = req.headers.get("webhook-id") ?? "";
  const time = req.headers.get("webhook-timestamp") ?? "";
  const given = req.headers.get("webhook-signature") ?? "";
  if (!id || !given || !(Math.abs(Date.now() / 1000 - Number(time)) <= 300)) return false; // old requests can't be sent again
  const key = await crypto.subtle.importKey("raw", bytes(SECRET.replace(/^v1,/, "").replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const part of given.split(" ")) {
    const [version, signature] = part.split(",");
    if (version !== "v1" || !signature) continue;
    try {
      if (await crypto.subtle.verify("HMAC", key, bytes(signature), new TextEncoder().encode(`${id}.${time}.${body}`))) return true;
    } catch { /* not base64: not ours */ }
  }
  return false;
};

// Limits, kept while this server stays warm (Supabase's own limits per person and per hour come first).
const sent = new Map<string, number[]>();
const done = new Set<string>();
let day = "", today = 0;
const room = (phone: string): boolean => {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; today = 0; sent.clear(); done.clear(); }
  const recent = (sent.get(phone) ?? []).filter((t) => Date.now() - t < 3600_000);
  if (today >= DAILY_LIMIT || recent.length >= PER_NUMBER) return false;
  sent.set(phone, [...recent, Date.now()]);
  today++;
  return true;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!SECRET || !TOKEN || !SENDER) return reply({ error: "not_configured" }, 500);
  const body = await req.text();
  if (!(await signedBySupabase(req, body).catch(() => false))) return reply({ error: "bad_signature" }, 401);

  let data: { user?: { phone?: string; new_phone?: string }; sms?: { otp?: string; phone?: string } };
  try { data = JSON.parse(body); } catch { return reply({ error: "bad_request" }, 400); }
  const otp = String(data.sms?.otp ?? "");
  // sms.phone is where the code goes. On a change of number, user.phone is still the old one, so it comes last.
  const phone = String(data.sms?.phone || data.user?.new_phone || data.user?.phone || "").replace(/\D/g, "");
  if (!/^\d{4,10}$/.test(otp)) return reply({ error: "bad_request" }, 400);
  if (!/^947[0-8]\d{7}$/.test(phone)) return refuse(400, "SMS codes work only with Sri Lankan mobile numbers for now.");

  const id = req.headers.get("webhook-id")!;
  if (done.has(id)) return reply({}); // the same request again: the code is already on its way
  if (!room(phone)) return refuse(429, "Too many codes asked for. Try again later.");

  // The last line lets the phone fill in the code by itself, only on vela-money.app.
  const message = `${otp} is your Vela code. Don't share it with anyone.\n\n@vela-money.app #${otp}`;
  try {
    const res = await fetch("https://app.text.lk/api/v3/sms/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ recipient: phone, sender_id: SENDER, type: "plain", message }),
      signal: AbortSignal.timeout(4000), // Supabase waits 5 seconds
    });
    const out = await res.json().catch(() => ({})) as { status?: unknown; message?: unknown };
    if (res.ok && (out.status === true || out.status === "success")) { done.add(id); return reply({}); }
    // For the log: what Text.lk said, never the code or the full number.
    const why = String(out.message ?? "").replace(/\d{4,}/g, "…").slice(0, 160);
    console.error(`Text.lk refused a code for …${phone.slice(-3)}: ${res.status} ${why}`);
  } catch (err) {
    console.error(`Text.lk could not be reached: ${(err as Error)?.name ?? "error"}`);
  }
  return refuse(502, "The SMS couldn't be sent right now. Try again in a minute.");
});

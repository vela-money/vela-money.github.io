// Vela: push "Is this you signing in?" to the account's approved phones, even when Vela is closed.
// Called by the phone or computer that is waiting for approval, right after it asked (vela_request_login), with its
// own access token. Checks the request is that account's, still pending and new, then sends it through Firebase
// Cloud Messaging (HTTP v1) to every approved phone with a push token, except the one asking.
//
// Needs: supabase/push-tokens.sql, and the secret FCM_SERVICE_ACCOUNT (the Firebase service account JSON:
// Firebase console > Project settings > Service accounts > Generate new private key).
// Deploy:  npx --yes supabase functions deploy vela-push --project-ref <your project ref>
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

// A Google OAuth token for FCM, made from the service account (kept for most of its hour).
let cached: { token: string; until: number } | null = null;
async function googleToken(sa: ServiceAccount): Promise<string> {
  if (cached && Date.now() < cached.until) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64url(sig)}` }),
  });
  const out = await res.json();
  if (!res.ok || !out.access_token) throw new Error("google_token");
  cached = { token: out.access_token, until: Date.now() + 50 * 60000 };
  return cached.token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const saRaw = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!url || !serviceKey) return json({ error: "not_configured" }, 500);
  if (!saRaw) return json({ sent: 0, reason: "push_not_set_up" });

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "not_signed_in" }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: "not_signed_in" }, 401);
  const uid = who.user.id;

  let body: { request?: string } = {};
  try { body = await req.json(); } catch { /* empty */ }
  const requestId = String(body.request || "");
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return json({ error: "bad_request" }, 400);

  // Only this account's own request, still waiting, made in the last 2 minutes (so it can't be used to spam).
  const { data: r } = await admin.from("vela_login_requests").select("id, user_id, device_id, device_name, status, created_at")
    .eq("id", requestId).maybeSingle();
  if (!r || r.user_id !== uid || r.status !== "pending" || Date.now() - new Date(r.created_at).getTime() > 2 * 60000) {
    return json({ sent: 0, reason: "not_pending" });
  }

  const { data: phones } = await admin.from("vela_devices").select("device_id, push_token")
    .eq("user_id", uid).eq("approved", true).neq("device_id", r.device_id).not("push_token", "is", null);
  if (!phones || !phones.length) return json({ sent: 0, reason: "no_phone" });

  let sa: ServiceAccount;
  try { sa = JSON.parse(saRaw); } catch { return json({ error: "bad_service_account" }, 500); }
  let access: string;
  try { access = await googleToken(sa); } catch { return json({ error: "google_token" }, 502); }

  const where = /computer|windows|mac|linux|chromebook|browser/i.test(r.device_name || "") ? "computer" : "phone";
  let sent = 0;
  for (const p of phones) {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: {
        token: p.push_token,
        notification: { title: "Is this you signing in?", body: `${r.device_name || "A device"} wants to open your Vela account. Open Vela and tap the number shown on that ${where}.` },
        data: { kind: "signin", request: r.id },
        android: { priority: "HIGH", ttl: "600s", notification: { channel_id: "vela-signin", icon: "ic_stat_vela", color: "#9B51E0", tag: `signin-${r.id}` } },
      } }),
    });
    if (res.ok) { sent++; continue; }
    // The app was removed or the token replaced: forget it.
    const err = await res.text();
    if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(err)) {
      await admin.from("vela_devices").update({ push_token: null }).eq("user_id", uid).eq("device_id", p.device_id);
    }
  }
  return json({ sent });
});

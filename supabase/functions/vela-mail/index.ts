// Vela: the emails Vela sends itself (welcome, Premium). Sign-in codes are sent by Supabase Auth instead.
// Called by a signed-in user from the app with {"kind":"welcome"} or {"kind":"premium","plan":"year"|"month"}.
// It only ever writes to that user's own email address (taken from their access token, never from the request),
// and each kind is sent once (welcome) or at most once a day (premium), recorded in the user's app_metadata.
//
// Needs these Edge Function secrets (Supabase -> Edge Functions -> Secrets):
//   CONTACT_GMAIL + CONTACT_GMAIL_PASS  the Vela Gmail and its app password (same as the Contact form), or
//   RESEND_API_KEY  your Resend API key (Sending access)
//   MAIL_FROM       optional, e.g. "Vela <hello@your-domain.com>" once your domain is verified in Resend
//                   (default "Vela <onboarding@resend.dev>", which Resend only delivers to your own address)
//
// Deploy:  npx supabase functions deploy vela-mail --project-ref <your project ref>
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { layout, para, SITE, ticks } from "../_shared/mail.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const APP_URL = "https://vela-money.github.io/app/";
function welcome(name: string) {
  const hi = name ? `Welcome to Vela, ${name}` : "Welcome to Vela";
  return {
    subject: name ? `Welcome to Vela, ${name}. Your account is ready` : "Welcome to Vela. Your account is ready",
    text: `${hi}\n\nYour account is ready. Vela shows what came in, what went out and what's left each month.\n\n- Add a payment with the + button\n- Let Vela read your bank SMS (Android) so payments add themselves\n- Set a monthly budget and see how you're doing\n\nOpen Vela: ${APP_URL}\n\nYour entries are saved to your account, so they're there on every phone and computer you sign in on.`,
    html: layout({
      preheader: "Your account is ready. Here's how to get started.",
      badge: "Account ready",
      title: hi,
      subtitle: "Vela shows what came in, what went out and what's left, every month.",
      body: para("Three things to try first:") + ticks([
        "<b>Add a payment</b> with the + button. It takes a few seconds.",
        "<b>Let Vela read your bank SMS</b> on Android, and payments add themselves.",
        "<b>Set a monthly budget</b> and see at a glance how you're doing.",
      ]),
      button: ["Open Vela", APP_URL],
      button2: ["How it works", SITE + "website/#sort"],
      foot: "Your entries are saved to your account, so they're there on every phone and computer you sign in on.<br>Didn't make a Vela account? You can ignore this email.",
    }),
  };
}

function premium(name: string, plan: string) {
  const yearly = plan === "year";
  return {
    subject: "Vela Premium is on: 7 days free, no money taken",
    text: `Vela Premium is on${name ? `, ${name}` : ""}\n\nYour ${yearly ? "yearly" : "monthly"} Premium demo is on for 7 days. No money was taken.\n\n- Automatic bank tracking from SMS and bank app alerts\n- Vela AI: ask about your money in plain words\n- Monthly PDF report and spreadsheet export\n- Sync and daily backup on every phone\n\nOpen Vela: ${APP_URL}`,
    html: layout({
      preheader: "Your 7-day Premium demo is on. No money was taken.",
      badge: yearly ? "Premium · yearly" : "Premium · monthly",
      title: name ? `Premium is on, ${name}` : "Vela Premium is on",
      subtitle: `Your 7-day demo has started. <b>No money was taken.</b>`,
      body: para("Here's what you have now:") + ticks([
        "<b>Automatic bank tracking</b> from SMS and bank app alerts.",
        "<b>Vela AI</b>: ask about your money in plain words.",
        "<b>Reports</b>: a monthly PDF and a spreadsheet export.",
        "<b>Sync and daily backup</b>, the same money on every phone.",
      ]),
      button: ["Open Vela", APP_URL],
      foot: "You can turn the demo off any time in Vela → Settings → Vela Premium.<br>Didn't turn this on? Open Vela and check Settings.",
    }),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  // Sent through the Vela Gmail (the same CONTACT_GMAIL / CONTACT_GMAIL_PASS secrets as the Contact form);
  // RESEND_API_KEY is still used instead when it is set.
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const gmail = (Deno.env.get("CONTACT_GMAIL") ?? "").trim();
  const gmailPass = (Deno.env.get("CONTACT_GMAIL_PASS") ?? "").replace(/\s+/g, "");
  if (!url || !serviceKey) return json({ error: "not_configured" }, 500);
  if (!resendKey && !(gmail && gmailPass)) return json({ error: "mail_not_configured" }, 503);
  const from = Deno.env.get("MAIL_FROM") || (resendKey ? "Vela <onboarding@resend.dev>" : `Vela <${gmail}>`);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "not_signed_in" }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  const user = who?.user;
  if (whoErr || !user || !user.email) return json({ error: "not_signed_in" }, 401);

  let body: { kind?: string; plan?: string } = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const kind = body.kind === "premium" ? "premium" : body.kind === "welcome" ? "welcome" : "";
  if (!kind) return json({ error: "bad_kind" }, 400);

  // Once only for welcome, at most once a day for premium.
  const sent = (user.app_metadata?.vela_mail || {}) as Record<string, number>;
  const last = Number(sent[kind] || 0);
  if (kind === "welcome" && last) return json({ sent: false, reason: "already_sent" });
  if (kind === "premium" && Date.now() - last < 24 * 3600 * 1000) return json({ sent: false, reason: "too_soon" });

  const meta = user.user_metadata || {};
  const name = String(meta.full_name || meta.name || "").trim().split(/\s+/)[0].slice(0, 40);
  const mail = kind === "welcome" ? welcome(name) : premium(name, String(body.plan || "month"));

  if (resendKey) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [user.email], subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      return json({ error: "send_failed", status: r.status, detail: detail.slice(0, 200) }, 502);
    }
  } else {
    const client = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: gmail, password: gmailPass } } });
    try {
      await client.send({ from, to: user.email, subject: mail.subject, content: mail.text, html: mail.html });
    } catch (err) {
      return json({ error: "send_failed", detail: String(err).slice(0, 200) }, 502);
    } finally {
      try { await client.close(); } catch { /* ignore */ }
    }
  }
  await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, vela_mail: { ...sent, [kind]: Date.now() } } });
  return json({ sent: true });
});

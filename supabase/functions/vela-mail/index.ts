// Vela: the emails Vela sends itself (welcome, Premium). Sign-in codes are sent by Supabase Auth instead.
// Called by a signed-in user from the app with {"kind":"welcome"} or {"kind":"premium"} (after a real Premium payment).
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
import { layout, para, sendMail, SITE, ticks } from "../_shared/mail.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const APP_URL = "https://vela-money.app/app/";
function welcome(name: string) {
  const hi = name ? `Welcome to Vela Money, ${name}` : "Welcome to Vela Money";
  return {
    subject: name ? `Welcome to Vela Money, ${name}. Your account is ready` : "Welcome to Vela Money. Your account is ready",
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
      foot: "Your entries are saved to your account, so they're there on every phone and computer you sign in on.<br>Didn't make a Vela Money account? You can ignore this email.",
    }),
  };
}

// Sent after a real Premium payment (website, PayHere). Plan and end date come from the account, not the request.
function premium(name: string, plan: string, until: string, paid: string) {
  const yearly = plan === "year";
  const price = `${paid} for ${yearly ? "1 year" : "1 month"}`;
  return {
    subject: `Vela Premium is on until ${until}`,
    text: `Vela Premium is on${name ? `, ${name}` : ""}\n\nThank you for your payment: ${price}. Premium is on until ${until}. It doesn't renew by itself; Vela reminds you a few days before it ends.\n\n- Automatic bank tracking from SMS and bank app alerts\n- Vela AI: ask about your money in plain words\n- Monthly PDF report and spreadsheet export\n- Receipt photos, all widgets, unlimited goals and funds\n\nOpen Vela: ${APP_URL}\n\nPayHere sends its own receipt for the card payment. Refunds: ${SITE}refund`,
    html: layout({
      preheader: `Thank you. Premium is on until ${until}.`,
      badge: yearly ? "Premium · 1 year" : "Premium · 1 month",
      title: name ? `Premium is on, ${name}` : "Vela Premium is on",
      subtitle: `Thank you for your payment: <b>${price}</b>. Premium is on until <b>${until}</b>.`,
      body: para("Here's what you have now:") + ticks([
        "<b>Automatic bank tracking</b> from SMS and bank app alerts.",
        "<b>Vela AI</b>: ask about your money in plain words.",
        "<b>Reports</b>: a monthly PDF and a spreadsheet export.",
        "<b>Receipt photos</b>, all widgets, unlimited goals and funds.",
      ]),
      button: ["Open Vela", APP_URL],
      foot: `Premium doesn't renew by itself. Vela reminds you a few days before it ends, and you can add more time in Settings → Vela Premium.<br>PayHere sends its own receipt for the card payment. <a href="${SITE}refund">Refund policy</a>.`,
    }),
  };
}

// A thank-you for the few people who were given Vela Premium for life (vela_premium.plan = 'life'). Sent once,
// only to that person's own address, the first time their Vela opens after the gift.
function life(name: string) {
  return {
    subject: name ? `Thank you, ${name}: Vela Premium is yours for life` : "Thank you: Vela Premium is yours for life",
    text: `Thank you${name ? `, ${name}` : ""}\n\nYou helped Vela from the very start. As a thank-you, your account has Vela Premium for life. Nothing to pay, ever.\n\n- Bank alerts recorded for you\n- Vela AI: ask about your money in plain words\n- PDF reports and spreadsheet export\n- Receipt photos, unlimited goals and funds\n- Your own colours and font\n\nIt's already on. Open Vela and sign in with this email: Settings shows "Vela Premium - On for life".\n${APP_URL}\n\nWith thanks,\nDinsara, Zyton Labs`,
    html: layout({
      preheader: "A thank-you from Vela Money: Premium for life, nothing to pay.",
      badge: "Premium for life",
      title: name ? `Thank you, ${name}` : "Thank you",
      subtitle: "You helped Vela from the very start. As a thank-you, your account has <b>Vela Premium for life</b>. Nothing to pay, ever.",
      body: para("Everything in Premium is already on for you:") + ticks([
        "<b>Bank alerts recorded for you</b>, from SMS and bank apps.",
        "<b>Vela AI</b>: ask about your money in plain words.",
        "<b>Reports</b>: a monthly PDF and a spreadsheet export.",
        "<b>Receipt photos</b>, unlimited goals and funds.",
        "<b>Your own colours and font</b>.",
      ]) + para('Open Vela and sign in with this email. Settings shows <b>Vela Premium · On for life</b>.') +
        `<p style="margin:6px 0 0;font-size:15px;line-height:1.6;color:#4a4560;">With thanks,<br><b style="color:#17122b;">Dinsara</b>, Zyton Labs</p>`,
      button: ["Open Vela", APP_URL],
      foot: "This gift is only for a few people who helped build Vela. It stays with your account on every phone you sign in on.",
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
  if (!(resendKey && Deno.env.get("MAIL_FROM")) && !(gmail && gmailPass)) return json({ error: "mail_not_configured" }, 503);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "not_signed_in" }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  const user = who?.user;
  if (whoErr || !user || !user.email) return json({ error: "not_signed_in" }, 401);

  let body: { kind?: string; plan?: string } = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const kind = ["premium", "welcome", "life"].includes(String(body.kind)) ? String(body.kind) : "";
  if (!kind) return json({ error: "bad_kind" }, 400);

  // Once only for welcome, at most once a day for premium.
  const sent = (user.app_metadata?.vela_mail || {}) as Record<string, number>;
  const last = Number(sent[kind] || 0);
  if ((kind === "welcome" || kind === "life") && last) return json({ sent: false, reason: "already_sent" });
  if (kind === "premium" && Date.now() - last < 24 * 3600 * 1000) return json({ sent: false, reason: "too_soon" });

  const meta = user.user_metadata || {};
  const name = String(meta.full_name || meta.name || "").trim().split(/\s+/)[0].slice(0, 40);
  let mail;
  if (kind === "life") {
    const { data: gift } = await admin.from("vela_premium").select("plan").eq("user_id", user.id).maybeSingle();
    if (!gift || gift.plan !== "life") return json({ sent: false, reason: "not_life" });
    mail = life(name);
  } else if (kind === "premium") {
    // Only when the account really has Premium (vela_premium, written by vela-pay-notify after PayHere confirms).
    const { data: prem } = await admin.from("vela_premium").select("plan, paid_until").eq("user_id", user.id).maybeSingle();
    if (!prem || Date.parse(prem.paid_until) <= Date.now()) return json({ sent: false, reason: "no_premium" });
    const until = new Date(prem.paid_until).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });
    // What was paid: the latest confirmed payment (rupees in Sri Lanka, US dollars elsewhere).
    const { data: pay } = await admin.from("vela_payments").select("amount, currency").eq("user_id", user.id).eq("status", "paid").order("paid_at", { ascending: false }).limit(1).maybeSingle();
    const amt = pay ? Number(pay.amount) : 0;
    const paid = !pay ? "Your payment" : pay.currency === "LKR" ? `Rs. ${Math.round(amt).toLocaleString("en-US")}` : `US$${amt.toFixed(2)}`;
    mail = premium(name, prem.plan, until, paid);
  } else mail = welcome(name);

  try {
    await sendMail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html });
  } catch (err) {
    return json({ error: "send_failed", detail: String(err).slice(0, 200) }, 502);
  }
  await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, vela_mail: { ...sent, [kind]: Date.now() } } });
  return json({ sent: true });
});

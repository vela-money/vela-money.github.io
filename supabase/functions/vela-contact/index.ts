// Vela Contact: the "Write to us" form on vela-money.github.io/website/contact.
// 1. Sends the message to the Vela team's inbox (Reply goes straight to the person who wrote).
// 2. Sends that person an automatic "We got your message" email.
// Mail goes out through a Gmail account with a Gmail app password (free, about 500 emails a day).
//
// Edge Function secrets (Supabase -> Edge Functions -> Secrets). Never put them in code:
//   CONTACT_GMAIL      the Gmail address that sends (for example a Gmail made for Vela)
//   CONTACT_GMAIL_PASS a Gmail app password for that account (Google Account -> Security -> App passwords)
//   CONTACT_TO         optional: where messages arrive (default: CONTACT_GMAIL)
//
// Deploy: npx supabase functions deploy vela-contact --no-verify-jwt --project-ref <project-ref>
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const GMAIL = (Deno.env.get("CONTACT_GMAIL") ?? "").trim();
const PASS = (Deno.env.get("CONTACT_GMAIL_PASS") ?? "").replace(/\s+/g, "");
const TO = (Deno.env.get("CONTACT_TO") ?? "").trim() || GMAIL;
const DAILY_LIMIT = 150; // all visitors together, so spam can't use up the Gmail allowance
const PER_VISITOR = 4; // messages per visitor per hour

const ALLOWED = ["https://vela-money.github.io", "http://localhost:5510"];
const cors = (req: Request) => {
  const o = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED.includes(o) ? o : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};

// Limits, kept while this server stays warm.
const visits = new Map<string, number[]>();
let day = "", today = 0;
const allow = (ip: string): "ok" | "visitor" | "day" => {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; today = 0; visits.clear(); }
  if (today >= DAILY_LIMIT) return "day";
  const now = Date.now();
  const list = (visits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (list.length >= PER_VISITOR) return "visitor";
  list.push(now);
  visits.set(ip, list);
  today++;
  return "ok";
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ");
const TOPICS: Record<string, string> = { question: "Question", problem: "Something's not working", idea: "Idea", bank: "Add my bank", privacy: "Privacy" };
const ICON = "https://vela-money.github.io/email-logo.png";
const SITE = "https://vela-money.github.io/";

// Same look as Vela's other emails: the sail and "Vela" on top, a white card, a quiet footer.
function layout(o: { preheader: string; title: string; intro: string; body: string; button?: [string, string]; foot: string }) {
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#f4f2f9;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2f9;"><tr><td align="center" style="padding:36px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:${font};">
<tr><td align="center" style="padding:0 0 22px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="${ICON}" width="34" height="34" alt="" style="display:block;border:0;"></td>
<td style="vertical-align:middle;padding-left:8px;font-size:24px;font-weight:800;letter-spacing:-0.5px;color:#6d28d9;">Vela</td>
</tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:22px;border:1px solid #e9e4f5;padding:32px 28px 30px;">
<h1 style="margin:0 0 8px;font-size:22px;line-height:1.3;font-weight:700;color:#17122b;text-align:center;">${esc(o.title)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#57516b;text-align:center;">${o.intro}</p>
${o.body}
${o.button ? `<div style="text-align:center;padding-top:24px;"><a href="${o.button[1]}" style="display:inline-block;padding:13px 30px;border-radius:999px;background:#6d28d9;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">${esc(o.button[0])}</a></div>` : ""}
</td></tr>
<tr><td align="center" style="padding:22px 12px 0;font-size:12.5px;line-height:1.6;color:#8a839e;">${o.foot}<div style="padding-top:14px;font-size:12px;color:#a39cb8;">Powered by <strong style="color:#6d28d9;">Zyton Labs</strong></div></td></tr>
</table></td></tr></table></body></html>`;
}

// The message, quoted in a soft box.
const quote = (topic: string, subject: string, message: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f6fd;border-radius:16px;border:1px solid #ece7f7;"><tr><td style="padding:18px 20px;">
<div style="font-size:12px;font-weight:600;color:#8a839e;padding-bottom:4px;">${esc(topic)}</div>
<div style="font-size:16px;font-weight:700;color:#17122b;padding-bottom:10px;">${esc(subject)}</div>
<div style="font-size:15px;line-height:1.6;color:#2b2540;white-space:pre-wrap;">${esc(message).replace(/\n/g, "<br>")}</div>
</td></tr></table>`;

Deno.serve(async (req) => {
  const CORS = cors(req);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  if (!GMAIL || !PASS) return json({ error: "not_configured" }, 503);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (clean(b.website, 200)) return json({ ok: true }); // the hidden field only robots fill in: pretend it worked

  const name = oneLine(clean(b.name, 80));
  const email = oneLine(clean(b.email, 160)).toLowerCase();
  const topic = TOPICS[String(b.topic)] ?? "Question";
  const subject = oneLine(clean(b.subject, 120));
  const message = clean(b.message, 4000);
  if (!name || !subject || message.length < 5) return json({ error: "missing" }, 400);
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(email)) return json({ error: "bad_email" }, 400);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const ok = allow(ip);
  if (ok !== "ok") return json({ error: ok === "day" ? "busy_today" : "slow_down" }, 429);

  const first = name.split(" ")[0];
  const ref = `V-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const toTeam = {
    subject: `[Vela ${topic}] ${subject}`,
    text: `${topic} from ${name} <${email}>\nReference: ${ref}\n\n${subject}\n\n${message}\n\nPress Reply to answer ${first}.`,
    html: layout({
      preheader: `${name}: ${subject}`,
      title: `New message from ${name}`,
      intro: `${esc(email)} · Reference ${ref}<br>Press <b>Reply</b> to answer ${esc(first)} directly.`,
      body: quote(topic, subject, message),
      foot: "Sent from the Contact page on vela-money.github.io.",
    }),
  };
  const toPerson = {
    subject: `We got your message: ${subject}`,
    text: `Hi ${first},\n\nThanks for writing to Vela. We got your message and we'll reply to this email address soon, usually within 1 to 2 days.\n\nYour reference: ${ref}\n\n${topic}: ${subject}\n${message}\n\nPlease don't send passwords, PINs, codes or card numbers by email. Vela will never ask for them.\n\nThe Vela team\n${SITE}`,
    html: layout({
      preheader: "Thanks for writing. We'll reply soon.",
      title: `Thanks, ${first}. We got your message.`,
      intro: `We'll reply to this email address soon, <b>usually within 1 to 2 days</b>.<br>Your reference: <b>${ref}</b>`,
      body: quote(topic, subject, message),
      button: ["Visit Vela", SITE],
      foot: "Please don't send passwords, PINs, codes or card numbers by email. Vela will never ask for them.<br>Didn't write to Vela? You can ignore this email.",
    }),
  };

  const smtp = () => new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: GMAIL, password: PASS } } });
  // 1. The team's copy first: the page waits only for this one.
  const team = smtp();
  try {
    await team.send({ from: `Vela Contact <${GMAIL}>`, to: TO, replyTo: `${name} <${email}>`, subject: toTeam.subject, content: toTeam.text, html: toTeam.html });
  } catch (err) {
    console.error("Contact mail failed", String(err).slice(0, 300));
    return json({ error: "send_failed" }, 502);
  } finally {
    try { await team.close(); } catch { /* ignore */ }
  }
  // 2. The automatic reply goes out after the page already says "sent".
  const autoReply = (async () => {
    const c = smtp();
    try {
      await c.send({ from: `Vela <${GMAIL}>`, to: email, replyTo: `Vela <${GMAIL}>`, subject: toPerson.subject, content: toPerson.text, html: toPerson.html });
    } catch (err) {
      console.warn("Auto-reply failed", String(err).slice(0, 200)); // the team still has the message
    } finally {
      try { await c.close(); } catch { /* ignore */ }
    }
  })();
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") rt.waitUntil(autoReply); else await autoReply;
  return json({ ok: true, ref });
});

// One look for every email Vela sends (contact, welcome, Premium). The sign-in code emails in
// supabase/email-templates use the same look, without pictures or links (spam filters and mail scanners).
// Tables and inline styles only, so Gmail, Outlook, Apple Mail and phone mail apps all show the same thing.

import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

export const SITE = "https://vela-money.app/";

// Sends one email. With a verified domain in Resend (secrets RESEND_API_KEY and MAIL_FROM, e.g.
// "Vela <hello@vela-money.app>") mail goes out from vela-money.app with SPF and DKIM, which keeps it out of spam.
// Until then it goes through the Vela Gmail (CONTACT_GMAIL / CONTACT_GMAIL_PASS). Replies always reach the Gmail.
export async function sendMail(m: { to: string; bcc?: string; replyTo?: string; subject: string; text: string; html: string }) {
  const key = Deno.env.get("RESEND_API_KEY") ?? "";
  const from = (Deno.env.get("MAIL_FROM") ?? "").trim();
  const gmail = (Deno.env.get("CONTACT_GMAIL") ?? "").trim();
  const pass = (Deno.env.get("CONTACT_GMAIL_PASS") ?? "").replace(/\s+/g, "");
  const replyTo = m.replyTo || (gmail ? `Vela Money <${gmail}>` : undefined);
  if (key && from) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [m.to], ...(m.bcc ? { bcc: [m.bcc] } : {}), ...(replyTo ? { reply_to: replyTo } : {}), subject: m.subject, html: m.html, text: m.text }),
    });
    if (!r.ok) throw new Error(`resend ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
    return;
  }
  if (!gmail || !pass) throw new Error("mail_not_configured");
  const c = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: gmail, password: pass } } });
  try {
    await c.send({ from: `Vela Money <${gmail}>`, to: m.to, ...(m.bcc ? { bcc: m.bcc } : {}), ...(replyTo ? { replyTo } : {}), subject: m.subject, content: m.text, html: m.html });
  } finally {
    try { await c.close(); } catch { /* ignore */ }
  }
}
export const ICON = "https://vela-money.app/email-logo.png"; // the sail, transparent background
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#17122b", TEXT = "#4a4560", MUTED = "#8a839e", LINE = "#ece8f5", VIOLET = "#6d28d9";

export const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// Label / value rows, like a receipt.
export const rows = (items: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${LINE};margin:4px 0 22px;">${items.map(([k, v]) =>
    `<tr><td style="padding:11px 0;border-bottom:1px solid ${LINE};font-size:13px;color:${MUTED};width:110px;vertical-align:top;">${esc(k)}</td>` +
    `<td style="padding:11px 0;border-bottom:1px solid ${LINE};font-size:14.5px;color:${INK};font-weight:600;vertical-align:top;">${v}</td></tr>`).join("")}</table>`;

// A quoted message with a violet bar on the left.
export const quote = (title: string, text: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;"><tr>
<td width="4" bgcolor="${VIOLET}" style="background:${VIOLET};border-radius:4px;"></td>
<td bgcolor="#faf8ff" style="background:#faf8ff;padding:18px 20px;border-radius:0 16px 16px 0;">
<div style="font-size:12px;font-weight:700;color:#8b5cf6;padding-bottom:6px;">Message</div>
<div style="font-size:16px;font-weight:700;color:${INK};padding-bottom:8px;">${esc(title)}</div>
<div style="font-size:15px;line-height:1.65;color:#2b2540;">${esc(text).replace(/\n/g, "<br>")}</div>
</td></tr></table>`;

// Numbered steps ("What happens next").
export const steps = (heading: string, items: string[]) =>
  `<div style="font-size:13px;font-weight:700;color:${MUTED};padding:22px 0 10px;">${esc(heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map((t, i) =>
    `<tr><td width="38" style="vertical-align:top;padding:0 0 14px;"><div style="width:26px;height:26px;border-radius:13px;background:#f1eaff;color:${VIOLET};font-size:13px;font-weight:800;line-height:26px;text-align:center;">${i + 1}</div></td>` +
    `<td style="vertical-align:top;padding:3px 0 14px;font-size:14.5px;line-height:1.55;color:${TEXT};">${t}</td></tr>`).join("")}</table>`;

// A list with violet ticks.
export const ticks = (items: string[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:2px 0 4px;">${items.map((t) =>
    `<tr><td width="34" style="vertical-align:top;padding:8px 0;"><div style="width:24px;height:24px;border-radius:12px;background:#f1eaff;color:${VIOLET};font-size:13px;font-weight:800;line-height:24px;text-align:center;">&#10003;</div></td>` +
    `<td style="vertical-align:top;padding:10px 0 8px;font-size:15px;line-height:1.5;color:${INK};">${t}</td></tr>`).join("")}</table>`;

export const para = (html: string) => `<p style="margin:0 0 18px;font-size:15.5px;line-height:1.65;color:${TEXT};">${html}</p>`;

// The look of every Vela email (v2, Dec 2026): the Vela sail on top, one white card with a violet-pink line along
// its top edge, a centred title, the message, pill buttons, then a small help box and the footer. Light colours with
// plenty of text and one small picture: mail apps show it the same way and spam filters trust it more.
export function layout(o: {
  preheader: string; badge: string; title: string; subtitle?: string; body: string;
  button?: [string, string]; button2?: [string, string]; foot: string;
}) {
  const btn = (b: [string, string], main: boolean) =>
    `<a href="${esc(b[1])}" style="display:inline-block;padding:14px 28px;border-radius:999px;font-size:15px;font-weight:700;text-decoration:none;${main
      ? `background:${VIOLET};color:#ffffff;border:2px solid ${VIOLET};`
      : `background:#ffffff;color:${VIOLET};border:2px solid #ddd0fb;`}">${esc(b[0])}</a>`;
  const buttons = o.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 4px;"><tr><td style="padding:0 6px 10px;">${btn(o.button, true)}</td>${o.button2 ? `<td style="padding:0 6px 10px;">${btn(o.button2, false)}</td>` : ""}</tr></table>`
    : "";
  const link = (t: string, href: string) => `<a href="${href}" style="color:${MUTED};text-decoration:underline;">${t}</a>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#f4f2fb;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f2fb" style="background:#f4f2fb;"><tr><td align="center" style="padding:30px 12px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:${FONT};">
<tr><td align="center" style="padding:0 0 18px;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="background:#ffffff;border-radius:16px;padding:9px;box-shadow:0 6px 18px rgba(76,29,149,0.18);"><img src="${ICON}" width="30" height="30" alt="Vela Money" style="display:block;border:0;"></td>
    <td style="padding-left:10px;font-size:22px;font-weight:800;letter-spacing:-0.5px;color:${INK};">Vela Money</td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e6e0f3;border-radius:28px;overflow:hidden;">
  <div style="height:6px;background:#a855f7;background-image:linear-gradient(90deg,#7c3aed,#db2777);font-size:0;line-height:0;">&nbsp;</div>
  <div style="padding:30px 30px 8px;text-align:center;">
    <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:#f3ecff;font-size:12px;font-weight:700;color:${VIOLET};">${esc(o.badge)}</span>
    <h1 style="margin:16px 0 0;font-size:27px;line-height:1.22;font-weight:800;letter-spacing:-0.5px;color:${INK};">${esc(o.title)}</h1>
    ${o.subtitle ? `<p style="margin:10px 0 0;font-size:15.5px;line-height:1.6;color:${TEXT};">${o.subtitle}</p>` : ""}
  </div>
  <div style="padding:18px 30px 28px;">
${o.body}
${buttons}
  </div>
</td></tr>
<tr><td style="padding:14px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e6e0f3;border-radius:18px;padding:14px 18px;font-size:13.5px;line-height:1.5;color:${TEXT};">
    <b style="color:${INK};">Need a hand?</b> Ask Vela Help any time on the <a href="${SITE}website/contact#chat" style="color:${VIOLET};font-weight:700;text-decoration:none;">Contact page</a>, or just reply to this email.
  </td></tr></table></td></tr>
<tr><td style="padding:22px 18px 0;font-size:12.5px;line-height:1.65;color:${MUTED};text-align:center;">
  ${o.foot}
  <div style="padding-top:14px;">${link("Website", SITE)} &nbsp;&middot;&nbsp; ${link("Privacy", SITE + "privacy")} &nbsp;&middot;&nbsp; ${link("Terms", SITE + "terms")} &nbsp;&middot;&nbsp; ${link("Contact", SITE + "website/contact")}</div>
  <div style="padding-top:12px;font-size:12px;color:#a39cb8;">You get this email because of your Vela Money account. Vela Money is made by <strong style="color:${VIOLET};">Zyton Labs</strong>, Sri Lanka.</div>
</td></tr>
</table></td></tr></table></body></html>`;
}

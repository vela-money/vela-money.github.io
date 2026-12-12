// One look for every email Vela sends (contact, welcome, Premium). The sign-in code emails in
// supabase/email-templates use the same look, without pictures or links (spam filters and mail scanners).
// Tables and inline styles only, so Gmail, Outlook, Apple Mail and phone mail apps all show the same thing.

export const SITE = "https://vela-money.github.io/";
export const ICON = "https://vela-money.github.io/email-logo.png"; // the sail, transparent background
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

export function layout(o: {
  preheader: string; badge: string; title: string; subtitle?: string; body: string;
  button?: [string, string]; button2?: [string, string]; foot: string;
}) {
  const btn = (b: [string, string], main: boolean) =>
    `<a href="${esc(b[1])}" style="display:inline-block;padding:14px 26px;border-radius:999px;font-size:15px;font-weight:700;text-decoration:none;${main
      ? `background:${VIOLET};color:#ffffff;border:2px solid ${VIOLET};`
      : `background:#ffffff;color:${VIOLET};border:2px solid #ddd0fb;`}">${esc(b[0])}</a>`;
  const buttons = o.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px;"><tr><td style="padding:0 10px 10px 0;">${btn(o.button, true)}</td>${o.button2 ? `<td style="padding:0 0 10px;">${btn(o.button2, false)}</td>` : ""}</tr></table>`
    : "";
  const link = (t: string, href: string) => `<a href="${href}" style="color:${MUTED};text-decoration:underline;">${t}</a>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#f1eef8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f1eef8" style="background:#f1eef8;"><tr><td align="center" style="padding:32px 12px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;font-family:${FONT};">
<tr><td bgcolor="#1a1033" style="background:#1a1033;background-image:radial-gradient(120% 90% at 0% 0%,#7c3aed 0%,rgba(124,58,237,0) 60%),radial-gradient(90% 90% at 100% 100%,#db2777 0%,rgba(219,39,119,0) 60%);border-radius:24px 24px 0 0;padding:28px 32px 34px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:middle;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:middle;background:#ffffff;border-radius:14px;padding:7px;"><img src="${ICON}" width="28" height="28" alt="" style="display:block;border:0;"></td>
      <td style="vertical-align:middle;padding-left:10px;font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;">Vela</td>
    </tr></table></td>
    <td align="right" style="vertical-align:middle;"><span style="display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.28);font-size:12px;font-weight:700;color:#ffffff;">${esc(o.badge)}</span></td>
  </tr></table>
  <h1 style="margin:30px 0 0;font-size:28px;line-height:1.2;font-weight:800;letter-spacing:-0.6px;color:#ffffff;">${esc(o.title)}</h1>
  ${o.subtitle ? `<p style="margin:10px 0 0;font-size:15px;line-height:1.55;color:#e9e1ff;">${o.subtitle}</p>` : ""}
  <div style="margin-top:20px;width:44px;height:4px;border-radius:4px;background:#f472b6;background-image:linear-gradient(90deg,#a78bfa,#f472b6);font-size:0;line-height:0;">&nbsp;</div>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e6e0f3;border-top:0;border-radius:0 0 24px 24px;padding:30px 32px 28px;">
${o.body}
${buttons}
</td></tr>
<tr><td style="padding:14px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e6e0f3;border-radius:18px;padding:14px 18px;font-size:13.5px;line-height:1.5;color:${TEXT};">
    <b style="color:${INK};">Need a quick answer?</b> Ask Vela Help, our AI helper, any time on the <a href="${SITE}website/contact#chat" style="color:${VIOLET};font-weight:700;text-decoration:none;">Contact page</a>.
  </td></tr></table></td></tr>
<tr><td style="padding:22px 18px 0;font-size:12.5px;line-height:1.65;color:${MUTED};text-align:center;">
  ${o.foot}
  <div style="padding-top:14px;">${link("Website", SITE)} &nbsp;&middot;&nbsp; ${link("Privacy", SITE + "privacy")} &nbsp;&middot;&nbsp; ${link("Contact", SITE + "website/contact")}</div>
  <div style="padding-top:12px;font-size:12px;color:#a39cb8;">Vela &middot; Powered by <strong style="color:${VIOLET};">Zyton Labs</strong></div>
</td></tr>
</table></td></tr></table></body></html>`;
}

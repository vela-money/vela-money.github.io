// Vela Contact: the "Write to us" form on vela-money.app/website/contact.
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
import { esc, layout, para, quote, rows, SITE, steps } from "../_shared/mail.ts";

const GMAIL = (Deno.env.get("CONTACT_GMAIL") ?? "").trim();
const PASS = (Deno.env.get("CONTACT_GMAIL_PASS") ?? "").replace(/\s+/g, "");
const TO = (Deno.env.get("CONTACT_TO") ?? "").trim() || GMAIL;
const DAILY_LIMIT = 150; // all visitors together, so spam can't use up the Gmail allowance
const PER_VISITOR = 4; // messages per visitor per hour

const ALLOWED = ["https://vela-money.app", "https://vela-money.github.io", "http://localhost:5510"];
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

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ");
// Reply links: the team's email carries a signed link to the reply page (website/reply). Only someone holding that
// email can send a reply, because the link is signed with a key only this server knows, and it expires after 30 days.
const SIGN_KEY = `${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""}:${PASS}:vela-reply`;
const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const hmac = async (data: string) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SIGN_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
};
type Thread = { r: string; e: string; n: string; s: string; t: string; m: string; x: number };
const signThread = async (th: Thread) => {
  const body = b64u(new TextEncoder().encode(JSON.stringify(th)));
  return `${body}.${b64u(await hmac(body))}`;
};
const readThread = async (token: string): Promise<Thread | null> => {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const want = b64u(await hmac(body));
  if (want.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return null;
  try {
    const th = JSON.parse(new TextDecoder().decode(fromB64u(body))) as Thread;
    return th && th.x > Date.now() ? th : null;
  } catch { return null; }
};
const TOPICS: Record<string, string> = { question: "Question", problem: "Something's not working", idea: "Idea", bank: "Add my bank", privacy: "Privacy", premium: "Premium or payment" };
Deno.serve(async (req) => {
  const CORS = cors(req);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  if (!GMAIL || !PASS) return json({ error: "not_configured" }, 503);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (clean(b.website, 200)) return json({ ok: true }); // the hidden field only robots fill in: pretend it worked

  // The reply page: check a link, or send the team's answer to the person who wrote.
  if (b.action === "check" || b.action === "reply") {
    const th = await readThread(String(b.t || ""));
    if (!th) return json({ error: "bad_link" }, 403);
    if (b.action === "check") return json({ ok: true, thread: { ref: th.r, name: th.n, subject: th.s, topic: th.t, message: th.m } });
    const answer = clean(b.text, 6000);
    if (answer.length < 2) return json({ error: "missing" }, 400);
    // No per-hour limit here: only the holder of the signed link (the Vela team) can send.
    const firstR = th.n.split(" ")[0];
    const answerHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr><td bgcolor="#f3edff" style="background:#f3edff;border-radius:18px;padding:18px 20px;"><div style="font-size:12px;font-weight:700;color:#7c3aed;padding-bottom:8px;">The Vela team</div><div style="font-size:15.5px;line-height:1.7;color:#17122b;">${esc(answer).replace(/\n/g, "<br>")}</div></td></tr></table>`;
    const mail = {
      subject: `Re: ${th.s} (Ref ${th.r})`,
      text: `Hi ${firstR},\n\n${answer}\n\nThe Vela team\n\n---\nYou wrote (${th.r}):\n${th.s}\n${th.m}\n\nReply to this email to write back.`,
      html: layout({
        preheader: answer.slice(0, 120),
        badge: `Ref ${th.r}`,
        title: `Hi ${firstR}, here's our answer`,
        subtitle: `About: ${esc(th.s)}`,
        body: answerHtml + `<div style="font-size:13px;font-weight:700;color:#8a839e;padding:0 0 10px;">You wrote</div>` + quote(th.s, th.m),
        button: ["Open Vela", SITE + "app/"],
        button2: ["Write back", SITE + "website/contact#write"],
        foot: "You can also just reply to this email to write back.<br>Please don't send passwords, PINs, codes or card numbers. Vela will never ask for them.",
      }),
    };
    const c = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: GMAIL, password: PASS } } });
    try {
      await c.send({ from: `Vela <${GMAIL}>`, to: th.e, bcc: TO, replyTo: `Vela <${GMAIL}>`, subject: mail.subject, content: mail.text, html: mail.html });
    } catch (err) {
      console.error("Reply failed", String(err).slice(0, 300));
      return json({ error: "send_failed" }, 502);
    } finally {
      try { await c.close(); } catch { /* ignore */ }
    }
    return json({ ok: true, to: th.e.replace(/^(.).*?(@.*)$/, "$1•••$2") });
  }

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
  // The address stays as it is (Gmail does not fill in an encoded one); only the subject is encoded.
  const mailto = `mailto:${email}?subject=${encodeURIComponent("Re: " + subject)}`;
  const replyLink = `${SITE}website/reply?t=${await signThread({ r: ref, e: email, n: name, s: subject, t: topic, m: message.slice(0, 1500), x: Date.now() + 30 * 86400000 })}`;
  const toTeam = {
    subject: `New message from ${first}: ${subject}`,
    text: `${topic} from ${name} <${email}>\nReference: ${ref}\n\n${subject}\n\n${message}\n\nPress Reply to answer ${first}.`,
    html: layout({
      preheader: `${name}: ${subject}`,
      badge: "New message",
      title: `${name} wrote to Vela`,
      subtitle: `Press <b>Reply to ${esc(first)}</b> to answer on Vela's reply page. ${esc(first)} gets it as a Vela email.`,
      body: rows([["From", esc(name)], ["Email", `<a href="${esc(mailto)}" style="color:#6d28d9;text-decoration:none;">${esc(email)}</a>`], ["Topic", esc(topic)], ["Reference", esc(ref)]]) +
        quote(subject, message),
      button: [`Reply to ${first}`, replyLink],
      foot: "Sent from the Contact page on vela-money.app. Only the Vela team gets this email.",
    }),
  };
  const toPerson = {
    subject: `We got your message (Ref ${ref})`,
    text: `Hi ${first},\n\nThanks for writing to Vela. We got your message and we'll reply to this email address soon, usually within 1 to 2 days.\n\nYour reference: ${ref}\n\n${topic}: ${subject}\n${message}\n\nPlease don't send passwords, PINs, codes or card numbers by email. Vela will never ask for them.\n\nThe Vela team\n${SITE}`,
    html: layout({
      preheader: "Thanks for writing. We'll reply soon, usually within 1 to 2 days.",
      badge: `Ref ${ref}`,
      title: `Thanks, ${first}. We got your message.`,
      subtitle: "A real person on the Vela team reads every message.",
      body: para(`Here's a copy of what you sent. If you want to add something, just reply to this email.`) +
        quote(subject, message) +
        steps("What happens next", [
          "We read your message, usually the same day.",
          "We reply to <b>this email address</b>, usually within 1 to 2 days.",
          `If you write again about this, mention <b>${esc(ref)}</b> so we find it fast.`,
        ]),
      button: ["Open Vela", SITE + "app/"],
      button2: ["Read the FAQ", SITE + "website/contact#faq"],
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

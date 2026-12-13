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
import { esc, layout, para, quote, rows, SITE, steps } from "../_shared/mail.ts";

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

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ");
const TOPICS: Record<string, string> = { question: "Question", problem: "Something's not working", idea: "Idea", bank: "Add my bank", privacy: "Privacy" };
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
  // The address stays as it is (Gmail does not fill in an encoded one); only the subject is encoded.
  const mailto = `mailto:${email}?subject=${encodeURIComponent("Re: " + subject)}`;
  const toTeam = {
    subject: `New message from ${first}: ${subject}`,
    text: `${topic} from ${name} <${email}>\nReference: ${ref}\n\n${subject}\n\n${message}\n\nPress Reply to answer ${first}.`,
    html: layout({
      preheader: `${name}: ${subject}`,
      badge: "New message",
      title: `${name} wrote to Vela`,
      subtitle: `Press <b>Reply</b> and your answer goes straight to ${esc(first)}.`,
      body: rows([["From", esc(name)], ["Email", `<a href="${esc(mailto)}" style="color:#6d28d9;text-decoration:none;">${esc(email)}</a>`], ["Topic", esc(topic)], ["Reference", esc(ref)]]) +
        quote(subject, message),
      button: [`Reply to ${first}`, mailto],
      foot: "Sent from the Contact page on vela-money.github.io. Only the Vela team gets this email.",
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

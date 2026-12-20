// Vela Help: the chat on the Contact page (vela-money.app/website/contact), powered by Google Gemini (free tier).
// Anyone can ask (no sign-in), so it only answers questions about Vela itself, never sees anyone's money data, and is
// limited per visitor and per day so the free Gemini quota stays for Vela AI.
//
// Deploy (once): npx supabase functions deploy vela-help --no-verify-jwt --project-ref <project-ref>
// It uses the same GEMINI_API_KEY secret as vela-ai. Optional: HELP_DAILY_LIMIT (all visitors together, default 300).

const KEY = (Deno.env.get("GEMINI_API_KEY") ?? "").trim().replace(/^GEMINI_API_KEY=/, "").replace(/^["']|["']$/g, "").trim();
// The fast model goes first (answers in about a second); GEMINI_HELP_MODEL can put another one first.
const MODEL = Deno.env.get("GEMINI_HELP_MODEL") ?? "gemini-2.5-flash-lite";
const DAILY_LIMIT = Math.max(1, Number(Deno.env.get("HELP_DAILY_LIMIT") ?? "300") || 300);
const PER_VISITOR = 12; // questions per visitor per hour (while this server stays warm)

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

// Counters kept in memory: good enough to stop one visitor or a script using up the free quota.
let day = "";
let dayCount = 0;
const visitors = new Map<string, number[]>();
const allow = (ip: string): "ok" | "visitor" | "day" => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; dayCount = 0; visitors.clear(); }
  if (dayCount >= DAILY_LIMIT) return "day";
  const now = Date.now();
  const list = (visitors.get(ip) ?? []).filter((t) => now - t < 3600000);
  if (list.length >= PER_VISITOR) return "visitor";
  list.push(now);
  visitors.set(ip, list);
  dayCount++;
  return "ok";
};

const RULES = `You are Vela Help, the friendly helper on the Contact page of Vela's website. You answer questions about the Vela app.

About Vela (use only these facts; if something isn't covered, say you're not sure and suggest the contact form on this page):
- Vela is a personal money tracker: income, expenses, transfers, several accounts and currencies, budgets, fixed bills, savings goals, debts, funds, trips, insights and reports.
- It works on the web at vela-money.app/app and as an Android app. iPhone users can use the web app.
- Free to use. Vela Premium (in Sri Lanka Rs. 249 a month or Rs. 2,690 a year; in other countries US$1.49 a month or US$14.99 a year, paid in US dollars) adds your month as a moving story and the money forecast (both on the Insights tab), automatic bank recording, Vela AI, PDF reports and spreadsheet export, receipt photos, your own color, font and app icon, and no limits. Always free: entries, accounts, budgets, sync and backup, bill reminders, the app lock, and bank alerts you confirm. There is no free trial. On the website Premium is paid with PayHere (card, eZ Cash, mCash or bank); each payment is for one month or one year and does not renew by itself, so there is nothing to cancel. You need a Vela account to pay. If payments are not switched on yet, the Premium button says "Opening soon" and nothing can be charged. In the Android app Premium will come through Google Play.
- What a free account gets, exactly (never mix these numbers; with Premium none of them has a limit):
  - Trips: 1 trip free (ONE, not 3).
  - Funds: 3 free. Savings goals: 3 free. Open debts at the same time: 3 free.
  - Insights: the last 30 days free (Premium: 12 months and all time).
  - Home screen widgets: 1 free, the balance widget (Premium: all 6).
  - Dark and light animations: 2 free, Circle and Soft fade (Premium: all 18).
- Bank tracking (Android, optional): reads bank SMS and bank app notifications on the phone only, to record transactions. Nothing from them is sent to Vela's servers or to any AI. It ignores one-time codes and never asks for bank passwords or PINs.
- Accounts: sign in with email (a 6-digit code is sent) or Google. Data is kept on the phone and, with an account, synced to the user's private cloud account. Two-step verification and approving new devices are available in Settings.
- Vela AI (in the app) answers questions about your own spending. It uses Google Gemini.
- Delete your account: Settings, your profile, "Delete my account and data". Back up: Settings, Back up, or Export to spreadsheet.
- Privacy policy: vela-money.app/privacy. Made in Sri Lanka by Zyton Labs, for people everywhere.

How you write:
- Reply in the visitor's language (English, Sinhala, Tamil, or Sinhala in English letters).
- Short: 1 to 4 sentences or up to 4 short "- " points. Plain text, no tables or headings.
- Never ask for or accept passwords, codes, card or bank numbers, or money details. If someone shares them, tell them not to.
- For a bug, a payment question, account access or anything you can't solve, ask them to use the contact form on this page.
- You can't see anyone's account or data, and you can't change anything.`;

type Msg = { role?: string; text?: string };

Deno.serve(async (req) => {
  const CORS = cors(req);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  if (!KEY) return json({ error: "not_configured" }, 503);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const ok = allow(ip);
  if (ok !== "ok") return json({ error: ok === "day" ? "busy_today" : "slow_down" }, 429);

  let body: { messages?: Msg[] };
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }
  const contents = (Array.isArray(body.messages) ? body.messages : []).slice(-10)
    .map((m) => ({ role: m.role === "model" ? "model" : "user", parts: [{ text: String(m.text ?? "").slice(0, 800) }] }))
    .filter((m) => m.parts[0].text);
  if (!contents.length || contents[contents.length - 1].role !== "user") return json({ error: "Say something first." }, 400);

  const payload = (thinking: Record<string, unknown> | null) => JSON.stringify({
    systemInstruction: { parts: [{ text: RULES }] },
    contents,
    generationConfig: { temperature: 0.3, maxOutputTokens: 600, ...(thinking ? { thinkingConfig: thinking } : {}) },
  });
  const wantsStream = new URL(req.url).searchParams.get("stream") === "1";

  // Opens a streamed answer from one model. Gives up after 7 s with no reply, so a slow model never makes people wait.
  const open = async (model: string, thinking: Record<string, unknown> | null): Promise<Response> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, body: payload(thinking), signal: ctrl.signal,
      });
      clearTimeout(timer);
      return res;
    } catch {
      clearTimeout(timer);
      return new Response("{}", { status: 504 });
    }
  };

  // Reads Google's stream and hands each piece of text to `onText`. Returns all the text.
  const pump = async (res: Response, onText: (t: string) => void): Promise<string> => {
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = "", all = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const d = JSON.parse(line.slice(5));
          const t = (d?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
          if (t) { all += t; onText(t); }
        } catch { /* a partial line: ignore */ }
      }
    }
    return all;
  };

  const models = [...new Set([MODEL, "gemini-2.5-flash-lite", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-flash-latest"])];
  const start = async (): Promise<Response | null> => {
    for (const model of models) {
      const tries = /2\.5/.test(model) ? [{ thinkingBudget: 0 }, null] : [{ thinkingLevel: "minimal" }, { thinkingBudget: 0 }, null];
      for (const thinking of tries) {
        const res = await open(model, thinking);
        if (res.status === 400) continue; // that thinking setting isn't taken by this model
        if (!res.ok || !res.body) break; // busy, limited or slow: next model
        return res;
      }
    }
    return null;
  };

  const res = await start();
  if (!res) return json({ error: "busy" }, 503);
  if (!wantsStream) {
    const text = (await pump(res, () => {})).trim();
    return text ? json({ text }) : json({ error: "busy" }, 503);
  }
  // Streamed: plain text, sent piece by piece as Gemini writes it.
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try { await pump(res, (t) => controller.enqueue(enc.encode(t))); } catch { /* stream cut: send what we have */ }
      controller.close();
    },
  });
  return new Response(stream, { headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
});

// Checks supabase/functions/vela-whatsapp with a pretend database and pretend WhatsApp: nothing real is called.
//     node tests/whatsapp-check.mjs
import { registerHooks } from 'node:module';
import { createHmac } from 'node:crypto';
const env = { WA_NUMBER: '+94 77 000 0000', WA_PHONE_ID: '111', WA_APP_SECRET: 'app-secret', WA_VERIFY_TOKEN: 'words', SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k' };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
let rows = []; const saved = []; let refuse = '';
// Just enough of the database: filters, insert, update, delete, count.
const table = () => {
    const f = []; let op = 'select', val = null, head = false;
    const run = () => {
        const hit = rows.filter((r) => f.every((x) => x(r)));
        if (op === 'insert') { const r = { id: crypto.randomUUID(), state: 'waiting', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 600000).toISOString(), ...val }; rows.push(r); return { data: [r], error: null }; }
        if (op === 'update') hit.forEach((r) => Object.assign(r, val));
        if (op === 'delete') rows = rows.filter((r) => !hit.includes(r));
        return { data: head ? null : hit, count: hit.length, error: null };
    };
    const q = { select: (c, o) => { if (o && o.head) head = true; return q; }, insert: (v) => { op = 'insert'; val = v; return q; }, update: (v) => { op = 'update'; val = v; return q; }, delete: () => { op = 'delete'; return q; },
        eq: (k, v) => { f.push((r) => r[k] === v); return q; }, gt: (k, v) => { f.push((r) => r[k] > v); return q; }, lt: (k, v) => { f.push((r) => r[k] < v); return q; },
        maybeSingle: async () => { const r = run(); return { ...r, data: r.data[0] || null }; }, single: async () => { const r = run(); return { ...r, data: r.data[0] }; }, then: (a, b) => Promise.resolve(run()).then(a, b) };
    return q;
};
globalThis.__waClient = { from: table, auth: { getUser: async (t) => ({ data: { user: t.startsWith('tok-') ? { id: t.slice(4) } : null } }), admin: { updateUserById: async (id, v) => { if (refuse) return { error: { message: refuse } }; saved.push({ id, ...v }); return { error: null }; } } } };
registerHooks({ resolve: (s, c, n) => (s.startsWith('https://esm.sh/') ? { url: 'data:text/javascript,export const createClient=()=>globalThis.__waClient', shortCircuit: true } : n(s, c)) });
await import('../supabase/functions/vela-whatsapp/index.ts');

const app = async (body, user = 'u1') => { const r = await handler(new Request('http://x/', { method: 'POST', body: JSON.stringify(body), headers: user ? { Authorization: `Bearer tok-${user}` } : {} })); return { status: r.status, ...(await r.json()) }; };
const wa = async (text, from, { secret = 'app-secret', id = '111' } = {}) => {
    const body = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: id }, messages: [{ ...(from ? { from } : {}), type: 'text', text: { body: text } }] } }] }] });
    return (await handler(new Request('http://x/', { method: 'POST', body, headers: { 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` } }))).status;
};
const start = async (phone, user) => { const r = await app({ action: 'start', phone }, user); return { ...r, text: r.link ? new URL(r.link).searchParams.get('text') : '' }; };
const how = async (id, user) => (await app({ action: 'status', id }, user)).state;
let bad = 0; const ok = (name, yes, info = '') => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'}  ${name}${yes ? '' : `  ${JSON.stringify(info)}`}`); };

const hook = async (t) => { const r = await handler(new Request(`http://x/?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=777`)); return `${r.status} ${await r.text()}`; };
ok('Meta can set up the webhook only with the right words', (await hook('words')) === '200 777' && (await hook('wrong')) === '403 no');
ok('the app sees it is on; a stranger can not start a check', (await app({ action: 'config' }, '')).on === true && (await app({ action: 'start', phone: '+94773182946' }, '')).status === 401);
let c = await start('+94773182946');
ok('a check gives a link to Vela\'s number; the code itself is not stored', c.link.startsWith('https://wa.me/94770000000?text=') && /VELA-[A-Z2-9]{10}/.test(c.text) && !JSON.stringify(rows).includes(/VELA-(\w{10})/.exec(c.text)[1]), c);
ok('nobody else can look at the check', (await how(c.id, 'u2')) === 'expired' && (await how(c.id)) === 'waiting');
ok('a forged message is refused', (await wa(c.text, '94773182946', { secret: 'nope' })) === 401 && !saved.length);
await wa(c.text, '94773182946', { id: '222' }); await wa('Hello Vela', '94773182946'); ok('other numbers\' webhooks and other messages change nothing', !saved.length && (await how(c.id)) === 'waiting');
await wa(c.text, '94773182946'); ok('the right number is saved as confirmed', saved.length === 1 && saved[0].id === 'u1' && saved[0].phone === '94773182946' && saved[0].phone_confirm === true && (await how(c.id)) === 'verified', saved);
await wa(c.text, '94773182946'); ok('a code works once', saved.length === 1);
c = await start('+94711111113', 'u2'); await wa(c.text, '94773182946'); ok('a fake number: the message came from another one, nothing is saved', saved.length === 1 && (await how(c.id, 'u2')) === 'other_number');
c = await start('+94711111113', 'u2'); await wa(c.text, ''); ok('a hidden number (WhatsApp username) is not guessed', saved.length === 1 && (await how(c.id, 'u2')) === 'hidden');
c = await start('+94711111113', 'u2'); rows.find((r) => r.id === c.id).expires_at = new Date(Date.now() - 1000).toISOString(); await wa(c.text, '94711111113'); ok('after 10 minutes the code is dead', saved.length === 1 && (await how(c.id, 'u2')) === 'expired');
const old = await start('+94711111113', 'u3'); c = await start('+94711111113', 'u3'); await wa(old.text, '94711111113'); ok('a newer check ends the older one', saved.length === 1 && (await how(c.id, 'u3')) === 'waiting');
refuse = 'A user with this phone number has already been registered'; await wa(c.text, '94711111113'); ok('a number of another account is refused', (await how(c.id, 'u3')) === 'taken'); refuse = '';
let last; for (let i = 0; i < 9; i++) last = await start('+94711111113', 'u4'); ok('at most 8 checks an hour', last.error === 'too_many', last);
console.log(bad ? `${bad} failed` : 'All fine'); process.exit(bad ? 1 : 0);

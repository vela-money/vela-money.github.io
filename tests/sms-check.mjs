// Checks supabase/functions/vela-sms (phone codes through Text.lk) with a pretend Text.lk: nothing is really sent.
//     node tests/sms-check.mjs
import { createHmac, randomBytes } from 'node:crypto';
const key = randomBytes(32);
const env = { SMS_HOOK_SECRET: `v1,whsec_${key.toString('base64')}`, TEXTLK_TOKEN: 'test-token', TEXTLK_SENDER: 'Vela' };
let handler; let calls = []; let answer = () => Response.json({ status: true });
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (url, o) => { calls.push({ url, auth: o.headers.Authorization, ...JSON.parse(o.body) }); return answer(); };
const logs = []; console.error = (...a) => logs.push(a.join(' '));
await import('../supabase/functions/vela-sms/index.ts');
let n = 0;
const ask = async (data, { id = `m${++n}`, time = Math.floor(Date.now() / 1000), k = key, body = JSON.stringify(data), sent = body } = {}) => {
    const sig = createHmac('sha256', k).update(`${id}.${time}.${body}`).digest('base64');
    const r = await handler(new Request('http://x/', { method: 'POST', body: sent, headers: { 'webhook-id': id, 'webhook-timestamp': String(time), 'webhook-signature': `v1,${randomBytes(32).toString('base64')}, v1,${sig}` } }));
    return { status: r.status, ...(await r.json()) };
};
const code = (phone, user = {}) => ({ user, sms: { otp: '482913', phone } });
let bad = 0; const ok = (name, yes, info = '') => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'}  ${name}${yes ? '' : `  ${JSON.stringify(info)}`}`); };
let r = await ask(code('94773182946', { phone: '94711111112' }));
ok('a signed request sends the code to the new number, not the old one', r.status === 200 && !r.error && calls.length === 1 && calls[0].recipient === '94773182946' && calls[0].sender_id === 'Vela' && calls[0].message.includes('482913') && calls[0].message.length <= 160 && calls[0].auth === 'Bearer test-token', [r, calls]);
calls = [];
r = await ask(code('94773182947'), { k: randomBytes(32) }); ok('a wrong signature is refused', r.status === 401 && !calls.length, r);
r = await ask(code('94773182947'), { time: Math.floor(Date.now() / 1000) - 900 }); ok('an old request is refused', r.status === 401 && !calls.length, r);
r = await ask(code('94773182947'), { sent: JSON.stringify(code('94770000001')) }); ok('a changed request is refused', r.status === 401 && !calls.length, r);
for (const p of ['447700900123', '94112345678', '94791234567', '']) { r = await ask(code(p)); ok(`not a Sri Lankan mobile (${p || 'empty'}): nothing is sent`, r.error?.http_code === 400 && !calls.length, r); }
await ask(code('94773182948'), { id: 'same' }); await ask(code('94773182948'), { id: 'same' }); ok('the same request twice sends one SMS', calls.length === 1, calls);
calls = []; for (let i = 0; i < 7; i++) r = await ask(code('94773182949')); ok('at most 5 codes an hour to one number', calls.length === 5 && r.error?.http_code === 429, [calls.length, r]);
answer = () => Response.json({ status: false, message: 'Insufficient balance 94773182950 482913' }); r = await ask(code('94773182950'));
ok('Text.lk says no: the person is told, and the log has no code or number', r.status === 200 && r.error?.http_code === 502 && logs.length === 1 && !/482913|94773182950/.test(logs[0]), [r, logs]);
answer = () => { throw new Error('offline'); }; r = await ask(code('94773182951')); ok('Text.lk is down: the person is told', r.error?.http_code === 502, r);
console.log(bad ? `${bad} failed` : 'All fine'); process.exit(bad ? 1 : 0);

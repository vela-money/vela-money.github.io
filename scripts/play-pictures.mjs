// Google Play store pictures of Vela Money (default listing). Same key as play-upload.mjs (owner/, never in git).
// node scripts/play-pictures.mjs                     only shows what is on Play
// node scripts/play-pictures.mjs <folder> --send     replaces the banner and the phone pictures, and sends them for review
import { readFileSync, readdirSync } from 'node:fs';
import { createSign, createHash } from 'node:crypto';
const PKG = 'app.velamoney', dir = process.argv.slice(2).find((a) => !a.startsWith('--')), send = process.argv.includes('--send');
const key = JSON.parse(readFileSync(new URL('../owner/play-service-account.json', import.meta.url), 'utf8'));
const b64 = (x) => Buffer.from(x).toString('base64url'), now = Math.floor(Date.now() / 1000);
const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }))}`;
const tok = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${body}.${createSign('RSA-SHA256').update(body).sign(key.private_key).toString('base64url')}` }) })).json();
if (!tok.access_token) { console.error('Sign-in failed'); process.exit(1); }
const P = `androidpublisher/v3/applications/${PKG}/edits`;
const call = async (method, path, data, up) => { const r = await fetch(`https://androidpublisher.googleapis.com/${up ? 'upload/' : ''}${P}${path}`, { method, body: data, headers: { Authorization: `Bearer ${tok.access_token}`, ...(up ? { 'Content-Type': 'image/jpeg' } : {}) } }); const t = await r.text(); if (!r.ok) throw new Error(`${method} ${path.replace(/^\/\d+/, '')} -> ${r.status} ${t.slice(0, 500)}`); return t ? JSON.parse(t) : {}; };
const { id } = await call('POST', '');
try {
  const { defaultLanguage } = await call('GET', `/${id}/details`), { listings = [] } = await call('GET', `/${id}/listings`);
  const show = async () => { for (const l of listings) for (const k of ['icon', 'featureGraphic', 'phoneScreenshots', 'sevenInchScreenshots', 'tenInchScreenshots']) { const { images = [] } = await call('GET', `/${id}/listings/${l.language}/${k}`); console.log(l.language, k, images.length, images.map((i) => (i.sha256 || i.sha1 || '').slice(0, 8)).join(' ')); } };
  console.log('default', defaultLanguage, '| video', listings.map((l) => l.video || 'none').join());
  if (!dir || !send) { await show(); await call('DELETE', `/${id}`); process.exit(0); }
  const files = readdirSync(dir).filter((f) => /^Vela-play-\d.*\.jpg$/.test(f)).sort(); if (files.length !== 8) throw new Error('8 pictures expected');
  for (const [k, list] of [['featureGraphic', ['Vela-play-feature-graphic.jpg']], ['phoneScreenshots', files]]) { await call('DELETE', `/${id}/listings/${defaultLanguage}/${k}`); for (const f of list) { const d = readFileSync(`${dir}/${f}`); await call('POST', `/${id}/listings/${defaultLanguage}/${k}?uploadType=media`, d, true); console.log('put', f, createHash('sha256').update(d).digest('hex').slice(0, 8)); } }
  await call('POST', `/${id}:commit`); console.log('Saved and sent for review.');
} catch (e) { console.error(e.message); await call('DELETE', `/${id}`).catch(() => {}); process.exit(1); }

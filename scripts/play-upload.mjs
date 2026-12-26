// Uploads a Vela Money app bundle to a Google Play testing track and saves the release (not sent for review unless
// --send). Uses the service account vela-play-upload (release-to-testing rights only), key in
// owner/play-service-account.json (never in git). No packages needed.
// node scripts/play-upload.mjs <file.aab> [--track=alpha|internal] [--notes="line one|line two"] [--send] [--library-only]
// Note: Vela's Play account sends changes for review automatically, so a release can't be saved unsent from here:
// without --send it commits with ?changesNotSentForReview only where Play allows it; use --library-only when a form
// (for example the SMS permission declaration) must be filled in Play Console before review.
// node scripts/play-upload.mjs --sync-version   after every release: writes what is really live on Google Play, with its
// notes, into version.json (internal testing: testV, testNew; closed testing: v, playV, new). The app's update message
// shows the version and these notes. Commit and push version.json after it.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { createSign } from 'node:crypto';

const PKG = 'app.velamoney';
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const track = opt('track', 'alpha');
const notes = opt('notes', '').split('|').map((s) => s.trim()).filter(Boolean);
const send = args.includes('--send');
const code = opt('code', ''); // a bundle already in the library: release it instead of uploading a file
const syncVersion = args.includes('--sync-version');
const show = args.includes('--show'); // only print what is on each track
const libraryOnly = args.includes('--library-only'); // only put the bundle in the app bundle library (no release)
if (!file && !code && !show && !syncVersion) { console.error('Usage: node scripts/play-upload.mjs <file.aab> [--track=alpha] [--notes="a|b"] [--send]'); process.exit(1); }

const key = JSON.parse(readFileSync(new URL('../owner/play-service-account.json', import.meta.url), 'utf8'));
const b64 = (x) => Buffer.from(x).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
const claim = b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key).toString('base64url');
const tok = await (await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
})).json();
if (!tok.access_token) { console.error('Sign-in failed:', JSON.stringify(tok)); process.exit(1); }
const auth = { Authorization: `Bearer ${tok.access_token}` };
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PKG}`;
const call = async (method, url, body, extra = {}) => {
  const r = await fetch(url, { method, headers: { ...auth, ...(body && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${url.replace(API, '')} -> ${r.status} ${t.slice(0, 900)}`);
  return t ? JSON.parse(t) : {};
};

const edit = await call('POST', `${API}/edits`, {});
console.log('Edit opened');
if (show) {
  const { tracks = [] } = await call('GET', `${API}/edits/${edit.id}/tracks`);
  tracks.forEach((t) => (t.releases || []).forEach((x) => console.log(t.track, x.status, x.name, (x.versionCodes || []).join(','), JSON.stringify((x.releaseNotes || []).map((n) => n.text)))));
  // Review state of each release (IN_REVIEW, PUBLISHED, NOT_APPROVED, QUEUED...)
  for (const t of ['alpha', 'internal', 'production']) { try { const { releases = [] } = await call('GET', `${API}/tracks/${t}/releases`); releases.forEach((x) => console.log('state', t, x.releaseName, (x.releaseLifecycleState || '').replace('RELEASE_LIFECYCLE_STATE_', ''))); } catch (e) { console.log('state', t, e.message.slice(0, 160)); } }
  await call('DELETE', `${API}/edits/${edit.id}`);
  process.exit(0);
}
if (syncVersion) {
  const at = new URL('../version.json', import.meta.url), d = JSON.parse(readFileSync(at, 'utf8'));
  const { tracks = [] } = await call('GET', `${API}/edits/${edit.id}/tracks`);
  await call('DELETE', `${API}/edits/${edit.id}`);
  for (const t of ['internal', 'alpha']) {
    const rel = ((tracks.find((x) => x.track === t) || {}).releases || []).find((x) => x.status === 'completed');
    // Google limits how often the review state can be read. Internal testing has no review: a completed release is enough.
    let releases = null;
    try { releases = (await call('GET', `${API}/tracks/${t}/releases`)).releases || []; } catch (e) { console.log(`${t}: the state could not be read (${/quota/i.test(e.message) ? 'Google\'s limit, try later' : e.message.slice(0, 120)})`); }
    const live = rel && (!releases ? t === 'internal' : releases.some((x) => x.releaseName === rel.name && /_PUBLISHED$/.test(x.releaseLifecycleState || '')));
    if (!live || !/^\d+\.\d+\.\d+$/.test(rel.name)) { console.log(`${t}: ${rel ? rel.name : 'nothing'} is not live yet, left as it was`); continue; }
    const list = (((rel.releaseNotes || [])[0] || {}).text || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 3);
    if (t === 'internal') Object.assign(d, { testV: rel.name, testNew: list }); else Object.assign(d, { v: rel.name, playV: rel.name, new: list });
    console.log(`${t}: ${rel.name}`, list);
  }
  writeFileSync(at, `${JSON.stringify(d, null, 2)}\n`);
  process.exit(0);
}
let up = { versionCode: code };
if (!code) {
const bytes = readFileSync(file);
console.log(`Uploading ${file} (${(statSync(file).size / 1048576).toFixed(1)} MB)...`);
up = await call('POST', `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PKG}/edits/${edit.id}/bundles?uploadType=media`, bytes, { 'Content-Type': 'application/octet-stream' });
console.log(`Uploaded: versionCode ${up.versionCode}`);
}
if (!libraryOnly) await call('PUT', `${API}/edits/${edit.id}/tracks/${track}`, {
  track,
  releases: [{ versionCodes: [String(up.versionCode)], status: 'completed', ...(notes.length ? { releaseNotes: [{ language: 'en-US', text: notes.join('\n') }] } : {}) }],
});
if (!libraryOnly) console.log(`Release set on track "${track}"`);
// Google cancels a running review by default; stop with an error instead, unless --restart-review.
await call('POST', `${API}/edits/${edit.id}:commit?changesInReviewBehavior=${args.includes('--restart-review') ? 'CANCEL_IN_REVIEW_AND_SUBMIT' : 'ERROR_IF_IN_REVIEW'}${send || libraryOnly ? '' : '&changesNotSentForReview=true'}`);
console.log(libraryOnly ? 'Saved in the app bundle library (no release yet).' : send ? 'Saved and sent for review.' : 'Saved, not sent for review yet.');

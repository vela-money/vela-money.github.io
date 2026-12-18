// One-time (build-time) fallback for brands whose own site and app gave no usable icon: the official logo file that
// Wikidata lists for the company (property P154, stored on Wikimedia Commons), centred on a white square.
// Every result must be checked by eye before it ships. The app never downloads logos while it runs.
// Needs sharp. Usage: node scripts/fetch-logos-wiki.mjs slug=Search words [slug=Search words ...]
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const root = process.env.VELA_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = join(root, 'logos', '.wiki-download');
const UA = 'VelaLogoFetcher/1.0 (https://vela-money.app)';
const get = (url) => {
    const r = spawnSync('curl', ['-sL', '--max-time', '25', '-A', UA, '-o', tmp, '-w', '%{http_code}', url], { encoding: 'utf8' });
    return /^2/.test(String(r.stdout)) && existsSync(tmp) ? readFileSync(tmp) : null;
};
const json = (url) => { const b = get(url); try { return b ? JSON.parse(b.toString('utf8')) : null; } catch (e) { return null; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
for (const arg of process.argv.slice(2)) {
    const [slug, query] = arg.split('=');
    const found = json(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=6&search=${encodeURIComponent(query)}`);
    let file = null, label = '';
    for (const hit of (found && found.search) || []) {
        const ent = json(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&property=P154&entity=${hit.id}`);
        // The current logo: the one marked preferred, else one with no end date (old logos carry an end date, P582).
        const all = (ent && ent.claims && ent.claims.P154) || [];
        const c = all.find((x) => x.rank === 'preferred') || all.find((x) => !(x.qualifiers && x.qualifiers.P582)) || all[all.length - 1];
        if (c) { file = c.mainsnak.datavalue.value; label = `${hit.label} (${hit.description || ''})`; break; }
        await sleep(200);
    }
    if (!file) { out.push(`${slug}: no logo on Wikidata`); continue; }
    const png = get(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=320`);
    if (!png) { out.push(`${slug}: download failed (${file})`); continue; }
    try {
        const logo = await sharp(png).trim({ threshold: 10 }).resize(104, 104, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer();
        const webp = await sharp({ create: { width: 128, height: 128, channels: 4, background: '#ffffff' } })
            .composite([{ input: logo, left: 12, top: 12 }]).webp({ quality: 88 }).toBuffer();
        writeFileSync(join(root, 'logos', `${slug}.webp`), webp);
        out.push(`${slug} <- ${label} [${file}]`);
    } catch (e) { out.push(`${slug}: ${e.message}`); }
    await sleep(400);
}
console.log(out.join('\n'));

// One-time (build-time) download of the game icons listed in scripts/games.txt into logos/game-<slug>.webp:
// PC games from Steam's own icon for the game, phone games from their App Store icon (publisher checked).
// Each name is checked against the store's name before saving. The app never downloads icons while it runs.
// Needs sharp:  npm i sharp   then:  node scripts/fetch-game-icons.mjs [--only=slug,slug]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const root = process.env.VELA_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const only = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const tmp = join(root, 'logos', '.game-download');
const get = (url) => {
    const r = spawnSync('curl', ['-sL', '--max-time', '20', '-A', 'Mozilla/5.0 (compatible; VelaLogoFetcher/1.0)', '-o', tmp, '-w', '%{http_code}', url], { encoding: 'utf8' });
    return /^2/.test(String(r.stdout)) && existsSync(tmp) ? readFileSync(tmp) : null;
};
const json = (url) => { const b = get(url); try { return b ? JSON.parse(b.toString('utf8')) : null; } catch (e) { return null; } };
const simple = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');

// Steam icons are .ico files with plain bitmaps inside: take the biggest and turn it into RGBA pixels.
const fromIco = (buf) => {
    let best = null;
    for (let i = 0, n = buf.readUInt16LE(4); i < n; i++) {
        const e = 6 + i * 16;
        const w = buf[e] || 256;
        if (!best || w > best.w) best = { w, size: buf.readUInt32LE(e + 8), off: buf.readUInt32LE(e + 12) };
    }
    const d = buf.subarray(best.off, best.off + best.size);
    if (d.readUInt32BE(0) === 0x89504e47) return { png: d };
    const w = d.readInt32LE(4), h = d.readInt32LE(8) / 2, bpp = d.readUInt16LE(14), hdr = d.readUInt32LE(0);
    if (bpp !== 32) return null;
    const px = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const s = hdr + ((h - 1 - y) * w + x) * 4, t = (y * w + x) * 4;
        px[t] = d[s + 2]; px[t + 1] = d[s + 1]; px[t + 2] = d[s]; px[t + 3] = d[s + 3];
    }
    return { raw: px, w, h };
};

const lines = readFileSync(join(root, 'scripts', 'games.txt'), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => l.split(' | ').map((x) => x.trim())).filter((p) => !only.length || only.includes(p[0]));
const got = [], failed = [];
for (const [slug, name, src] of lines) {
    if (!src || src === '-') continue;
    let img = null, from = '';
    try {
        if (src.startsWith('steam:')) {
            const id = src.slice(6);
            const info = json(`https://api.steamcmd.net/v1/info/${id}`);
            const c = info && info.data && info.data[id] && info.data[id].common;
            if (!c || !c.clienticon) { failed.push(`${slug} (no Steam icon)`); continue; }
            from = c.name;
            const a = simple(c.name), b = simple(name);
            if (!a.includes(b.slice(0, 6)) && !b.includes(a.slice(0, 6))) { failed.push(`${slug}: Steam says "${c.name}"`); continue; }
            const ico = get(`https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${id}/${c.clienticon}.ico`);
            let dec = null;
            try { dec = ico && fromIco(ico); } catch (e) { dec = null; }
            if (dec && (dec.png || dec.w >= 96)) img = dec.png ? sharp(dec.png) : sharp(dec.raw, { raw: { width: dec.w, height: dec.h, channels: 4 } });
            else {
                // No big icon: the game's cover from its Steam page, the middle square of it.
                const cover = get(`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`);
                if (!cover) { failed.push(`${slug} (no icon or cover)`); continue; }
                const meta = await sharp(cover).metadata();
                const side = Math.min(meta.width, meta.height);
                img = sharp(cover).extract({ left: Math.floor((meta.width - side) / 2), top: Math.floor((meta.height - side) / 2), width: side, height: side });
                from += ' (cover)';
            }
        } else if (src.startsWith('play:')) {
            // The game's official Google Play listing: its icon, only when the publisher is the one named.
            const [pkg, who] = src.slice(5).split('~');
            const page = get(`https://play.google.com/store/apps/details?id=${pkg}&hl=en&gl=US`);
            const ld = page && /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/.exec(page.toString('utf8'));
            let info = null;
            try { info = ld && JSON.parse(ld[1]); } catch (e) { info = null; }
            const author = info && info.author ? String(info.author.name) : '';
            if (!info || !info.image || !author.toLowerCase().includes(who.toLowerCase())) { failed.push(`${slug}: Play publisher "${author}"`); continue; }
            from = `${info.name} / ${author}`;
            const png = get(`${info.image}=s192-rp`);
            if (!png) { failed.push(`${slug} (download)`); continue; }
            img = sharp(png);
        } else if (src.startsWith('ios:')) {
            const [term, seller] = src.slice(4).split('~');
            await new Promise((r) => setTimeout(r, 4000)); // Apple allows about 20 searches a minute
            const r = json(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&limit=8&country=us`);
            const hit = r && r.results.find((x) => String(x.sellerName + ' ' + x.artistName).toLowerCase().includes(seller.toLowerCase()));
            if (!hit) { failed.push(`${slug}: no App Store app from ${seller}`); continue; }
            from = `${hit.trackName} / ${hit.sellerName}`;
            const png = get(hit.artworkUrl512);
            if (!png) { failed.push(`${slug} (download)`); continue; }
            img = sharp(png);
        }
        const webp = await img.resize(96, 96, { fit: 'cover' }).webp({ quality: 84 }).toBuffer();
        writeFileSync(join(root, 'logos', `game-${slug}.webp`), webp);
        got.push(`${slug} <- ${from}`);
    } catch (e) { failed.push(`${slug} (${e.message})`); }
}
console.log(`saved ${got.length}\n${got.join('\n')}\n\nfailed ${failed.length}\n${failed.join('\n')}`);

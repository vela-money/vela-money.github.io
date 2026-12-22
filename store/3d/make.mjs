// node store/3d/make.mjs usd|lkr            the 8 pictures (1080x1920), the banner (1024x500) and a preview
// node store/3d/make.mjs usd|lkr one <js> <file.jpg> <w> <h>   any one moment
// node store/3d/make.mjs usd|lkr film <from> <to> <fps> <dir>  frames of the video (needs film.js)
import { launch } from '../../tests/headless.mjs';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [, , cur = 'usd', mode = 'all', a, b, c, d] = process.argv, here = fileURLToPath(new URL('.', import.meta.url));
const OUT = here + (cur === 'lkr' ? '../sri-lanka/' : '../world/'); mkdirSync(OUT, { recursive: true });
const NAMES = ['1-every-payment', '2-know-where-it-goes', '3-bank-alerts', '4-whole-month', '5-goals', '6-budgets', '7-bills', '8-currencies'];
const p = await launch({ width: 1080, height: 1920 });
const size = (width, height) => p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
const snap = async (file, js, w, h, q = 95) => { await size(w, h); await p.evaluate(`${js};1`); const r = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: q, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }); writeFileSync(file, Buffer.from(r.data, 'base64')); };
await size(1080, 1920); await p.open(`http://localhost:5510/store/3d/index.html?${cur}`);
await p.evaluate('new Promise((ok,no)=>{const t=Date.now();(function f(){window.READY?ok(1):Date.now()-t>25000?no(new Error("not ready")):setTimeout(f,50)})()})').catch((e) => { console.log(String(e).slice(0, 200), p.pageErrors); process.exit(1); });
if (mode === 'all') {
  const dir = a ? a + '/' : OUT; for (let i = 0; i < 8; i++) await snap(`${dir}Vela-play-${NAMES[i]}.jpg`, `pic(${i})`, 1080, 1920);
  await snap(`${dir}Vela-play-feature-graphic.jpg`, 'banner()', 1024, 500, 97);
  const im = NAMES.map((n) => `<img height="640" style="margin-right:8px" src="data:image/jpeg;base64,${readFileSync(`${dir}Vela-play-${n}.jpg`).toString('base64')}">`).join('');
  await size(2944, 640); await p.open('about:blank'); await p.evaluate(`document.body.style.cssText='margin:0;background:#fff;white-space:nowrap;font-size:0';document.body.innerHTML=${JSON.stringify(im)};Promise.all([...document.images].map(i=>i.decode())).then(()=>1)`);
  const r = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(dir + 'preview-all.jpg', Buffer.from(r.data, 'base64'));
} else if (mode === 'one') await snap(b, a, +c, +d);
else if (mode === 'sheet') { const im = []; await size(1920, 1080); for (const t of a.split(',')) { await p.evaluate(`film(${t});1`); const r = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 0.33 } }); im.push([t, r.data]); }
  await size(1920, Math.ceil(im.length / 3) * 362); await p.open('about:blank'); await p.evaluate(`document.body.style.cssText='margin:0;font:0/0 a';document.body.innerHTML=${JSON.stringify(im.map(([t, d]) => `<div style="display:inline-block;position:relative;margin:2px"><img src="data:image/jpeg;base64,${d}" width="634"><b style="position:absolute;left:4px;top:4px;background:#ff0;font:14px Arial">${t}</b></div>`).join(''))};Promise.all([...document.images].map(i=>i.decode())).then(()=>1)`); const r = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(b, Buffer.from(r.data, 'base64')); }
else if (mode === 'cues') writeFileSync(a, JSON.stringify(await p.evaluate('CUES')));
else if (mode === 'film') for (let i = +a; i < +b; i++) await snap(`${d}/f${String(i).padStart(5, '0')}.jpg`, `film(${i / +c})`, 1920, 1080, 94);
if (p.pageErrors.length) console.log(p.pageErrors.slice(0, 3)); await p.close(); process.exit(0);

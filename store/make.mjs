// node store/make.mjs usd|lkr   cuts panorama.html into 8 Play Store pictures (1080x1920) and draws the feature graphic (1024x500)
import { launch } from '../tests/headless.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const d = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/');
const CUR = process.argv[2] === 'lkr' ? 'lkr' : 'usd', OUT = CUR === 'lkr' ? 'sri-lanka/' : 'world/';
mkdirSync(d + OUT, { recursive: true });
const NAMES = ['1-every-payment', '2-know-where-it-goes', '3-bank-alerts', '4-whole-month', '5-goals', '6-budgets', '7-bills', '8-currencies'];
const p = await launch({ width: 1600, height: 1920 }), w = (m) => new Promise((r) => setTimeout(r, m));
await p.send('Emulation.setDeviceMetricsOverride', { width: 8640, height: 1920, deviceScaleFactor: 1, mobile: false });
await p.open('file:///' + d + 'panorama.html?' + CUR);
await p.evaluate("Promise.all([...document.images].map((i)=>i.decode())).then(()=>document.fonts.ready).then(()=>1)"); await w(600);
const shot = async (file, clip, q) => { const r = await p.send('Page.captureScreenshot', { format: q ? 'jpeg' : 'png', ...(q ? { quality: q } : {}), clip: { ...clip, scale: clip.scale || 1 }, captureBeyondViewport: true }); writeFileSync(d + OUT + file, Buffer.from(r.data, 'base64')); };
for (let i = 0; i < 8; i++) await shot(`Vela-play-${NAMES[i]}.jpg`, { x: i * 1080, y: 0, width: 1080, height: 1920 }, 95);
await shot('preview-all.jpg', { x: 0, y: 0, width: 8640, height: 1920, scale: 0.22 }, 88);
await p.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 500, deviceScaleFactor: 1, mobile: false });
await p.open('file:///' + d + 'feature.html?' + CUR); await p.evaluate("Promise.all([...document.images].map((i)=>i.decode())).then(()=>document.fonts.ready).then(()=>1)"); await w(400);
await shot('Vela-play-feature-graphic.jpg', { x: 0, y: 0, width: 1024, height: 500 }, 96);
await p.close(); process.exit(0);

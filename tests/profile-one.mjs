// Profiles one action many times on a 4x slowed CPU with 3,100 entries; lists the functions that take the time.
// node tests/profile-one.mjs "<js to run>" [times]
import { launch, APP_READY } from './headless.mjs';
import { readFileSync } from 'node:fs';
const url = 'http://localhost:5510/app/index.html';
const SEED = readFileSync(new URL('./perf.mjs', import.meta.url), 'utf8').match(/const SEED = `([\s\S]*?)`;/)[1];
const code = process.argv[2];
const times = Number(process.argv[3] || 4);
const page = await launch({ width: 412, height: 915 });
await page.open(url); await page.evaluate(APP_READY); await page.evaluate(SEED);
await page.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.open(url); await page.evaluate(APP_READY); await page.evaluate('new Promise((r) => setTimeout(r, 800))');
await page.send('Profiler.enable');
await page.send('Profiler.setSamplingInterval', { interval: 200 });
await page.send('Profiler.start');
await page.evaluate(`(async () => { for (let k = 0; k < ${times}; k++) { ${code}; document.body.offsetHeight; await new Promise((r) => setTimeout(r, 200)); } })()`);
const { profile } = await page.send('Profiler.stop');
const self = new Map(), incl = new Map();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map(); profile.nodes.forEach((n) => (n.children || []).forEach((c) => parent.set(c, n.id)));
const key = (n) => { const f = n.callFrame; return `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; };
profile.samples.forEach((id, i) => {
    const d = (profile.timeDeltas[i] || 0) / 1000; let n = byId.get(id);
    self.set(key(n), (self.get(key(n)) || 0) + d);
    const seen = new Set(); let cur = id;
    while (cur != null) { const k = key(byId.get(cur)); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + d); } cur = parent.get(cur); }
});
console.log('--- self ---');
[...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, v]) => console.log(`${(v / times).toFixed(0).padStart(6)} ms  ${k}`));
console.log('--- including what they call ---');
[...incl.entries()].filter(([k]) => /app\.js/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 22).forEach(([k, v]) => console.log(`${(v / times).toFixed(0).padStart(6)} ms  ${k}`));
await page.close();

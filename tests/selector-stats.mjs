// Which CSS rules cost the most style time on one action (Chrome's selector stats). node tests/selector-stats.mjs "<js>"
import { launch, APP_READY } from './headless.mjs';
import { readFileSync } from 'node:fs';
const url = 'http://localhost:5510/app/index.html';
const SEED = readFileSync(new URL('./perf.mjs', import.meta.url), 'utf8').match(/const SEED = `([\s\S]*?)`;/)[1];
const page = await launch({ width: 412, height: 915 });
await page.open(url); await page.evaluate(APP_READY); await page.evaluate(SEED);
await page.open(url); await page.evaluate(APP_READY); await page.evaluate('new Promise((r) => setTimeout(r, 1500))');
const events = [];
page.on('Tracing.dataCollected', (p) => events.push(...p.value));
const done = new Promise((r) => page.on('Tracing.tracingComplete', r));
await page.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-blink.debug', transferMode: 'ReportEvents' });
await page.evaluate(`(async () => { for (let k = 0; k < 2; k++) { ${process.argv[2]}; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise((r) => setTimeout(r, 300)); } })()`);
await page.send('Tracing.end');
await done;
const agg = new Map();
let styleMs = 0;
for (const e of events) {
    if (e.name === 'UpdateLayoutTree' && e.dur) styleMs += e.dur / 1000;
    const st = e.args && (e.args.selector_stats || (e.args.data && e.args.data.selector_stats));
    if (!st) continue;
    for (const x of st.selector_timings || []) {
        const v = agg.get(x.selector) || { us: 0, att: 0, match: 0 };
        v.us += x['elapsed (us)']; v.att += x.match_attempts; v.match += x.match_count; agg.set(x.selector, v);
    }
}
const total = [...agg.values()].reduce((a, v) => a + v.us, 0);
console.log(`style total ${styleMs.toFixed(0)} ms; selector matching ${(total / 1000).toFixed(0)} ms over ${agg.size} selectors`);
[...agg.entries()].sort((a, b) => b[1].us - a[1].us).slice(0, Number(process.argv[3] || 30)).forEach(([k, v]) => console.log(`${(v.us / 1000).toFixed(1).padStart(6)} ms  tries ${String(v.att).padStart(6)} hits ${String(v.match).padStart(5)}  ${k.slice(0, 120)}`));
await page.close();

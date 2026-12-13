// Browser work for one action on a 4x slowed CPU with 3,100 entries: script, style, layout and paint time,
// and which app functions forced a layout in the middle of drawing. node tests/trace-one.mjs "<js>" [times] [--light]
import { launch, APP_READY } from './headless.mjs';
import { readFileSync } from 'node:fs';
const url = 'http://localhost:5510/app/index.html';
const SEED = readFileSync(new URL('./perf.mjs', import.meta.url), 'utf8').match(/const SEED = `([\s\S]*?)`;/)[1];
const code = process.argv[2];
const times = Number(process.argv[3] || 3);
const page = await launch({ width: 412, height: 915 });
if (process.argv.includes('--light')) await page.setSize(412, 915, { dark: false });
await page.open(url); await page.evaluate(APP_READY); await page.evaluate(SEED);
await page.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.open(url); await page.evaluate(APP_READY); await page.evaluate('new Promise((r) => setTimeout(r, 1500))');
const events = [];
page.on('Tracing.dataCollected', (p) => events.push(...p.value));
const done = new Promise((r) => page.on('Tracing.tracingComplete', r));
await page.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack,blink', transferMode: 'ReportEvents' });
await page.evaluate(`(async () => { for (let k = 0; k < ${times}; k++) { ${code}; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise((r) => setTimeout(r, 300)); } })()`);
await page.send('Tracing.end');
await done;
const sum = new Map();
const forced = new Map();
for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue;
    const name = { UpdateLayoutTree: 'Style', Layout: 'Layout', Paint: 'Paint', PaintImage: 'Paint', RasterTask: 'Raster (GPU thread)', 'PrePaint': 'PrePaint', Layerize: 'Layerize', FunctionCall: 'Script', EvaluateScript: 'Script', TimerFire: 'Script', FireAnimationFrame: 'Script', EventDispatch: 'Script', 'v8.run': 'Script', ParseHTML: 'Parse HTML', HitTest: 'HitTest', 'Commit': 'Commit' }[e.name];
    if (process.env.ALLSTYLE && e.name === 'UpdateLayoutTree') console.log('style', (e.dur / 1000).toFixed(1), JSON.stringify(e.args).slice(0, 300));
    if (name) sum.set(name, (sum.get(name) || 0) + e.dur / 1000);
    if ((e.name === 'Layout' || e.name === 'UpdateLayoutTree') && e.args && (e.args.beginData && e.args.beginData.stackTrace || e.args.data && e.args.data.stackTrace)) {
        const st = (e.args.beginData && e.args.beginData.stackTrace) || e.args.data.stackTrace;
        const f = st.find((s) => /app\.js/.test(s.url)) || st[0];
        const k = `${e.name === 'Layout' ? 'layout' : 'style '} ${f.functionName || '(anon)'}:${f.lineNumber + 1}`;
        const v = forced.get(k) || { n: 0, ms: 0, els: 0 }; v.n++; v.ms += e.dur / 1000; v.els += (e.args.elementCount || (e.args.endData && e.args.endData.elementCount) || 0); forced.set(k, v);
    }
}
console.log(`per run (${times} runs):`);
[...sum.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${k.padEnd(20)} ${(v / times).toFixed(0).padStart(6)} ms`));
console.log('forced by app code (style/layout read right after a change):');
[...forced.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, 15).forEach(([k, v]) => console.log(`  ${(v.ms / times).toFixed(0).padStart(5)} ms  x${(v.n / times).toFixed(1)}  ${k}${v.els ? `  (${Math.round(v.els / v.n)} elements each)` : ''}`));
await page.close();

// Smoothness check: scrolls a page like a finger on a phone (CPU slowed 4x, about a mid-range phone) and counts
// frames that took too long. node tests/scroll-check.mjs [app|web|both] [--cpu=4]
import { launch, APP_READY } from './headless.mjs';
import { readFileSync } from 'node:fs';
const which = process.argv[2] || 'both';
const base = process.env.BASE || 'http://localhost:5510';
const cpu = Number((process.argv.find((a) => a.startsWith('--cpu=')) || '--cpu=4').split('=')[1]);
const SEED = readFileSync(new URL('./perf.mjs', import.meta.url), 'utf8').match(/const SEED = `([\s\S]*?)`;/)[1];
const page = await launch({ width: 412, height: 915 });
const watch = `(() => { window.__frames = []; let last = performance.now(); const tick = (t) => { window.__frames.push(t - last); last = t; if (!window.__stopFrames) requestAnimationFrame(tick); }; window.__stopFrames = false; requestAnimationFrame(tick); })()`;
const report = `(() => { window.__stopFrames = true; const f = window.__frames.slice(2); const slow = f.filter((d) => d > 25).length; const bad = f.filter((d) => d > 50).length; const sorted = [...f].sort((a, b) => a - b); return { frames: f.length, slow, bad, p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] || 0), worst: Math.round(sorted[sorted.length - 1] || 0) }; })()`;
const scroll = async (dist, times = 3) => {
    for (let k = 0; k < times; k++) {
        await page.send('Input.synthesizeScrollGesture', { x: 200, y: 600, yDistance: -dist, speed: 1600, gestureSourceType: 'touch' });
        await page.send('Input.synthesizeScrollGesture', { x: 200, y: 300, yDistance: dist, speed: 1600, gestureSourceType: 'touch' });
    }
};
const line = (name, r) => console.log(`${name.padEnd(28)} ${String(r.frames).padStart(4)} frames, ${String(r.slow).padStart(3)} slow (>25 ms), ${String(r.bad).padStart(3)} very slow (>50 ms), 95% under ${r.p95} ms, worst ${r.worst} ms`);
try {
    if (which === 'app' || which === 'both') {
        await page.open(base + '/app/index.html'); await page.evaluate(APP_READY); await page.evaluate(SEED);
        await page.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        await page.open(base + '/app/index.html'); await page.evaluate(APP_READY); await page.evaluate('new Promise((r) => setTimeout(r, 2500))');
        for (const tab of ['dashboard', 'activity', 'plan', 'analytics', 'settings']) {
            await page.evaluate(`switchTab('${tab}', { fromHistory: true }); new Promise((r) => setTimeout(r, 1500))`);
            await page.evaluate(watch);
            await scroll(1400, 2);
            line(`App ${tab}`, await page.evaluate(report));
        }
        await page.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    if (which === 'web' || which === 'both') {
        await page.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        await page.open(base + '/'); await page.evaluate('new Promise((r) => setTimeout(r, 3000))');
        await page.evaluate(watch);
        for (let k = 0; k < 6; k++) await page.send('Input.synthesizeScrollGesture', { x: 200, y: 700, yDistance: -1500, speed: 1400, gestureSourceType: 'touch' });
        line('Website, scrolling down', await page.evaluate(report));
        await page.evaluate(watch);
        for (let k = 0; k < 6; k++) await page.send('Input.synthesizeScrollGesture', { x: 200, y: 200, yDistance: 1500, speed: 1400, gestureSourceType: 'touch' });
        line('Website, scrolling up', await page.evaluate(report));
    }
    if (page.pageErrors.length) console.log('Errors:', page.pageErrors.slice(0, 3).join(' | '));
} catch (e) { console.error('Could not measure:', e.message); }
await page.close();

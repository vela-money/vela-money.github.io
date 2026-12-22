// The Play video, 25 seconds, 120 beats a minute (music: owner/social/intro/sound.mjs). film(t) draws any moment; CUES are its sounds.
const T = document.getElementById('txt');
window.CUES = []; const cue = (t, k, x) => CUES.push([+t.toFixed(3), k, x || 0]);
const IN = [6, 8, 10, 12, 14, 16, 17, 18]; // when each set comes
const drops = []; { const m = window.sets, make = window.makeCoin; for (let i = 0; i < 8; i++) { const c = make(CUR); c.scale.setScalar(0.52); m[0].g.parent.add(c); drops.push(c); } }
cue(0, 'slam'); cue(0.2, 'count'); cue(1, 'coin'); for (let i = 0; i < 8; i++) { cue(1.5 + i * 0.25, 'hit', i); if (i % 2) cue(1.4 + i * 0.25, 'whip', i); }
cue(4, 'sad'); cue(5.05, 'rise'); cue(6, 'boom'); cue(6.5, 'chime'); [7.75, 9.75, 11.75, 13.75, 15.75, 16.8, 17.8].forEach((t) => cue(t, 'whoosh'));
[8.2, 8.4, 8.6, 8.8].forEach((t, i) => cue(t, 'pop', i % 3)); cue(10.35, 'ding', 0); cue(10.95, 'ding', 1); cue(12, 'boom2'); [12.2, 12.45, 12.7].forEach((t, i) => cue(t, 'tick', i)); cue(14.3, 'coin'); cue(14.75, 'coin'); cue(16.2, 'stamp', 0); cue(17.15, 'ding', 2);
[18, 18.5, 19, 19.5].forEach((t, i) => cue(t, 'slam', i)); cue(20, 'boom'); cue(20.55, 'chime'); cue(21.2, 'sparkle');
const say = [ // from, to, words, size, centered
  [0.05, 3.85, 'Payday.', 250, 1], [4, 5.75, 'Where did it all go?', 170, 1], [6.15, 7.75, 'Meet\nVela Money', 150], [8.05, 9.75, WORDS[1], 150], [10.05, 11.75, WORDS[2], 126], [12.05, 13.75, WORDS[3], 126], [14.05, 15.75, WORDS[4], 138], [16.05, 16.85, 'Keep to\na budget', 150], [17.05, 17.85, WORDS[6], 150],
  [18, 18.5, LKR ? 'Rupees.' : 'Dollars.', 190], [18.5, 19, LKR ? 'Dollars.' : 'Euros.', 190], [19, 19.5, LKR ? 'Euros.' : 'Pounds.', 190], [19.5, 20.05, 'Yours.', 190]];
const ink = (u) => (u < 4.5 ? '#2a1c5e' : '#ffffff');
const io = (k) => { k = clamp(k); return k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; };
window.film = (t) => { size(1920, 1080, 1.5);
  let n = 0, x = 0, u = 0; IN.forEach((s, i) => { if (!i) return; const k = io((t - s + 0.32) / 0.64); if (k > 0) { x = mix((i - 1) * STEP, i * STEP, k); u = mix(i - 1, i, k); } if (t >= s) n = i; });
  const on = {}; IN.forEach((s, i) => { const nx = IN[i + 1] ?? 99; if (t > s - 0.32 && t < nx + 0.4) on[i] = (t - s + 0.06) / (i > 4 ? 0.7 : 1); });
  const intro = clamp((t - 5.1) / 0.9), end = io((t - 19.95) / 1.3), here = t - IN[n], side = mix(0, -2.15, io((t - 5.2) / 0.9));
  const pos = [x + side + Math.sin(here * 0.9) * 0.18 - end * 0.6, mix(1.5, 2.1, intro) - end * 0.5, mix(12.6 - t * 0.12, 12.9 - Math.min(here, 2) * 0.32, io(intro)) + end * 2.4], shake = t >= 6 && t < 6.5 ? Math.sin(t * 90) * 0.05 * (6.5 - t) : 0;
  view({ t, u: t < 6 ? 0 : u, fov: 26, pos: [pos[0], pos[1] + shake, pos[2]], look: [x + side - end * 0.6, mix(2.3, 2.3, intro) + shake + end * 0.55, 0], roll: Math.sin(io((t - IN[n] + 0.32) / 0.64) * Math.PI) * 0.0, on, moon: 0, sun: t < 5 ? 0 : 0.17 });
  T.innerHTML = say.map(([a, b, w, s, mid]) => { if (t < a || t >= b) return ''; const lines = w.split('\n'), fast = b - a < 0.6, o = clamp((b - t) / 0.16);
    return `<div class="h" style="${mid ? 'top:' + (540 - s * 0.95) + 'px' : `left:120px;text-align:left;top:${500 - lines.length * s * 0.5}px`};font-size:${s}px;color:${ink(t < 6 ? 0 : u)};opacity:${fast ? 1 : o}">` + lines.map((l, i) => { const k = clamp((t - a - i * 0.09) / (fast ? 0.14 : 0.42)), e = 1 - (1 - k) ** 4; return `<div style="overflow:hidden;padding:.04em 0 .2em;margin-bottom:-.2em"><div style="transform:translateY(${(1 - e) * (fast ? 30 : 110)}%) ${fast ? `scale(${1.12 - 0.12 * e})` : ''};transform-origin:left">${l}</div></div>`; }).join('') + '</div>'; }).join('')
    + (t > 20.2 ? (() => { const e = 1 - (1 - clamp((t - 20.2) / 0.6)) ** 4, f = 1 - (1 - clamp((t - 20.75) / 0.6)) ** 4; return `<div class="logo" style="left:120px;top:370px;font-size:126px;opacity:${e};transform:translateY(${(1 - e) * 60}px)"><span>${LOGO}</span>Vela Money</div><div class="h" style="left:124px;text-align:left;top:610px;font-size:64px;font-weight:700;letter-spacing:-.02em;opacity:${f};transform:translateY(${(1 - f) * 40}px)">Every payment, in one place</div>`; })() : '');
};
// The coins of the first seconds: they float over the sea, then fall into it one by one
window.beforeView = (t) => drops.forEach((c, i) => { c.visible = t < 4 && document.getElementById('txt').dataset.film === '1'; const a = 1.5 + i * 0.25, k = back(clamp((t - 0.15 - i * 0.05) / 0.5)), f = Math.max(0, t - a + 0.22); c.position.set(-3.85 + i * 1.1, 1.05 + Math.sin(t * 2 + i) * 0.07 + (1 - k) * 5 - f * f * 24, 1.2); c.rotation.set(0.12 + f * 5, Math.sin(t * 1.4 + i) * 0.5, f * 2); if (c.position.y < -3) c.visible = false; });
const plain = window.film; window.film = (t) => { T.dataset.film = '1'; plain(t); };

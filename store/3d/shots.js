// The eight pictures and the banner.
const T = document.getElementById('txt');
const WORDS = ['Every payment,\nin one place', 'Know where\nit goes', 'Bank alerts\nbecome entries', 'See the whole\nmonth at once', 'Save for\nwhat matters', 'Budgets that\nkeep you steady', 'Bills that\nremind you', 'Your money,\nyour currency'];
const pic = (n) => { size(1080, 1920); const x = n * STEP;
  view({ t: 2.2 + n * 1.7, u: n, fov: 30, pos: [x, 2.2, 13], look: [x, 2.78, 0], squeeze: n === 7 ? 0.8 : 0.88, on: { [n]: 9 }, moon: 0, sun: 0 });
  T.innerHTML = `<div class="h${n < 5 ? ' dark' : ''}" style="top:124px;font-size:132px">${WORDS[n]}</div>`; };
const banner = () => { size(1024, 500); view({ t: 2.6, u: 5.45, fov: 24, pos: [-2.3, 1.7, 12.4], look: [-2.3, 2.15, 0], on: { 0: 9 }, sun: 0.2, after: (s) => { const [p, b, c, d] = s[0].g.children; p.position.set(0.9, 1.75, 0); p.scale.setScalar(0.95); b.position.set(-0.85, 0.02, 1.2); b.scale.setScalar(0.58); c.position.set(2.1, 0.6, 1.0); d.position.set(2.3, 3.4, -0.5); } });
  T.innerHTML = `<div class="logo" style="left:62px;top:96px;font-size:34px"><span>${LOGO}</span>Vela Money</div><div class="h" style="left:62px;right:auto;text-align:left;top:178px;font-size:70px">Every payment,\nin one place</div>`; };
Object.assign(window, { pic, banner, WORDS });
await import('./film.js');

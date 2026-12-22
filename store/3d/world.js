// The 3D world of Vela's store pictures and video: a glossy sea, one little boat (the logo's sails), and the app's real
// screens standing in the water. The day goes by from the first picture (dawn) to the last (night). view() draws any
// moment: index.html?usd|lkr. Made by make.mjs. Serve the project on port 5510 first.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../raw/vendor/RoundedBoxGeometry.js';
const q = location.search, LKR = q.includes('lkr'), RAW = `../raw/${LKR ? 'lkr' : 'usd'}/`;
const C = (h) => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
await Promise.all(['800 40px Bric', '700 40px Fig', '600 40px Fig'].map((f) => document.fonts.load(f)));
export const STEP = 16; // the sets stand this far apart along the sea
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05; renderer.localClippingEnabled = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), world = new THREE.Group(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 400); scene.add(world);

/* ---- the time of day: top, middle, horizon, sea, light on things, where the sun is (x, height), night 0..1 ---- */
const DAY = [
  ['#a897ec', '#d3c5f6', '#fbe3e6', '#9a86de', '#fff4f2', [-0.3, 0.1], 0],
  ['#9aa6ee', '#c8cffa', '#f5e9f3', '#8792e0', '#ffffff', [0.28, 0.14], 0],
  ['#90aeee', '#c0d5fa', '#f1eff9', '#7c9ade', '#ffffff', [-0.28, 0.2], 0],
  ['#a99fea', '#d2caf6', '#faeaee', '#9385da', '#fffaf6', [0.28, 0.14], 0],
  ['#dd9cba', '#f1c3cd', '#fde8da', '#cf88ac', '#fff0e6', [-0.05, 0.08], 0],
  ['#5f43ad', '#9a72cb', '#efb9c6', '#5a3da6', '#ffe6e4', [-0.26, 0.04], 0.05],
  ['#33247a', '#5d44a8', '#b88bca', '#352580', '#eadfff', [0.3, -0.06], 0.4],
  ['#120c30', '#261a5a', '#54409a', '#1a1248', '#ddd6ff', [0.0, -0.2], 0.9]
].map(([a, b, c, d, e, s, n]) => ({ top: C(a), mid: C(b), low: C(c), sea: C(d), lit: C(e), sun: s, night: n }));
const U = { top: { value: C('#000') }, mid: { value: C('#000') }, low: { value: C('#000') }, sea: { value: C('#000') }, sun: { value: V(0, 0, -1) }, night: { value: 0 }, t: { value: 0 }, refl: { value: null }, res: { value: new THREE.Vector2() } };
const SKY = `uniform vec3 top,mid,low,sun;uniform float night,t;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.15,y));c=mix(c,top,smoothstep(.09,.29,y));
 float s=max(dot(d,sun),0.);c=mix(c,vec3(1.,.97,.95),(pow(s,30.)*.35+smoothstep(.9945,.9995,s)*.5)*(1.-night));
 vec2 g=vec2(atan(d.x,-d.z)*70.,d.y*70.),id=floor(g);float h=hash(id);vec2 o=fract(g)-.5-(vec2(hash(id+3.),hash(id+7.))-.5)*.6;
 c+=night*step(.93,h)*.6*smoothstep(.09*fract(h*57.)+.03,0.,length(o))*smoothstep(.02,.2,y)*(.6+.4*sin(t*2.+h*90.));return c;}`;
const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;${SKY}void main(){gl_FragColor=vec4(sky(normalize(d)),1.);\n#include <colorspace_fragment>\n}` }));
dome.renderOrder = -1; world.add(dome);

/* ---- the sea: the world is drawn upside down first, the waves bend that picture ---- */
const RT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
const sea = new THREE.Mesh(new THREE.PlaneGeometry(360, 200, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U,
  vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `varying vec3 w;uniform vec3 sea;uniform sampler2D refl;uniform vec2 res;${SKY}
vec2 slope(vec2 p){vec2 g=vec2(0.);float a=.05,f=.42;for(int i=0;i<4;i++){float k=float(i),an=k*2.1+.6;vec2 d=vec2(cos(an),sin(an));g+=d*a*cos(dot(p,d)*f+t*(1.1+k*.22)+k*1.7+.6*sin(p.x*.21+k));a*=.62;f*=1.7;}return g;}
void main(){vec3 v=w-cameraPosition;float dist=length(v);v/=dist;vec2 s=slope(w.xz)*exp(-dist*.018);vec3 n=normalize(vec3(-s.x,1.,-s.y));
 vec2 uv=gl_FragCoord.xy/res+vec2(-s.x*.16,-abs(s.y)*.30-s.y*.10)*clamp(9./dist,.05,1.);vec3 r=vec3(0.);float bl=.0011+.0022*clamp((.42-gl_FragCoord.y/res.y)*2.4,0.,1.);float q=0.;for(int i=-12;i<13;i++){float j=float(i),g=exp(-j*j*.016);r+=g*texture2D(refl,clamp(uv+vec2(sin(j*2.4)*bl*.8,j*bl),.002,.998)).rgb;q+=g;}r/=q;
 float f=.16+.84*pow(1.-max(dot(-v,n),0.),3.2);vec3 deep=mix(sea*.86,sea*1.1,smoothstep(-.12,.12,s.y+s.x*.5));
 vec3 c=mix(deep,r,clamp(f,0.,.94));vec3 h=normalize(sun*vec3(1.,1.,1.)-v);c+=(low*.9+.2)*pow(max(dot(n,h),0.),90.)*(1.-night)*.22;
 c=mix(c,low,smoothstep(22.,120.,dist)*.95);
 gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
scene.add(sea);

/* ---- light: a soft studio around everything ---- */
{ const s = new THREE.Scene(), box = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: 1, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y;gl_FragColor=vec4(mix(vec3(.30,.16,.62),vec3(.78,.80,1.),smoothstep(-.4,.7,y)),1.);}' })));
  box('#fff', 9, -6, 7, 5, 5, 3); box('#ffd9e6', 5, 8, 3, 4, 2, 7); box('#cfd8ff', 5, -9, 1, 1, 2, 8); box('#fff', 3, 0, 9, -4, 9, 2);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(s, 0.02).texture; }
const key = new THREE.DirectionalLight('#fff', 2.1), hemi = new THREE.HemisphereLight('#fff', '#cbb8ff', 0.8);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 14; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; Object.assign(key.shadow.camera, { left: -8, right: 8, top: 9, bottom: -4, near: 1, far: 40 });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
world.add(key, key.target, hemi);

/* ---- materials and small helpers ---- */
const gloss = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.4, sheenRoughness: 0.5, sheenColor: C('#ffffff'), side: 2, ...o });
const gold = new THREE.MeshPhysicalMaterial({ color: '#ffdf9c', metalness: 0.3, roughness: 0.36, emissive: '#e0a040', emissiveIntensity: 0.26, clearcoat: 0.3 });
const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; if (p) o.position.set(...p); return o; };
const group = (...a) => { const g = new THREE.Group(); a.forEach((x) => g.add(x)); return g; };
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
const rr = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0).lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2).lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI).lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
const flat = (w, h, r) => { const g = new THREE.ShapeGeometry(rr(w, h, r), 24), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };
const jobs = [];
const photo = (n) => { const t = new THREE.TextureLoader().load(RAW + n + '.png', () => {}); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; jobs.push(new Promise((r) => { const w = () => (t.image && t.image.complete ? r() : setTimeout(w, 30)); w(); })); return t; };

/* ---- the phone ---- */
const PW = 2.06, PH = 4.43;
const bodyG = new THREE.ExtrudeGeometry(rr(PW, PH, 0.3), { depth: 0.13, bevelThickness: 0.045, bevelSize: 0.045, bevelSegments: 8, curveSegments: 32 }).translate(0, 0, -0.065);
const frameM = new THREE.MeshPhysicalMaterial({ color: '#8d82b8', metalness: 0.9, roughness: 0.34, clearcoat: 0.5 });
const phone = (shot) => {
  const g = group(mesh(bodyG, frameM)), face = mesh(flat(PW + 0.02, PH + 0.02, 0.31), new THREE.MeshBasicMaterial({ color: '#07040f' }), [0, 0, 0.1125]);
  const scr = new THREE.Mesh(flat(PW - 0.1, PH - 0.1, 0.255), new THREE.MeshBasicMaterial({ map: photo(shot), toneMapped: false })); scr.position.z = 0.115;
  const glass = new THREE.Mesh(flat(PW + 0.02, PH + 0.02, 0.31), new THREE.MeshPhysicalMaterial({ color: '#000', roughness: 0.06, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.35 })); glass.position.z = 0.119;
  g.add(face, scr, glass); [[PH * 0.24, 0.34], [PH * 0.12, 0.6]].forEach(([y, h]) => g.add(mesh(new RoundedBoxGeometry(0.05, h, 0.07, 4, 0.02), frameM, [PW / 2 + 0.05, y, 0])));
  g.screen = scr.material; return g;
};

/* ---- the boat: the two sails of the logo on a small hull ---- */
// edge(v) gives the left and right end of the cloth at height v; it swells in the wind and is thicker in the middle
const sail = (edge, m, bulge) => { const n = 40, pos = [], idx = []; [1, -1].forEach((side) => { const o = pos.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n, [x0, y0, x1, y1] = edge(v), e = Math.sqrt(Math.sqrt(Math.max(0, 16 * u * (1 - u) * v * (1 - v)))); pos.push(mix(x0, x1, u), mix(y0, y1, u), bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.05)) + side * (0.008 + 0.014 * e)); if (i < n && j < n) { const q = o + j * (n + 1) + i, w = q + n + 1; side > 0 ? idx.push(q, q + 1, w, w, q + 1, w + 1) : idx.push(q, w, q + 1, w, w + 1, q + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return mesh(g, m); };
const boat = () => {
  const k = 0.235, X = (x) => (x - 9.5) * k, Y = (y) => (20 - y) * k;
  const q = (v, p0, p1, p2) => (1 - v) ** 2 * p0 + 2 * v * (1 - v) * p1 + v * v * p2;
  const red = sail((v) => [X(10.4), mix(Y(18.6), Y(4.6), v), X(q(1 - v, 10.45, 17, 19)), Y(q(1 - v, 4.6, 10.5, 16))], gloss('#e8486f'), 0.46);
  const lil = sail((v) => [mix(X(4), X(8.55), v), mix(Y(17), Y(6), v), X(8.6), mix(Y(18), Y(6), v)], gloss('#cdbcf5'), 0.3);
  const mast = mesh(new THREE.CapsuleGeometry(0.036, 3.7, 8, 16), gloss('#ffffff'), [0, 1.85, 0.05]);
  const hg = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), p = hg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 2.1 + Math.max(0, x) * (1 + y) * 0.35, y * 0.46 + x * x * 0.2, z * 0.5 * (1 - 0.35 * x * x)); }
  hg.computeVertexNormals(); const hull = mesh(hg, gloss('#ffffff'), [0.2, 0.18, 0]);
  const deck = mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), gloss('#e9e0fb')), d = deck.geometry.attributes.position; for (let i = 0; i < d.count; i++) { const x = d.getX(i); d.setXYZ(i, (x * 2.1 + Math.max(0, x) * 0.35) * 0.97, x * x * 0.2 - 0.05, d.getZ(i) * 0.48 * (1 - 0.35 * x * x)); } deck.geometry.computeVertexNormals(); deck.position.set(0.2, 0.18, 0);
  return group(red, lil, mast, hull, deck);
};

/* ---- coins, icon tiles, cards ---- */
const coinG = new THREE.LatheGeometry([[0, -0.05], [0.84, -0.05], [0.87, -0.072], [0.96, -0.075], [0.99, -0.05], [1, 0], [0.99, 0.05], [0.96, 0.075], [0.87, 0.072], [0.84, 0.05], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 72).rotateX(Math.PI / 2);
const coin = (sym, m = gold, ink = '#94703c') => { const t = canvasTex(256, 256, (c) => { c.fillStyle = ink; c.font = `800 ${sym.length > 1 ? 130 : 180}px Bric`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sym, 128, 138); });
  const f = (z, r) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshPhysicalMaterial({ map: t, transparent: true, metalness: 0.3, roughness: 0.4 })); o.position.z = z; o.rotation.y = r; return o; };
  return group(mesh(coinG, m), f(0.054, 0), f(-0.054, Math.PI)); };
const CUR = LKR ? 'Rs' : '$';
const I = { cart: '<path d="M3 4h2l2.4 11h10L20 7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="16" cy="19" r="1.4"/>', car: '<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M6.5 16v2M17.5 16v2"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', food: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-2.5 2-2.5 6-2.5 9H17zM17 12v9"/>', bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>', home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', wifi: '<path d="M4 10c5-4.5 11-4.5 16 0M7 13.5c3-2.7 7-2.7 10 0M12 17.5h.01"/>', msg: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>', check: '<path d="M5 12.5l4.500 4.500L19 7.500"/>' };
const iconTex = (n, col = '#fff', w = 1.9) => { const t = new THREE.Texture(), i = new Image(); jobs.push(new Promise((r) => { i.onload = () => { t.image = i; t.needsUpdate = true; r(); }; })); i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
const softBox = (w, h, r, d, bev = 0.05) => new THREE.ExtrudeGeometry(rr(w - bev * 2, h - bev * 2, r), { depth: d - bev * 2, bevelThickness: bev, bevelSize: bev, bevelSegments: 10, curveSegments: 32 }).translate(0, 0, -d / 2 + bev);
const tileG = softBox(1, 1, 0.27, 0.2, 0.07);
const tile = (n, col) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: iconTex(n, col, 1.7), transparent: true, toneMapped: false })); f.position.z = 0.104; return group(mesh(tileG, gloss('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.16 })), f); };
const card = (w, h, draw) => { const t = canvasTex(w * 300, h * 300, (c, a, b) => { c.scale(3, 3); draw(c, a / 3, b / 3); }), f = new THREE.Mesh(flat(w - 0.02, h - 0.02, 0.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); f.position.z = 0.091; f.position.z = 0.074; return group(mesh(softBox(w, h, 0.2, 0.14), gloss('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.16 })), f); };

/* ---- the eight sets. Each one: things standing at x = n * STEP. pose(o, seconds) moves them; k is how far it has come in (0..1) ---- */
const sets = [];
const back = (k) => { const c = 1.6; k = clamp(k); return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
const ease = (k) => { k = clamp(k); return 1 - (1 - k) ** 3; };
const bob = (t, i) => Math.sin(t * 1.5 + i * 1.9) * 0.05;
const set = (fn) => { const g = new THREE.Group(), n = sets.length; g.position.x = n * STEP; world.add(g); const add = (o, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { o.position.set(...p); o.rotation.set(...r); o.scale.setScalar(s); o.home = { p: V(...p), r: V(...r), s }; o.order = g.children.length; g.add(o); return o; }; const extra = fn(add, g) || (() => {}); sets.push({ g, extra }); };
const TAU = Math.PI * 2;
// 1 Home: the boat beside the phone
set((add) => { add(phone('home-light'), [0.42, 2.1, -0.2], [-0.03, -0.3, 0.03]); const b = add(boat(), [-0.92, 0.02, 1.3], [0, 0.36, 0.03], 0.46); b.sway = 1; add(coin(CUR), [1.35, 0.5, 1.5], [0.2, -0.5, 0.2], 0.34); add(coin(CUR), [-1.3, 3.5, 0.4], [0.2, 0.6, -0.1], 0.36); });
// 2 Activity: what the money went on, around the phone
set((add) => { add(phone('activity-light'), [0, 2.1, -0.1], [-0.03, 0.26, -0.03]); [['cart', '#3fa58a', -1.6, 3.35, 0.5, 0.86], ['car', '#5b7fe0', 1.6, 3.0, 0.4, 0.74], ['food', '#d9839b', 1.5, 1.35, 1.0, 0.92], ['bolt', '#c9a052', -1.6, 1.75, 1.0, 0.7], ['bag', '#c9609a', -1.3, 0.42, 1.8, 0.8]].forEach(([n, c, x, y, z, s], i) => add(tile(n, c), [x, y, z], [0.12 - i * 0.05, x < 0 ? 0.45 : -0.45, x * 0.08], s)); });
// 3 A bank alert becomes an entry
const money = LKR ? 'Rs. 4,860' : '$48.60';
set((add) => { add(phone('activity-dark'), [0.1, 2.1, -0.3], [-0.03, -0.24, 0.02]);
  const text = (c, x, y, s, w, col, al = 'left') => { c.font = `${w} ${s}px Fig`; c.fillStyle = col; c.textAlign = al; c.fillText(...x, y); };
  add(card(3.1, 0.92, (c, w) => { c.font = '600 16px Fig'; c.fillStyle = '#7a7392'; c.fillText('Your bank app', 92, 39); c.font = '700 17.5px Fig'; c.fillStyle = '#241a4a'; c.fillText(`${money} at Fresh Market`, 92, 63); }), [-0.12, 2.75, 1.0], [0, 0.2, 0.04], 0.9);
  add(tile('msg', '#5b7fe0'), [-1.2, 2.7, 1.44], [0, 0.2, 0.04], 0.55);
  add(card(2.9, 0.92, (c, w) => { c.font = '700 18px Fig'; c.fillStyle = '#241a4a'; c.fillText('Fresh Market', 84, 42); c.font = '600 16px Fig'; c.fillStyle = '#7a7392'; c.fillText('Food', 84, 65); c.textAlign = 'right'; c.font = '700 18px Fig'; c.fillStyle = '#241a4a'; c.fillText('−' + money.replace('Rs. ', ''), w - 20, 54); }), [0.12, 1.45, 1.3], [0, -0.12, -0.03], 0.9);
  add(tile('cart', '#3fa58a'), [-0.98, 1.5, 1.42], [0, -0.12, -0.03], 0.55); add(tile('check', '#6d28d9'), [1.15, 0.7, 1.7], [0.1, -0.4, 0.1], 0.6); });
// 4 The month as columns rising from the sea
set((add) => { add(phone('chart-light'), [0, 2.0, -0.9], [-0.03, 0, 0]); const ds = [[-1.32, 1.2, '#e3a0b8', 'home'], [-0.66, 0.66, '#d3b6e6', 'cart'], [0.0, 0.42, '#c3b4f0', 'food'], [0.66, 0.88, '#a994ea', 'bag'], [1.32, 1.6, '#8a6fe0', 'bolt']];
  const inks = ['#c9607f', '#a56cc0', '#7f69c9', '#7257cf', '#5b3dc0']; const cols = ds.map(([x, h, c, n], q) => { const b = add(mesh(new RoundedBoxGeometry(0.5, 1, 0.5, 10, 0.12), gloss(c)), [x, 0, 1.15]); b.still = 1; const i = add(tile(n, inks[q]), [x, h, 1.15], [0, 0, 0], 0.44); return [b, h, i]; });
  return (t, k) => cols.forEach(([b, h, i], n) => { const e = Math.max(0.05, back((k - n * 0.08) / 0.6)) * h; b.scale.set(1, e + 0.6, 1); b.position.y = (e - 0.6) / 2; i.position.y = e + 0.34 + bob(t, n) * 0.6; i.rotation.y = Math.sin(t * 0.9 + n) * 0.3; }); });
// 5 Goals: the laptop, the trip and a growing pile of coins
set((add) => { add(phone('goals-light'), [0.1, 2.1, -0.2], [-0.03, -0.2, 0.02]);
  const lap = group(mesh(new RoundedBoxGeometry(1.7, 0.09, 1.1, 6, 0.04), gloss('#e9e4ff', { metalness: 0.5 })), (() => { const l = group(mesh(new RoundedBoxGeometry(1.7, 1.12, 0.07, 6, 0.03), gloss('#e9e4ff', { metalness: 0.5 })), new THREE.Mesh(flat(1.58, 1.0, 0.05), new THREE.MeshBasicMaterial({ map: canvasTex(400, 256, (c) => { const g = c.createLinearGradient(0, 0, 400, 256); g.addColorStop(0, '#8a6fe0'); g.addColorStop(1, '#f0a9bb'); c.fillStyle = g; c.fillRect(0, 0, 400, 256); }) }))); l.children[1].position.z = 0.04; l.position.set(0, 0.56, -0.6); l.rotation.x = -0.22; return l; })());
  add(lap, [-1.12, 0.3, 1.5], [0.03, 0.45, 0], 0.66);
  add(tile('home', '#7a58d6'), [1.35, 3.0, 0.9], [0.1, -0.45, 0.06], 0.62);
  for (let i = 0; i < 5; i++) add(coin(CUR), [0.85 + (i % 2) * 0.03, 0.12 + i * 0.075, 1.8], [-Math.PI / 2 + 0.06, 0, i], 0.46).still = 0; add(coin(CUR), [0.85, 0.95, 1.8], [0.1, 0.5, 0.1], 0.42); });
// 6 Budgets: three rings behind the phone, like a sun coming up
set((add) => { add(phone('budgets-dark'), [0, 2.1, 0], [-0.03, 0.22, -0.02]); const rings = [[2.02, '#e58aa6', 0.82], [1.72, '#b9a0f0', 0.6], [1.42, '#f0cfc0', 0.4]].map(([r, c, v]) => { add(mesh(new THREE.TorusGeometry(r, 0.075, 20, 160), gloss('#ffffff', { transparent: true, opacity: 0.22 })), [0, 2.2, -1.3]).still = 1; const m = add(mesh(new THREE.BufferGeometry(), gloss(c, { emissive: c, emissiveIntensity: 0.12 })), [0, 2.2, -1.3]); m.still = 1; return [m, r, v]; });
  add(tile('food', '#cf5f80'), [-1.5, 0.7, 1.5], [0.1, 0.4, -0.05], 0.72); add(tile('car', '#c9a052'), [1.55, 1.15, 1.3], [0.1, -0.45, 0.06], 0.66);
  return (t, k) => rings.forEach(([m, r, v], i) => { const a = Math.max(0.01, ease((k - i * 0.1) / 0.8) * v * TAU), key = a.toFixed(3); if (m.key === key) return; m.key = key; m.geometry.dispose(); class Arc extends THREE.Curve { getPoint(u, o = V(0, 0, 0)) { const x = Math.PI / 2 - u * a; return o.set(Math.cos(x) * r, Math.sin(x) * r, 0); } } m.geometry = new THREE.TubeGeometry(new Arc(), 200, 0.095, 24); m.children.length || [0, 1].forEach(() => m.add(mesh(new THREE.SphereGeometry(0.095, 24, 16), m.material))); [0, a].forEach((x, j) => m.children[j].position.set(Math.cos(Math.PI / 2 - x) * r, Math.sin(Math.PI / 2 - x) * r, 0)); }); });
// 7 Bills: the bell rings before the day comes
set((add) => { add(phone('bills-dark'), [0.15, 2.1, -0.1], [-0.03, -0.25, 0.02]);
  const prof = [[0, 1.02], [0.16, 1.0], [0.34, 0.9], [0.45, 0.66], [0.5, 0.3], [0.6, 0.02], [0.8, -0.16], [0.82, -0.26], [0.74, -0.3], [0.5, -0.26], [0, -0.26]].map(([x, y]) => new THREE.Vector2(x, y)); const bell = group(mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(80), 64), gold), mesh(new THREE.SphereGeometry(0.15, 32, 24), gold, [0, -0.36, 0]), mesh(new THREE.TorusGeometry(0.13, 0.05, 12, 32), gold, [0, 1.12, 0])); const b = add(bell, [-1.32, 3.1, 0.9], [0.1, 0, 0.2], 0.66);
  const cal = group(mesh(softBox(1.3, 1.3, 0.24, 0.18, 0.06), gloss('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.16 })), mesh(softBox(0.8, 0.09, 0.02, 0.04, 0.018), gloss('#e58aa6'), [0, 0.42, 0.09]), new THREE.Mesh(new THREE.PlaneGeometry(1, 0.8), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(300, 240, (c) => { c.font = '800 210px Bric'; c.fillStyle = '#3b2a78'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('27', 150, 130); }) }))); cal.children[2].position.set(0, -0.12, 0.093); add(cal, [-1.15, 0.7, 1.5], [0.02, 0.4, -0.04], 0.72);
  add(tile('wifi', '#5b7fe0'), [1.62, 2.9, 0.9], [0.1, -0.45, 0.08], 0.68); add(tile('home', '#7a58d6'), [1.6, 0.75, 1.4], [0.1, -0.45, -0.05], 0.76);
  return (t) => { b.rotation.z = 0.12 + Math.sin(t * 7) * 0.13 * (0.55 + 0.45 * Math.sin(t * 1.1)); }; });
// 8 Currencies: a coin for a moon, the boat below
const silver = new THREE.MeshPhysicalMaterial({ color: '#dcdaf2', metalness: 0.5, roughness: 0.36, clearcoat: 0.6 }), rose = new THREE.MeshPhysicalMaterial({ color: '#ecbfbd', metalness: 0.5, roughness: 0.36, clearcoat: 0.6 });
set((add) => { add(phone('home-dark'), [0.3, 2.1, -0.1], [-0.03, -0.26, 0.03]); add(coin('$', gold), [-1.5, 3.15, 0.5], [0.1, 0.45, -0.1], 0.56); add(coin('€', silver, '#6f67a8'), [1.72, 2.95, 0.6], [0.1, -0.5, 0.1], 0.46); add(coin('£', rose, '#9a5a62'), [1.6, 0.72, 1.5], [0.1, -0.4, -0.1], 0.5); add(coin('¥', silver, '#6f67a8'), [-1.72, 1.95, 0.9], [0, 0.6, 0.1], 0.38); if (LKR) add(coin('Rs', gold), [1.75, 1.85, 1.0], [0, -0.5, 0], 0.36); const b = add(boat(), [-0.95, 0.02, 1.5], [0, 0.36, 0], 0.4); b.sway = 1; });
// The big coin that is the moon
const moon = coin(CUR, new THREE.MeshStandardMaterial({ color: '#efe6f8', emissive: '#d9c9ee', emissiveIntensity: 0.4, roughness: 0.6 }), '#bfb0dc'); world.add(moon);

/* ---- draw one moment ---- */
let W = 0, H = 0;
const size = (w, h, dpr = 2) => { if (w === W && h === H) return; W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h); RT.setSize(w * dpr, h * dpr); U.res.value.set(w * dpr, h * dpr); document.body.style.cssText = `width:${w}px;height:${h}px`; };
const a = new THREE.Color();
// o: { t seconds, u time of day 0..7, pos, look, fov, roll, on: { set number: how far in 0..1 }, only(set, fn) }
const view = (o) => {
  const u = clamp(o.u, 0, 7), i = Math.min(6, Math.floor(u)), k = u - i, A = DAY[i], B = DAY[i + 1];
  ['top', 'mid', 'low', 'sea'].forEach((n) => U[n].value.copy(A[n]).lerp(B[n], k)); U.night.value = mix(A.night, B.night, k); U.t.value = o.t;
  U.sun.value.set(mix(A.sun[0], B.sun[0], k), mix(A.sun[1], B.sun[1], k), -1).normalize();
  key.color.copy(A.lit).lerp(B.lit, k); key.intensity = mix(1.35, 1.0, U.night.value); hemi.color.copy(U.mid.value).lerp(a.set('#fff'), 0.5); hemi.groundColor.copy(U.sea.value); scene.environmentIntensity = mix(0.82, 0.6, U.night.value);
  cam.fov = o.fov; cam.aspect = W / H; cam.position.set(...o.pos); cam.up.set(Math.sin(o.roll || 0), Math.cos(o.roll || 0), 0); cam.lookAt(...o.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  key.target.position.set(o.look[0], 1.5, 0); key.position.set(o.look[0] - 5, 9, 9); dome.position.set(cam.position.x, 0, 0); sea.position.set(cam.position.x, 0, -70);
  sets.forEach((s, n) => { const e = o.on[n]; s.g.visible = e !== undefined; if (e === undefined) return;
    s.g.children.forEach((c, j) => { const h = c.home, r = c.still ? 1 : back((e - j * 0.05) / 0.6), b = bob(o.t, j + n);
      if (c.still) return; c.position.set(h.p.x * (j ? o.squeeze || 1 : 1), h.p.y - (1 - r) * (j ? 3.2 : 5.2) + (c.sway ? b * 0.6 : b), h.p.z); c.rotation.set(h.r.x, h.r.y + Math.sin(o.t * 0.8 + j * 1.3) * 0.05 + (1 - r) * 1.6, h.r.z + (c.sway ? Math.sin(o.t * 1.3) * 0.06 : Math.sin(o.t * 1.1 + j) * 0.02)); });
    s.extra(o.t, e); });
  if (window.beforeView) window.beforeView(o.t);
  if (o.after) o.after(sets);
  if (o.sun !== undefined) U.sun.value.set(o.sun, U.sun.value.y, -1).normalize(); moon.visible = u > 6.05 && o.moon !== 0; moon.position.set(o.look[0] + (o.moon ? o.moon[0] : 3.2), (o.moon ? o.moon[1] : 9.4) - (1 - ease((u - 6.05) / 0.9)) * 12, -30); moon.scale.setScalar(o.moon ? o.moon[2] : 2.9); moon.rotation.set(0, Math.sin(o.t * 0.7) * 0.35, 0);
  // the mirror picture for the sea
  sea.visible = false; world.scale.y = -1; world.updateMatrixWorld(true); renderer.clippingPlanes = [new THREE.Plane(V(0, -1, 0), 0.02)]; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(RT); renderer.render(scene, cam);
  renderer.setRenderTarget(null); renderer.clippingPlanes = []; U.refl.value = RT.texture; world.scale.y = 1; world.updateMatrixWorld(true); sea.visible = true; renderer.shadowMap.autoUpdate = true; renderer.render(scene, cam);
};
Object.assign(window, { THREE, view, size, sets, clamp, mix, ease, back, makeCoin: coin, STEP, LKR, CUR, V, phoneTex: photo, LOGO: '<svg viewBox="0 0 24 24"><path d="M8.5 6 L8.5 18 L4 17 Z" fill="rgba(181,123,255,.55)" stroke="#cdb0ff" stroke-width="1.5" stroke-linejoin="round"/><line x1="9.5" y1="4" x2="9.5" y2="20" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M10.5 5 Q17 11 19 16 L10.5 19 Z" fill="#ff2a5f" stroke="#ff2a5f" stroke-width="1.5" stroke-linejoin="round"/></svg>' });
await import('./shots.js'); await Promise.all(jobs); window.READY = 1;

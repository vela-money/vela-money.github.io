// Real screens of Vela with made-up money and made-up shops (no bank or brand logos), for the store pictures.
// Serve the app on port 5510, then: node store/shoot.mjs usd|lkr   -> store/raw/<currency>/*.png
import { launch, APP_READY } from '../tests/headless.mjs';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const CUR = process.argv[2] === 'lkr' ? 'LKR' : 'USD'; // dollars: every country; rupees: the Sri Lanka listing
const out = fileURLToPath(new URL(`./raw/${CUR.toLowerCase()}/`, import.meta.url)); mkdirSync(out, { recursive: true });
const p = await launch({ width: 400, height: 860 }), w = (m) => new Promise((r) => setTimeout(r, m));
await p.send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 3, mobile: true });
const U = 'http://localhost:5510/app/index.html?app=1';
await p.open(U); await p.evaluate(APP_READY);
await p.evaluate(`(() => {
  localStorage.clear(); localStorage.setItem('vela-snow','0'); localStorage.setItem('vela-privacy-consent','1'); localStorage.setItem('VELA_HIDE_TOUR','1');
  const st = createDefaultState(); applyRegionDefaults(st);
  const d = (n) => toISODate(addDays(new Date(), -n)); const today = new Date().getDate();
  Object.assign(st.config, { currency:'${CUR}', currencies:['${CUR}','${CUR === 'LKR' ? 'USD' : 'EUR'}'], budgetCurrency:'${CUR}', budget:120000, budgetOn:true, theme:'light', rates:{ LKR:333, EUR:0.86 }, categoryBudgets:{ Food:35000, Travel:12000, Shopping:20000, Utilities:18000 } });
  st.accounts = [{ id:'b', name:'Main account', kind:'bank', currency:'${CUR}', opening:98500, createdAt:0 }, { id:'c', name:'Cash', kind:'cash', currency:'${CUR}', opening:14000, createdAt:0 }];
  let i = 0; const t = (n, desc, amount, category, accountId='b', type='expense') => ({ id:'t'+(++i), type, desc, amount, currency:'${CUR}', category, date:d(n), time:String(8+i%11).padStart(2,'0')+':'+String(i*7%60).padStart(2,'0'), note:'', createdAt:Date.now()-n*864e5-i, accountId, recurringId:null, receipt:null, fixed:false, pending:false });
  const m = (n) => Math.min(n, Math.max(0, today-1));
  st.transactions = [ t(0,'Fresh Market',4860,'Food'), t(0,'City Taxi',640,'Travel','c'), t(1,'${CUR === 'LKR' ? 'Lunch with Nimal' : 'Lunch with Sam'}',1850,'Food','c'), t(1,'Phone bill',1598,'Utilities'), t(2,'Corner Bakery',920,'Food','c'), t(3,'Logo design',18000,'Freelance','b','income'), t(4,'Electricity bill',6420,'Utilities'), t(5,'Shoes',7900,'Shopping'), t(6,'Pharmacy',1850,'Health'), t(8,'Cinema',2400,'Entertainment'), t(9,'Weekly groceries',8350,'Food'), t(11,'Fuel',5000,'Travel'), t(m(18),'Salary',165000,'Salary','b','income'),
    t(32,'Salary',165000,'Salary','b','income'), t(35,'Rent',45000,'Rent'), t(38,'Groceries',12400,'Food'), t(42,'Fuel',9000,'Travel'), t(47,'Birthday gift',6500,'Shopping'), t(62,'Salary',158000,'Salary','b','income'), t(66,'Rent',45000,'Rent'), t(70,'Groceries',14100,'Food') ];
  const r = (id,name,amount,category,n) => ({ id, type:'expense', name, amount, currency:'${CUR}', category, frequency:'monthly', nextDate:d(-n), anchorDay:new Date(d(-n)).getDate(), autoLog:false, accountId:'b', createdAt:Date.now()-80*864e5 });
  st.recurring = [ r('r1','Internet',4990,'Utilities',1), r('r2','Rent',45000,'Rent',5), r('r3','Gym',3500,'Health',8), r('r4','Water bill',1380,'Utilities',11) ];
  st.savings = [{ id:'g1', name:'New laptop', target:350000, currency:'${CUR}', saved:236000, deadline:d(-120), createdAt:Date.now()-60*864e5 }, { id:'g2', name:'${CUR === 'LKR' ? 'Trip to Ella' : 'Trip to Japan'}', target:80000, currency:'${CUR}', saved:52000, deadline:d(-45), createdAt:Date.now()-30*864e5 }, { id:'g3', name:'Emergency money', target:200000, currency:'${CUR}', saved:64000, deadline:d(-300), createdAt:Date.now()-30*864e5 }];
  st.config.sections = [['Bills','percent',40,'violet','i-zap'],['Food','percent',25,'pink','i-utensils'],['Transport','percent',10,'cyan','i-car'],['Savings','rest',0,'green','i-trending']].map(([n,mo,v,c,ic])=>({ id:'q'+n, name:n, mode:mo, value:v, currency:'${CUR}', color:c, icon:ic }));
  st.config.sectionMoves = [['qBills',52000],['qFood',31000],['qTransport',12000],['qSavings',28000]].map(([to,amount],k)=>({ id:'m'+k, kind:'add', to, from:null, amount, currency:'${CUR}', date:d(2), accountId:'b' }));
  st.auth = { user:{ id:'guest-local' }, isMock:true, completedOnboarding:true };
  st.config.sectionSkipped = st.transactions.filter((x) => x.type === 'income').map((x) => x.id);
  if ('${CUR}' === 'USD') { // the same month, a hundredth of the rupees
    const k = (o, ...f) => f.forEach((x) => { if (typeof o[x] === 'number') o[x] = Math.round(o[x]) / 100; });
    st.accounts.forEach((a) => k(a, 'opening')); st.transactions.forEach((t) => k(t, 'amount')); st.recurring.forEach((t) => k(t, 'amount')); st.savings.forEach((g) => k(g, 'target', 'saved')); st.config.sectionMoves.forEach((m) => k(m, 'amount')); k(st.config, 'budget'); Object.keys(st.config.categoryBudgets).forEach((c) => { st.config.categoryBudgets[c] /= 100; });
  }
  state = st; saveState(); return 1; })()`);
const load = async () => { await p.open(U); await p.evaluate(APP_READY); await w(2600); await p.evaluate(`document.documentElement.classList.remove('is-december');document.documentElement.classList.add('no-snow');document.querySelectorAll('canvas.snow,.snow').forEach(n=>n.remove());setDisplayCurrency('${CUR}');[...openSheets].forEach((x)=>closeSheet(x));document.querySelectorAll('.toast').forEach(n=>n.remove());1`); await w(500); };
const snap = async (name, js, y = 0) => { await p.evaluate(`[...openSheets].forEach((x)=>closeSheet(x));${js};1`); await w(1300); await p.evaluate(`document.querySelectorAll('#tab-dashboard *').forEach((n) => { if (!n.children.length && /^(Up late\\?|Good (morning|afternoon|evening|night)!?)$/.test(n.textContent.trim())) n.textContent = 'Good morning!'; });document.querySelectorAll('.toast').forEach(n=>n.remove());scrollTo({top:${y === 'chart' ? "(() => { const e = [...document.querySelectorAll('#tab-analytics *')].find((n) => !n.children.length && n.textContent.trim() === 'Expenses' && n.getClientRects().length); return e ? e.getBoundingClientRect().top + scrollY - 375 : 700; })()" : y},behavior:'instant'});1`); await w(500); await p.screenshot(out + name + '.png'); };
for (const theme of ['light', 'dark']) {
  await p.evaluate(`state.config.theme='${theme}';saveState();1`); await load();
  await snap(`home-${theme}`, `switchTab('dashboard')`);
  await snap(`activity-${theme}`, `switchTab('activity')`);
  await snap(`budgets-${theme}`, `goToPlan('budgets')`);
  await snap(`bills-${theme}`, `goToPlan('bills')`);
  await snap(`goals-${theme}`, `goToPlan('goals')`);
  await snap(`funds-${theme}`, `goToPlan('sections')`);
  await snap(`insights-${theme}`, `switchTab('analytics')`);
  await snap(`chart-${theme}`, `switchTab('analytics')`, 'chart');
}
console.log(p.pageErrors.slice(0, 3)); await p.close(); process.exit(0);

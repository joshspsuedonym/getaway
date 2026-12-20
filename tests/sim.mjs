// Plays hundreds of whole games with a simple bot and checks that the numbers stay sane.
// Run: node tests/sim.mjs [games]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = { console, Math, JSON }; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['data', 'city', 'sim']) vm.runInContext(fs.readFileSync(path.join(root, `js/${f}.js`), 'utf8'), ctx);
const GA = ctx.GA;
let fails = 0;
const fail = m => { fails++; if (fails < 20) console.log('FAIL', m); };

function bot(s, R, style) {
  // Spend: fronts first, then gear, then a lawyer.
  const front = GA.FRONTS.slice().reverse().find(f => s.clean + s.dirty * 0.6 > f.cost * 1.3);
  const owned = s.districts.filter(d => d.front).length;
  if (front && owned < 5) { const d = s.districts.find(x => !x.front && !x.station); if (d) GA.actBuyFront(s, d.id, front.id); }
  for (const g of GA.GEAR) if (!s.gear[g.id] && s.dirty > g.cost * 3) GA.actGear(s, g.id);
  if (!s.lawyer && s.clean > 60000) GA.actLawyer(s, true);
  if (GA.active(s).length < 6 && s.recruits.length && s.dirty + s.clean > 60000) { const r = s.recruits.find(x => !x.informant || R() < 0.5); if (r) GA.actRecruit(s, r.id); }
  for (const c of s.crew) if (c.status === 'custody' && c.boss && c.evidence < 140) GA.actBail(s, c.id);
  // Protect people with a lot of evidence.
  for (const c of s.crew) {
    if (c.status === 'hiding' && c.evidence < 50) GA.actTask(s, c.id, 'return');
    if (!GA.free(c)) continue;
    if (c.evidence >= 88) GA.actTask(s, c.id, 'hide');
    else if (c.evidence >= 55) GA.actTask(s, c.id, 'cover');
    else if (c.stress >= 75) GA.actTask(s, c.id, 'lay');
  }
  if (s.alert > 70 && style === 'careful') return;
  // Plan the best job the free crew can do.
  const avail = () => s.crew.filter(c => GA.free(c) && !GA.busy(s, c));
  const jobs = s.jobs.filter(j => !j.locked);
  const opts = [];
  for (const j of jobs) {
    const t = GA.JOB[j.tpl], free = avail();
    if (free.length < t.size[0]) continue;
    for (const a of GA.APPROACHES) {
      const team = free.slice().sort((x, y) => Object.keys(t.w).reduce((tot, k) => tot + GA.skillOf(s, y, k) - GA.skillOf(s, x, k), 0)).slice(0, t.size[1]);
      const p = GA.chance(s, j, team, a.id);
      opts.push({ j, a, team, p, ev: p * j.pay - (1 - p) * t.heat * 1500 });
    }
  }
  opts.sort((x, y) => y.ev - x.ev);
  if (opts.length && opts[0].p > (style === 'reckless' ? 0.2 : 0.45)) GA.actPlan(s, opts[0].j.id, opts[0].team.map(c => c.id), opts[0].a.id);
  // A spare member cases the next big job.
  const spare = avail()[0];
  const target = jobs.filter(j => j.intel < 2 && !s.plans.some(p => p.job === j.id)).sort((a, b) => b.pay - a.pay)[0];
  if (spare && target) GA.actTask(s, spare.id, 'recon', target.id);
}

const N = +process.argv[2] || 240;
const out = { retired: 0, survived: 0, convicted: 0, nocrew: 0 };
let cleanSum = 0, weekSum = 0;
const stats = [];
const styles = ['careful', 'normal', 'reckless'];
const byStyle = {};
for (let g = 0; g < N; g++) {
  const style = styles[g % 3];
  const s = GA.newGame(1000 + g, process.env.LEVEL || 'normal');
  const R = GA.rng(77 + g);
  if (s.districts.length !== 20) fail('district count');
  for (const d of s.districts) if (d.poly.length < 3) fail('bad polygon');
  while (!s.over) {
    bot(s, R, style);
    GA.endWeek(s);
    while (s.events.length) {
      const e = GA.EVT[s.events[0].id];
      const i = e.opts.findIndex(o => !o.cost || o.cost < s.dirty + s.clean - 50000);
      GA.resolveEvent(s, 0, i < 0 ? e.opts.length - 1 : i);
      if (s.events.length && s.events[0].id === e.id) s.events.shift();
    }
    if (GA.canRetire(s) && style !== 'reckless') GA.actRetire(s);
    for (const k of ['dirty', 'clean', 'alert', 'rep']) if (!Number.isFinite(s[k])) fail(`${k} not finite in game ${g}`);
    if (s.dirty < -1 || s.clean < -1) fail(`negative money in game ${g}: ${s.dirty} ${s.clean}`);
    if (s.alert < 0 || s.alert > 100) fail('alert out of range');
    for (const c of s.crew) {
      if (!Number.isFinite(c.evidence) || c.evidence < 0) fail('bad evidence');
      if (c.loyalty < 0 || c.loyalty > 100 || c.stress < 0 || c.stress > 100) fail('crew stat out of range');
    }
    for (const d of s.districts) if (d.heat < 0 || d.heat > 100 || d.patrol < 0 || d.patrol > 100) fail('district stat out of range');
    if (s.jobs.length < 4) fail(`only ${s.jobs.length} jobs in week ${s.week}`);
    if (s.week > 60) { fail('game did not end'); break; }
  }
  JSON.parse(JSON.stringify(s)); // must survive a save
  out[s.over.reason]++;
  (byStyle[style] ||= { retired: 0, survived: 0, convicted: 0, nocrew: 0 })[s.over.reason]++;
  cleanSum += s.clean; weekSum += s.over.week; stats.push([s.rep, s.laundered, s.stats.jobs, s.stats.ok, s.districts.filter(d => d.front).length, s.dirty]);
}
const avg = i => Math.round(stats.reduce((t, x) => t + x[i], 0) / stats.length);
console.log('average taken', avg(0), ' laundered', avg(1), ' jobs', avg(2), ' successes', avg(3), ' fronts', avg(4), ' dirty left', avg(5));
console.log('endings', JSON.stringify(out));
console.log('by style', JSON.stringify(byStyle));
console.log('average clean money', Math.round(cleanSum / N), ' average last week', (weekSum / N).toFixed(1));
const pct = k => out[k] / N;
if (process.env.LEVEL && process.env.LEVEL !== 'normal') { console.log(fails ? `${fails} failures` : 'all checks passed'); process.exit(fails ? 1 : 0); }
if (pct('retired') < 0.05) fail('almost nobody wins: too hard');
if (pct('retired') > 0.8) fail('almost everybody wins: too easy');
if (pct('convicted') + pct('nocrew') < 0.08) fail('almost nobody loses: too easy');
console.log(fails ? `${fails} failures` : 'all checks passed');
process.exit(fails ? 1 : 0);

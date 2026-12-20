// Getaway: the rules. GA.newGame makes a state; the player changes it with the GA.act* functions;
// GA.endWeek resolves the week (jobs, laundering, police, trials, events) and returns a report.
(function (G) {
  'use strict';
  const GA = G.GA;
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  GA.clamp = clamp;
  const byId = list => Object.fromEntries(list.map(x => [x.id, x]));
  GA.JOB = byId(GA.JOBS); GA.APP = byId(GA.APPROACHES); GA.FRONT = byId(GA.FRONTS); GA.GEARS = byId(GA.GEAR); GA.EVT = byId(GA.EVENTS);
  GA.money = v => (v < 0 ? '−$' : '$') + Math.round(Math.abs(v)).toLocaleString('en-US');

  let R = Math.random;
  GA.useRand = s => { const g = GA.rng(0); g.set(s.rs); R = () => { const v = g(); s.rs = g.get(); return v; }; return R; };
  const roll = (lo, hi) => lo + R() * (hi - lo);
  const rint = (lo, hi) => Math.floor(roll(lo, hi + 1));

  // ---------- Crew ----------
  function makeMember(s, opts = {}) {
    const sk = {};
    for (const k of GA.SKILLS) sk[k.k] = rint(1, 3);
    const best = GA.pick(R, GA.SKILLS).k, second = GA.pick(R, GA.SKILLS).k;
    sk[best] = Math.min(5, sk[best] + 2); sk[second] = Math.min(5, sk[second] + 1);
    if (opts.strong) for (const k in sk) sk[k] = Math.min(5, sk[k] + 1);
    const used = new Set(s.crew.map(c => c.nick));
    const nick = GA.shuffle(R, GA.NICKS).find(x => !used.has(x)) || 'Kid';
    return {
      id: s.nextId++, name: `${GA.pick(R, GA.FIRST)} ${GA.pick(R, GA.LAST)}`, nick, boss: false, skills: sk,
      loyalty: rint(50, 80), stress: rint(0, 20), evidence: 0, status: 'free', weeks: 0, task: null,
      informant: !!opts.informant, revealed: false, joined: s.week, cost: 0,
    };
  }
  GA.free = c => c.status === 'free';
  GA.active = s => s.crew.filter(c => c.status !== 'gone');
  GA.boss = s => s.crew.find(c => c.boss);
  GA.label = c => c.boss ? 'The boss' : `${c.name.split(' ')[0]} “${c.nick}”`;
  GA.skillOf = (s, c, k) => c.skills[k] + GA.GEAR.filter(g => s.gear[g.id] && g.bonus[k]).reduce((t, g) => t + g.bonus[k], 0) - (c.status === 'free' && c.hurt ? 1 : 0);

  function candidates(s) {
    const n = 3, out = [];
    for (let i = 0; i < n; i++) {
      const informant = R() < 0.08 + s.alert / 400 + (s.inspectors.some(x => x.trait === 'undercover') ? 0.12 : 0);
      const m = makeMember(s, { strong: R() < 0.25, informant });
      const total = Object.values(m.skills).reduce((a, b) => a + b, 0);
      m.cost = Math.round((total * 1500 + rint(0, 4000)) / 500) * 500;
      out.push(m);
    }
    return out;
  }

  // ---------- Jobs ----------
  GA.repTier = s => s.rep >= 450000 ? 5 : s.rep >= 180000 ? 4 : s.rep >= 55000 ? 3 : s.rep >= 9000 ? 2 : 1;
  GA.TIER_REP = [0, 0, 9000, 55000, 180000, 450000];
  function spawnJob(s, maxTier) {
    const count = id => s.jobs.filter(j => j.tpl === id).length;
    const tpls = GA.JOBS.filter(j => j.tier <= maxTier + 1);
    for (let tries = 0; tries < 30; tries++) {
      // Prefer kinds of job that are not on the board yet.
      const t = GA.pick(R, tpls.filter(x => count(x.id) < (tries < 15 ? 2 : 4)).concat(tries < 15 ? [] : tpls));
      if (!t) continue;
      const ds = s.districts.filter(d => t.types.includes(d.type) && !s.jobs.some(j => j.d === d.id && j.tpl === t.id));
      if (!ds.length) continue;
      const d = GA.pick(R, ds);
      const pay = Math.round(roll(t.pay[0], t.pay[1]) * (1.15 + d.wealth * 0.08) / 500) * 500;
      return { id: s.nextId++, tpl: t.id, d: d.id, pay, diff: clamp(t.diff + rint(-6, 6), 5, 97), intel: 0, until: s.week + rint(3, 6), locked: t.tier > maxTier };
    }
    return null;
  }
  function refillJobs(s) {
    const tier = GA.repTier(s);
    s.jobs = s.jobs.filter(j => j.until >= s.week && !j.done);
    s.jobs.forEach(j => { j.locked = GA.JOB[j.tpl].tier > tier; });
    while (s.jobs.length < 9) { const j = spawnJob(s, tier); if (!j) break; s.jobs.push(j); }
  }

  // Success chance for a team on a job with an approach. Returns 0–1.
  GA.chance = function (s, job, team, appId) {
    const t = GA.JOB[job.tpl], a = GA.APP[appId], d = s.districts[job.d];
    if (!team.length) return 0;
    let wsum = 0, score = 0;
    for (const k in t.w) {
      const m = (a.mult[k] || 1) * t.w[k];
      wsum += m;
      score += m * team.reduce((tot, c) => tot + GA.skillOf(s, c, k), 0);
    }
    const eff = score / wsum;
    const req = job.diff * 0.18;
    let x = eff - req + job.intel * 1.6 - d.patrol / 28 - s.alert / 45 - (s.taskForce > 0 ? 1 : 0) - (s.fenceChaos > 0 ? 0.6 : 0);
    if (team.length < t.size[0]) x -= 6;
    let p = 1 / (1 + Math.exp(-x / 1.7));
    if (a.needIntel && job.intel < 1) p *= 0.4;
    return clamp(p, 0.03, 0.95);
  };

  // ---------- New game ----------
  // Difficulty changes how much evidence a warrant needs, how often juries convict and the starting money.
  GA.LEVELS = {
    easy: { name: 'Easy', desc: 'More starting money. Evidence builds more slowly, crews often escape when a job goes wrong, and juries convict less often.', warrant: 120, conv: -0.12, cash: 1.5, ev: 0.75, escape: 0.5 },
    normal: { name: 'Normal', desc: 'The game as designed.', warrant: 100, conv: 0, cash: 1, ev: 1, escape: 0 },
    hard: { name: 'Hard', desc: 'Less money. Evidence builds faster and juries convict more often.', warrant: 90, conv: 0.08, cash: 0.7, ev: 1.15, escape: 0 },
  };
  GA.level = s => GA.LEVELS[s.level] || GA.LEVELS.normal;
  GA.newGame = function (seed, level) {
    seed = (seed >>> 0) || ((Math.random() * 1e9) >>> 0);
    const L = GA.LEVELS[level] || GA.LEVELS.normal;
    const s = { v: 1, seed, rs: seed, level: GA.LEVELS[level] ? level : 'normal', week: 1, dirty: Math.round(20000 * L.cash), clean: Math.round(10000 * L.cash), alert: 8, rep: 0, nextId: 1, fenceCut: 0, fenceChaos: 0, taskForce: 0, patrolCut: 0, mayor: null,
      gear: {}, lawyer: false, laundered: 0, crew: [], jobs: [], inspectors: [], plans: [], log: [], recruits: [], events: [], seen: {}, stats: { jobs: 0, ok: 0, arrests: 0, earned: 0 }, over: null };
    GA.useRand(s);
    const city = GA.makeCity(R);
    s.districts = city.districts; s.river = city.river;
    // Safehouse in a quiet district.
    const quiet = s.districts.filter(d => !d.station).sort((a, b) => a.base - b.base);
    s.safehouse = quiet[rint(0, 2)].id;
    const boss = makeMember(s, { strong: true });
    Object.assign(boss, { boss: true, name: 'You', nick: 'Boss', loyalty: 100 });
    s.crew.push(boss);
    for (let i = 0; i < 3; i++) s.crew.push(makeMember(s));
    addInspector(s);
    refillJobs(s);
    s.recruits = candidates(s);
    log(s, 'You have a crew of four, a safehouse in ' + s.districts[s.safehouse].name + ' and $20,000 of dirty money. Launder $1,000,000 and get out alive.');
    return s;
  };
  function addInspector(s) {
    const used = new Set(s.inspectors.map(i => i.name));
    const tpl = GA.shuffle(R, GA.INSPECTORS).find(i => !used.has(i.name));
    if (!tpl) return null;
    const ins = { id: s.nextId++, name: tpl.name, trait: tpl.trait, skill: rint(3, 5), target: null, bribed: 0 };
    s.inspectors.push(ins);
    return ins;
  }
  function log(s, text, kind = '') { s.log.unshift({ w: s.week, text, kind }); if (s.log.length > 200) s.log.length = 200; }
  GA.log = log;

  // ---------- Player actions (return an error string or '') ----------
  function spend(s, amount, preferClean) {
    if (s.dirty + s.clean < amount) return false;
    let a = amount;
    if (preferClean) { const c = Math.min(s.clean, a); s.clean -= c; a -= c; s.dirty -= a; return true; }
    const d = Math.min(s.dirty, a); s.dirty -= d; a -= d; s.clean -= a; return true;
  }
  GA.spend = spend;
  GA.busy = (s, c) => s.plans.some(p => p.team.includes(c.id)) || !!c.task;
  GA.actPlan = function (s, jobId, teamIds, appId) {
    const job = s.jobs.find(j => j.id === jobId);
    if (!job || job.locked) return 'That job is not available.';
    const t = GA.JOB[job.tpl];
    const team = teamIds.map(id => s.crew.find(c => c.id === id)).filter(Boolean);
    if (team.length < t.size[0] || team.length > t.size[1]) return `This job needs ${t.size[0]}–${t.size[1]} people.`;
    if (team.some(c => !GA.free(c))) return 'Someone on that team is not available.';
    GA.actCancel(s, jobId);
    team.forEach(c => { c.task = null; s.plans.forEach(p => { p.team = p.team.filter(id => id !== c.id); }); });
    s.plans = s.plans.filter(p => p.team.length);
    s.plans.push({ job: jobId, team: team.map(c => c.id), app: appId });
    return '';
  };
  GA.actCancel = (s, jobId) => { s.plans = s.plans.filter(p => p.job !== jobId); };
  GA.TASKS = {
    recon: { name: 'Case a job', desc: 'Watch a target for a week. Adds intel, which makes the job easier and makes the Con approach possible.' },
    lay: { name: 'Lie low', desc: 'Stay home. Lowers stress, slows investigations into this person and cools the safehouse district.' },
    cover: { name: 'Cover tracks', desc: 'Burn clothes, wipe phones and clean cars. Removes some evidence against this person.' },
    hide: { name: 'Go into hiding', desc: 'Leave the city for a while. Raids will probably miss them, but they cannot work, and hiding costs $2,000 a week.' },
  };
  GA.actTask = function (s, memberId, kind, jobId) {
    const c = s.crew.find(x => x.id === memberId);
    if (!c) return 'No such member.';
    if (c.status === 'hiding' && kind !== 'return') return '';
    if (kind === 'return') { if (c.status === 'hiding') { c.status = 'free'; c.weeks = 0; } return ''; }
    if (!GA.free(c)) return 'They are not available.';
    s.plans.forEach(p => { p.team = p.team.filter(id => id !== c.id); });
    s.plans = s.plans.filter(p => p.team.length);
    if (!kind) { c.task = null; return ''; }
    if (kind === 'recon') {
      const j = s.jobs.find(x => x.id === jobId);
      if (!j) return 'Pick a job to case.';
      if (j.intel >= 2) return 'You already know everything about that job.';
      c.task = { kind, job: jobId }; return '';
    }
    if (kind === 'hide') { c.status = 'hiding'; c.task = null; c.weeks = 0; return ''; }
    c.task = { kind };
    return '';
  };
  GA.actBuyFront = function (s, dId, frontId) {
    const d = s.districts[dId], f = GA.FRONT[frontId];
    if (!d || !f) return 'Not possible.';
    if (d.front) return 'You already own a business there.';
    if (s.clean + s.dirty < f.cost) return 'Not enough money.';
    const fromDirty = Math.max(0, f.cost - s.clean);
    spend(s, f.cost, true);
    d.front = { id: f.id, susp: Math.min(90, Math.round(fromDirty / f.cost * 45)), since: s.week };
    log(s, `You bought a ${f.name.toLowerCase()} in ${d.name}.` + (fromDirty ? ' Paying with dirty money raised eyebrows.' : ''), 'money');
    return '';
  };
  GA.actSellFront = function (s, dId) {
    const d = s.districts[dId];
    if (!d || !d.front) return 'Nothing to sell.';
    const f = GA.FRONT[d.front.id];
    s.clean += Math.round(f.cost * 0.5);
    log(s, `You sold the ${f.name.toLowerCase()} in ${d.name} at a loss.`, 'money');
    d.front = null;
    return '';
  };
  GA.actGear = function (s, gearId) {
    const g = GA.GEARS[gearId];
    if (!g || s.gear[gearId]) return 'Already owned.';
    if (!spend(s, g.cost)) return 'Not enough money.';
    s.gear[gearId] = true;
    log(s, `Bought: ${g.name}.`, 'money');
    return '';
  };
  GA.BRIBE = d => 4000 + d.wealth * 3000;
  GA.actBribe = function (s, dId) {
    const d = s.districts[dId];
    if (d.bribed > 0) return 'The local patrol is already paid off.';
    if (!spend(s, GA.BRIBE(d))) return 'Not enough money.';
    d.bribed = 4;
    log(s, `You paid off the night shift in ${d.name}. Patrols there will look the other way for four weeks.`, 'money');
    return '';
  };
  GA.MOVE = 10000;
  GA.actMove = function (s, dId) {
    if (dId === s.safehouse) return 'You are already there.';
    if (!spend(s, GA.MOVE)) return 'Not enough money.';
    s.safehouse = dId; s.safeKnown = false;
    log(s, `The crew moved to a new safehouse in ${s.districts[dId].name}.`);
    return '';
  };
  GA.LAWYER = 3500;
  GA.actLawyer = function (s, on) { s.lawyer = !!on; return ''; };
  GA.actRecruit = function (s, rid) {
    const m = s.recruits.find(r => r.id === rid);
    if (!m) return 'They are gone.';
    if (GA.active(s).filter(c => c.status !== 'custody').length >= 8) return 'Eight is the most you can keep track of.';
    if (!spend(s, m.cost)) return 'Not enough money.';
    s.recruits = s.recruits.filter(r => r !== m);
    m.joined = s.week; m.cost = 0;
    s.crew.push(m);
    log(s, `${GA.label(m)} joined the crew.`);
    return '';
  };
  GA.BAIL = c => Math.round((8000 + c.evidence * 400) / 1000) * 1000;
  GA.actBail = function (s, mid) {
    const c = s.crew.find(x => x.id === mid);
    if (!c || c.status !== 'custody') return 'Not in custody.';
    if (c.evidence >= 140) return 'Bail was refused: the case is too strong.';
    if (!spend(s, GA.BAIL(c), true)) return 'Not enough money.';
    c.status = 'free'; c.bailed = true;
    log(s, `${GA.label(c)} is out on bail. The trial still goes ahead in ${c.weeks} weeks.`);
    return '';
  };
  GA.canRetire = s => s.clean >= GA.GOAL && GA.boss(s).status !== 'custody' && !s.over;
  GA.actRetire = function (s) {
    if (!GA.canRetire(s)) return 'Not yet.';
    s.over = { win: true, reason: 'retired', week: s.week };
    log(s, 'You took the money and disappeared.', 'good');
    return '';
  };

  // ---------- The week ----------
  GA.endWeek = function (s) {
    if (s.over) return null;
    GA.useRand(s);
    const rep = { week: s.week, lines: [] };
    const say = (text, kind = '') => { rep.lines.push({ text, kind }); log(s, text, kind); };
    const free = () => s.crew.filter(GA.free);
    const forensic = s.inspectors.some(i => i.trait === 'forensic');
    const doneJobs = [];

    // 1. Recon
    for (const c of free()) if (c.task && c.task.kind === 'recon') {
      const j = s.jobs.find(x => x.id === c.task.job);
      if (!j) continue;
      const p = 0.55 + GA.skillOf(s, c, 'stealth') * 0.08 + GA.skillOf(s, c, 'plan') * 0.04 - s.districts[j.d].patrol / 300;
      if (R() < p) { j.intel = Math.min(2, j.intel + 1); j.until = Math.max(j.until, s.week + 2); say(`${GA.label(c)} cased the ${GA.JOB[j.tpl].name.toLowerCase()} in ${s.districts[j.d].name}. Intel: ${j.intel}/2.`); }
      else { c.evidence += 6; s.districts[j.d].heat += 4; say(`${GA.label(c)} was noticed hanging around ${s.districts[j.d].name}. No new intel.`, 'bad'); }
    }

    // 2. Heists
    for (const plan of s.plans) {
      const job = s.jobs.find(j => j.id === plan.job);
      const team = plan.team.map(id => s.crew.find(c => c.id === id)).filter(c => c && GA.free(c));
      if (!job || !team.length) continue;
      const t = GA.JOB[job.tpl], a = GA.APP[plan.app], d = s.districts[job.d];
      const p = GA.chance(s, job, team, plan.app);
      const r = R();
      let pay = 0, hm = 1, em = 1, outcome;
      if (r < p * 0.75) { outcome = 'clean'; pay = job.pay * a.pay; }
      else if (r < p) { outcome = 'messy'; pay = job.pay * a.pay * (plan.app === 'quiet' ? 0.5 : 0.8); hm = 1.6; em = 1.6; }
      else if (r < p + (1 - p) * 0.78) { outcome = 'failed'; hm = 1.5; em = 2.4; }
      else { outcome = 'disaster'; hm = 2; em = 3; }
      s.stats.jobs++;
      const name = t.name.toLowerCase();
      const heat = t.heat * a.heat * hm;
      d.heat = clamp(d.heat + heat * 2.2, 0, 100);
      s.alert = clamp(s.alert + heat / 2.6, 0, 100);
      for (const c of team) {
        const stealth = GA.skillOf(s, c, 'stealth');
        c.evidence += Math.round(GA.level(s).ev * t.ev * a.ev * em * (outcome !== 'clean' && forensic ? 1.4 : 1) * (1 - stealth / 12));
        c.stress = clamp(c.stress + rint(6, 14) * (outcome === 'clean' ? 1 : 1.8), 0, 100);
      }
      if (outcome === 'clean' || outcome === 'messy') {
        pay = Math.round(pay * (1 - s.fenceCut) / 100) * 100;
        const cut = Math.round(pay * 0.2 / 100) * 100;
        s.dirty += pay - cut; s.rep += pay; s.stats.ok++; s.stats.earned += pay - cut;
        team.forEach(c => { if (!c.boss) c.loyalty = clamp(c.loyalty + 4, 0, 100); });
        say(outcome === 'clean'
          ? `The ${name} in ${d.name} went like clockwork: ${GA.money(pay)} taken, ${GA.money(cut)} paid out to the crew.`
          : `The ${name} in ${d.name} tripped an alarm. The crew got away with ${GA.money(pay)} (${GA.money(cut)} to the crew).`, outcome === 'clean' ? 'good' : 'warn');
      } else {
        team.forEach(c => { if (!c.boss) c.loyalty = clamp(c.loyalty - 5, 0, 100); });
        say(`The ${name} in ${d.name} ${outcome === 'failed' ? 'fell apart. The crew ran with nothing' : 'was a disaster. Police were waiting'}.`, 'bad');
      }
      // Injuries
      for (const c of team) if (R() < 0.06 * a.hurt * (outcome === 'clean' ? 0.5 : outcome === 'disaster' ? 3 : 1.6)) {
        c.hurt = rint(2, 4); say(`${GA.label(c)} was hurt and needs ${c.hurt} weeks to heal (−1 to every skill until then).`, 'bad');
      }
      // Arrest on the spot
      if (outcome === 'disaster' && R() >= GA.level(s).escape) {
        const victim = team.slice().sort((x, y) => GA.skillOf(s, x, 'drive') - GA.skillOf(s, y, 'drive'))[0];
        arrest(s, victim, say, 'was caught at the scene');
      }
      job.done = true; doneJobs.push(job);
      s.lastJob = { week: s.week, team: team.map(c => c.id), d: d.id, outcome };
    }
    s.plans = [];

    // 3. Other tasks
    for (const c of free()) {
      if (!c.task) { c.stress = clamp(c.stress - 6, 0, 100); continue; }
      if (c.task.kind === 'lay') { c.stress = clamp(c.stress - 22, 0, 100); s.districts[s.safehouse].heat *= 0.8; }
      if (c.task.kind === 'cover') {
        const cut = Math.round(6 + GA.skillOf(s, c, 'tech') * 2.5 + GA.skillOf(s, c, 'stealth') * 1.5 + roll(0, 6));
        const before = c.evidence; c.evidence = Math.max(0, c.evidence - cut);
        if (before > 0) say(`${GA.label(c)} covered their tracks: evidence down by ${before - c.evidence}.`);
      }
    }
    for (const c of s.crew) if (c.status === 'hiding') {
      c.weeks++; c.stress = clamp(c.stress - 10, 0, 100);
      if (!spend(s, 2000)) { c.status = 'free'; say(`${GA.label(c)} ran out of money in hiding and came back.`, 'warn'); }
    }

    // 4. Laundering
    let washed = 0;
    for (const d of s.districts) if (d.front) {
      const f = GA.FRONT[d.front.id];
      const amt = Math.min(f.cap, s.dirty);
      if (amt <= 0) { d.front.susp = Math.max(0, d.front.susp - 3); continue; }
      s.dirty -= amt;
      const net = Math.round(amt * (1 - f.take));
      s.clean += net; washed += net; s.laundered += net;
      d.front.susp = clamp(d.front.susp + (amt / f.cap) * 4 - 2.5, 0, 100);
    }
    if (washed) say(`Your businesses laundered ${GA.money(washed)}.`, 'money');

    // 5. Upkeep
    const members = s.crew.filter(c => c.status === 'free' && !c.boss).length;
    const upkeep = members * 800 + (s.lawyer ? GA.LAWYER : 0);
    if (!spend(s, upkeep)) {
      s.crew.filter(c => !c.boss && c.status === 'free').forEach(c => { c.loyalty = clamp(c.loyalty - 12, 0, 100); });
      s.lawyer = false;
      say('You could not pay the crew this week. Loyalty dropped, and the lawyer walked.', 'bad');
    }

    // 6. Police
    police(s, say);

    // 7. Trials and custody
    for (const c of s.crew) if (c.status === 'custody' || (c.bailed && c.status !== 'gone')) {
      c.weeks--;
      if (c.status === 'custody' && !c.boss) {
        const talk = (100 - c.loyalty) / 100 * 0.22 * (s.lawyer ? 0.5 : 1) + (c.informant ? 0.5 : 0);
        if (R() < talk) {
          s.crew.filter(o => o !== c && o.status !== 'gone').forEach(o => { o.evidence += 22; });
          s.safeKnown = true;
          say(`${GA.label(c)} talked in custody. The police now know where the safehouse is.`, 'bad');
          c.loyalty = 0;
        }
      }
      if (c.weeks <= 0) {
        const conv = clamp((c.evidence - 40) / 140 + 0.15 + GA.level(s).conv - (s.lawyer ? 0.2 : 0), 0.05, 0.95);
        if (R() < conv) {
          c.status = 'gone'; c.bailed = false;
          say(`${GA.label(c)} was convicted and sent to prison.`, 'bad');
          if (c.boss) { s.over = { win: false, reason: 'convicted', week: s.week }; }
        } else {
          c.status = 'free'; c.bailed = false; c.evidence = Math.round(c.evidence * 0.35); c.loyalty = clamp(c.loyalty + 10, 0, 100);
          say(`${GA.label(c)} walked free: the jury was not convinced.`, 'good');
        }
      }
    }

    // 8. Healing, informants, ages
    for (const c of s.crew) {
      if (c.hurt) c.hurt--;
      if (c.informant && GA.free(c) && !c.revealed) {
        s.crew.filter(o => o !== c && o.status !== 'gone').forEach(o => { o.evidence += 4; });
        s.safeKnown = true;
      }
      if (c.status === 'free' && !c.boss && c.loyalty < 15 && R() < 0.3) {
        c.status = 'gone';
        say(`${GA.label(c)} walked out on the crew.`, 'bad');
        if (R() < 0.5) { s.crew.filter(o => o.status !== 'gone').forEach(o => { o.evidence += 15; }); say('Word is they went straight to the police.', 'bad'); }
      }
      if (!c.boss && c.status !== 'gone') c.task = c.task && c.task.kind === 'lay' ? c.task : null;
      if (c.boss) c.task = c.task && c.task.kind === 'lay' ? c.task : null;
    }

    // 9. The city cools down
    for (const d of s.districts) {
      d.heat = clamp(d.heat * 0.82 - 1, 0, 100);
      if (d.bribed) d.bribed--;
      if (d.rival) { d.rival--; d.heat = clamp(d.heat + 3, 0, 100); }
      const target = d.base + d.heat * 0.6 + s.alert * 0.25 + (s.taskForce > 0 ? 12 : 0) - (s.patrolCut > 0 ? 18 : 0) - (s.mayor === 'soft' ? 8 : s.mayor === 'hard' ? -8 : 0);
      d.patrol = clamp(Math.round(d.patrol + (target - d.patrol) * 0.35), 5, 100);
      if (d.bribed) d.patrol = Math.min(d.patrol, 12);
    }
    s.alert = clamp(s.alert - (doneJobs.length ? 2 : 5) - (s.mayor === 'soft' ? 1 : 0), 0, 100);
    if (s.taskForce) s.taskForce--;
    if (s.patrolCut) s.patrolCut--;
    if (s.fenceChaos) s.fenceChaos--;

    // 10. Next week
    s.week++;
    refillJobs(s);
    if ((s.week - 1) % 2 === 0 || s.recruits.length === 0) s.recruits = candidates(s);
    if (!s.over && GA.boss(s).status === 'gone') s.over = { win: false, reason: 'convicted', week: s.week };
    if (!s.over && !GA.active(s).some(c => c.status !== 'custody')) s.over = { win: false, reason: 'nocrew', week: s.week };
    if (!s.over && s.week > GA.WEEKS) {
      s.over = s.clean >= GA.GOAL ? { win: true, reason: 'retired', week: GA.WEEKS } : { win: true, reason: 'survived', week: GA.WEEKS };
    }
    // 11. Events
    if (!s.over) pickEvent(s);
    rep.events = s.events.slice();
    s.report = rep;
    return rep;
  };

  function arrest(s, c, say, how) {
    if (c.status === 'custody' || c.status === 'gone') return;
    c.status = 'custody'; c.task = null; s.stats.arrests++; c.weeks = rint(3, 6); c.evidence = Math.max(c.evidence, 60);
    s.plans.forEach(p => { p.team = p.team.filter(id => id !== c.id); });
    say(`${GA.label(c)} ${how}. Trial in ${c.weeks} weeks.`, 'bad');
  }

  function police(s, say) {
    // More inspectors as the city gets angrier.
    const want = 1 + (s.week >= 6 ? 1 : 0) + (s.alert >= 40 ? 1 : 0) + (s.alert >= 70 || s.taskForce > 0 ? 1 : 0) + (s.week >= 30 ? 1 : 0);
    if (s.inspectors.length < Math.min(want, GA.INSPECTORS.length)) {
      const ins = addInspector(s);
      if (ins) say(`${ins.name} has been assigned to your case. ${GA.INSPECTORS.find(x => x.name === ins.name).note}`, 'warn');
    }
    if (s.alert >= 75 && !s.taskForce && R() < 0.4) { s.taskForce = 6; say('The police formed a task force. More patrols and roadblocks for six weeks.', 'bad'); }
    const targets = s.crew.filter(c => c.status === 'free' || c.status === 'hiding');
    for (const ins of s.inspectors) {
      if (ins.bribed > 0) { ins.bribed--; continue; }
      let t = s.crew.find(c => c.id === ins.target && (c.status === 'free' || c.status === 'hiding'));
      if (!t || (ins.trait !== 'relentless' && R() < 0.3)) {
        t = targets.slice().sort((a, b) => (b.evidence + (b.boss ? 8 : 0)) - (a.evidence + (a.boss ? 8 : 0)))[0];
        ins.target = t ? t.id : null;
      }
      if (!t) continue;
      let inc = ins.skill * roll(0.6, 1.4) * (1 + s.alert / 120) * (ins.trait === 'patient' ? 1.25 : 1);
      if (t.task && t.task.kind === 'lay') inc *= 0.5;
      if (t.status === 'hiding') inc *= 0.6;
      if (s.lawyer) inc *= 0.7;
      if (s.alert < 10 && ins.trait !== 'relentless') inc *= 0.5;
      t.evidence = Math.round(t.evidence + inc * GA.level(s).ev);
      // Auditors look at the businesses.
      if (ins.trait === 'auditor') {
        const fronts = s.districts.filter(d => d.front);
        for (const d of fronts) if (R() < d.front.susp / 250) {
          const f = GA.FRONT[d.front.id];
          say(`${ins.name} audited your ${f.name.toLowerCase()} in ${d.name} and shut it down.`, 'bad');
          d.front = null;
          GA.boss(s).evidence += 18;
          break;
        }
      }
      // Undercover officers find the safehouse.
      if (ins.trait === 'undercover' && R() < 0.12) s.safeKnown = true;
    }
    // Evidence slowly goes cold, except on a relentless inspector's desk.
    const relentless = s.inspectors.some(i => i.trait === 'relentless');
    for (const c of s.crew) if (c.status === 'free' && !relentless) c.evidence = Math.max(0, c.evidence - 1);
    // Warrants and raids.
    const wanted = s.crew.filter(c => (c.status === 'free' || c.status === 'hiding') && c.evidence >= GA.level(s).warrant);
    if (wanted.length) {
      const tactical = s.inspectors.some(i => i.trait === 'tactical');
      const t = wanted.sort((a, b) => b.evidence - a.evidence)[0];
      const hit = t.status === 'hiding' ? 0.3 : 0.8 + (tactical ? 0.1 : 0);
      if (R() < hit) {
        say(`Police raided the safehouse in ${s.districts[s.safehouse].name} with a warrant for ${GA.label(t)}.`, 'bad');
        arrest(s, t, say, 'was arrested');
        const seized = Math.round(s.dirty * (tactical ? 0.6 : 0.45));
        if (seized > 0) { s.dirty -= seized; say(`They seized ${GA.money(seized)} of dirty money.`, 'bad'); }
        for (const o of s.crew) if (o !== t && o.status === 'free' && o.evidence >= 60 && R() < 0.35) arrest(s, o, say, 'was picked up in the same raid');
        s.alert = clamp(s.alert - 10, 0, 100);
        s.safeKnown = true;
      } else {
        say(`The police went looking for ${GA.label(t)} and came back empty-handed.`, 'warn');
        t.evidence = Math.max(0, t.evidence - 8);
      }
    } else if (s.safeKnown && s.dirty > 50000 && R() < 0.15) {
      const seized = Math.round(s.dirty * 0.3);
      s.dirty -= seized;
      say(`A search of the safehouse found ${GA.money(seized)} in a wall. No arrests, but the money is gone.`, 'bad');
    }
  }

  // ---------- Events ----------
  function eventOk(s, e) {
    if (e.once && s.seen[e.id]) return null;
    if (s.seen[e.id] && s.week - s.seen[e.id] < 8) return null;
    const free = s.crew.filter(c => GA.free(c) && !c.boss);
    const ctx = {};
    switch (e.need) {
      case 'member': if (!free.length) return null; ctx.m = GA.pick(R, free).id; break;
      case 'corruptible': { const i = s.inspectors.find(x => x.trait === 'corruptible' && !x.bribed); if (!i || s.week < 4) return null; ctx.i = i.id; break; }
      case 'dirty': if (s.dirty < 30000) return null; break;
      case 'district': ctx.d = GA.pick(R, s.districts).id; break;
      case 'stressed': { const c = free.find(x => x.stress >= 70); if (!c) return null; ctx.m = c.id; break; }
      case 'alert': if (s.alert < 35) return null; break;
      case 'bigjob': { const j = s.jobs.find(x => !x.locked && GA.JOB[x.tpl].tier >= 3 && x.intel < 2); if (!j) return null; ctx.j = j.id; ctx.d = j.d; break; }
      case 'recentJob': { if (!s.lastJob || s.lastJob.week !== s.week - 1) return null; const c = s.lastJob.team.map(id => s.crew.find(x => x.id === id)).find(x => x && GA.free(x)); if (!c) return null; ctx.m = c.id; break; }
      case 'highAlert': if (s.alert < 60 || s.taskForce) return null; break;
      case 'informant': if (!s.crew.some(c => c.informant && !c.revealed && c.status !== 'gone') && R() < 0.7) return null; if (s.week < 6) return null; break;
      case 'noLawyer': if (s.lawyer || s.week < 3) return null; break;
      case 'any': if (e.id === 'election' && s.week < 20) return null; break;
    }
    return ctx;
  }
  function pickEvent(s) {
    s.events = [];
    if (R() > 0.45) return;
    const opts = GA.shuffle(R, GA.EVENTS);
    for (const e of opts) {
      const ctx = eventOk(s, e);
      if (ctx) { s.events.push({ id: e.id, ctx }); s.seen[e.id] = s.week; return; }
    }
  }
  GA.eventText = function (s, ev) {
    const e = GA.EVT[ev.id];
    const m = ev.ctx.m != null ? s.crew.find(c => c.id === ev.ctx.m) : null;
    const i = ev.ctx.i != null ? s.inspectors.find(x => x.id === ev.ctx.i) : null;
    const d = ev.ctx.d != null ? s.districts[ev.ctx.d] : null;
    return e.text.replace('{m}', m ? GA.label(m) : 'someone').replace('{i}', i ? i.name : 'An inspector').replace('{d}', d ? d.name : 'the city');
  };
  GA.resolveEvent = function (s, idx, optIdx) {
    GA.useRand(s);
    const ev = s.events[idx];
    if (!ev) return '';
    const e = GA.EVT[ev.id], o = e.opts[optIdx];
    if (!o) return '';
    if (o.cost && !spend(s, o.cost)) return 'You cannot afford that.';
    const m = ev.ctx.m != null ? s.crew.find(c => c.id === ev.ctx.m) : null;
    const ins = ev.ctx.i != null ? s.inspectors.find(x => x.id === ev.ctx.i) : null;
    const d = ev.ctx.d != null ? s.districts[ev.ctx.d] : null;
    const say = (t, k = '') => { log(s, t, k); out = t; };
    let out = '';
    switch (o.fx) {
      case 'recruitNephew': {
        const n = makeMember(s, { informant: R() < 0.2 });
        n.name = `${GA.pick(R, GA.FIRST)} ${m.name.split(' ')[1]}`; n.loyalty = 70; n.joined = s.week;
        if (GA.active(s).length < 8) { s.crew.push(n); say(`${GA.label(n)} joined the crew.`); } else say('There is no room in the crew.');
        break;
      }
      case 'loyaltyUp': m.loyalty = clamp(m.loyalty + 8, 0, 100); say(`${GA.label(m)} appreciated that.`); break;
      case 'payBribe': ins.bribed = 6; s.crew.forEach(c => { c.evidence = Math.max(0, c.evidence - 20); }); say(`${ins.name} lost some files. Evidence against everyone fell, and the inspector will be busy elsewhere for six weeks.`, 'good'); break;
      case 'leakBribe': {
        if (R() < 0.5) { s.inspectors = s.inspectors.filter(x => x !== ins); say(`The recording reached the papers. ${ins.name} was suspended.`, 'good'); }
        else { s.alert = clamp(s.alert + 10, 0, 100); GA.boss(s).evidence += 15; say(`The leak was traced back to you. ${ins.name} is now very interested in you personally.`, 'bad'); }
        break;
      }
      case 'burnThird': { const b = Math.round(s.dirty / 3); s.dirty -= b; say(`You burned ${GA.money(b)}.`); break; }
      case 'sellHalf': { const b = Math.round(s.dirty * 0.4); s.dirty -= b; say(`The launderer took ${GA.money(b)} for his trouble.`); break; }
      case 'riskMarked': if (R() < 0.5) { GA.boss(s).evidence += 25; say('Some of the marked bills turned up in a shop. The police know they came from you.', 'bad'); } else say('Nobody noticed the marked bills.', 'good'); break;
      case 'tipRival': d.rival = 0; s.alert = clamp(s.alert - 8, 0, 100); s.crew.filter(c => !c.boss && c.status === 'free').forEach(c => { c.loyalty = clamp(c.loyalty - 6, 0, 100); }); say('The rival crew was arrested. Your own crew is not proud of how.'); break;
      case 'splitRival': d.rival = 3; say(`The rivals keep to ${d.name} for now.`); break;
      case 'rivalHeat': d.rival = 6; d.heat = clamp(d.heat + 20, 0, 100); s.alert = clamp(s.alert + 6, 0, 100); say(`${d.name} gets hotter every week.`, 'warn'); break;
      case 'bonus': m.stress = clamp(m.stress - 35, 0, 100); m.loyalty = clamp(m.loyalty + 12, 0, 100); say(`${GA.label(m)} feels better with the money.`); break;
      case 'vacation': m.status = 'hiding'; m.weeks = 0; m.stress = 10; say(`${GA.label(m)} went to the coast. Bring them back from the Crew panel when you need them.`); break;
      case 'pressure': if (R() < 0.4) { m.status = 'gone'; s.crew.filter(c => c.status !== 'gone').forEach(c => { c.evidence += 12; }); say(`${GA.label(m)} quit, and they know too much.`, 'bad'); } else { m.loyalty = clamp(m.loyalty - 10, 0, 100); say(`${GA.label(m)} stayed, unhappily.`, 'warn'); } break;
      case 'laylowAll': s.crew.forEach(c => { if (GA.free(c)) c.task = { kind: 'lay' }; }); s.plans = []; s.alert = clamp(s.alert - 6, 0, 100); say('Everyone lies low this week.'); break;
      case 'cheeky': s.alert = clamp(s.alert + 8, 0, 100); s.crew.forEach(c => { if (!c.boss) c.loyalty = clamp(c.loyalty + 6, 0, 100); }); say('The crew loved it. The police did not.', 'warn'); break;
      case 'buyIntel': { const j = s.jobs.find(x => x.id === ev.ctx.j); if (j) { j.intel = 2; j.until = Math.max(j.until, s.week + 3); say(`You have full intel on the ${GA.JOB[j.tpl].name.toLowerCase()}.`, 'good'); } break; }
      case 'witnessPay': say('The witness took the money and a plane ticket.', 'good'); break;
      case 'witnessLet': m.evidence += 30; say(`The witness picked ${GA.label(m)} out of a photo line-up.`, 'bad'); break;
      case 'patrolCut': s.patrolCut = 4; say('Patrols will be thin for four weeks.', 'good'); break;
      case 'taskForce': s.taskForce = 6; s.alert = clamp(s.alert + 5, 0, 100); say('A task force will hunt you for six weeks.', 'bad'); break;
      case 'fenceAccept': s.fenceCut = Math.min(0.3, s.fenceCut + 0.1); say(`Your fence now keeps an extra ${Math.round(s.fenceCut * 100)}%.`); break;
      case 'fenceNew': s.fenceCut = 0; s.fenceChaos = 2; say('You found a new fence. Jobs will be harder for two weeks while things settle.'); break;
      case 'testRat': {
        const rat = s.crew.find(c => c.informant && !c.revealed && c.status !== 'gone');
        if (rat) { rat.revealed = true; rat.status = 'gone'; say(`The false story came back through the police. It was ${GA.label(rat)}. They are gone before sunrise.`, 'good'); }
        else { s.crew.forEach(c => { if (!c.boss) c.loyalty = clamp(c.loyalty - 5, 0, 100); }); say('Nothing came back. The crew noticed they were being tested.', 'warn'); }
        break;
      }
      case 'trustCrew': s.crew.forEach(c => { if (!c.boss) c.loyalty = clamp(c.loyalty + 3, 0, 100); }); say('You trust your people.'); break;
      case 'payShark': m.loyalty = clamp(m.loyalty + 15, 0, 100); say(`${GA.label(m)} will not forget that.`, 'good'); break;
      case 'refuseShark': if (R() < 0.5) { m.hurt = 3; say(`The loan shark’s men caught ${GA.label(m)} in an alley.`, 'bad'); } else say('The loan shark let it go. For now.'); break;
      case 'fundSoft': s.mayor = R() < 0.7 ? 'soft' : 'hard'; say(s.mayor === 'soft' ? 'Your candidate won. Police budgets will shrink.' : 'Your candidate lost anyway. The new mayor promises zero tolerance.', s.mayor === 'soft' ? 'good' : 'bad'); break;
      case 'electionRoll': s.mayor = R() < 0.5 ? 'soft' : 'hard'; say(s.mayor === 'soft' ? 'The soft candidate won. Police budgets will shrink.' : 'The zero-tolerance candidate won.', s.mayor === 'soft' ? 'good' : 'bad'); break;
      case 'hireLawyer': s.lawyer = true; say('You have a lawyer on retainer.', 'good'); break;
      default: say('Nothing changes.');
    }
    s.events.splice(idx, 1);
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);

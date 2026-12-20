// Getaway: screens, panels, dialogs and input.
(function (G) {
  'use strict';
  const GA = G.GA, RD = GA.render;
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = GA.money;
  const SAVE = 'getaway-save-v1';
  let s = null, tab = 'jobs', sel = -1;

  // ---------- Saving ----------
  function save() { try { if (s) localStorage.setItem(SAVE, JSON.stringify(s)); } catch (e) { /* storage full or blocked */ } }
  function load() { try { const v = JSON.parse(localStorage.getItem(SAVE)); return v && v.v === 1 ? v : null; } catch (e) { return null; } }

  // ---------- Toasts ----------
  function toast(text, bad) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = text;
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  function act(err) { if (err) toast(err, true); save(); draw(); return !err; }

  // ---------- Top bar ----------
  function top() {
    const goal = Math.min(100, s.clean / GA.GOAL * 100);
    const custody = s.crew.filter(c => c.status === 'custody').length;
    $('top').innerHTML = `
      <span class="brand">Getaway</span>
      <div class="stat"><small>Week</small><b>${Math.min(s.week, GA.WEEKS)} / ${GA.WEEKS}</b></div>
      <div class="stat" title="Dirty money: stolen cash. Police can seize it. Launder it through businesses."><small>Dirty</small><b class="warn">${money(s.dirty)}</b></div>
      <div class="stat" title="Clean money: laundered. Reach ${money(GA.GOAL)} to retire."><small>Clean</small><b class="good">${money(s.clean)}</b><div class="meter green" role="img" aria-label="${Math.round(goal)}% of the goal"><i style="width:${goal}%"></i></div></div>
      <div class="stat hide-s" title="City alert: how hard the police are looking. Rises with every job and falls when you are quiet."><small>City alert</small><b class="${s.alert >= 60 ? 'bad' : s.alert >= 30 ? 'warn' : ''}">${Math.round(s.alert)}</b><div class="meter red" role="img" aria-label="City alert ${Math.round(s.alert)} out of 100"><i style="width:${s.alert}%"></i></div></div>
      ${custody ? `<div class="stat hide-s"><small>In custody</small><b class="bad">${custody}</b></div>` : ''}
      <span class="spacer"></span>
      <button class="btn ghost small hide-s" id="b-help">Help</button>
      ${GA.canRetire(s) ? '<button class="btn" id="b-retire">Retire</button>' : ''}
      <button class="btn primary" id="b-end">End week</button>`;
    $('b-end').onclick = endWeek;
    $('b-help').onclick = help;
    if ($('b-retire')) $('b-retire').onclick = () => confirmBox('Retire?', `You have ${money(s.clean)} of clean money. Walk away now and win, or keep going for more.`, 'Take the money and go', () => { GA.actRetire(s); save(); draw(); endScreen(); });
  }

  // ---------- Panel ----------
  const TABS = [['jobs', 'Jobs'], ['crew', 'Crew'], ['money', 'Money'], ['police', 'Police'], ['log', 'Log']];
  // On phones the panel is a bottom sheet that can be folded down to give the map more room.
  let sheetOpen = true;
  function setSheet(open) {
    sheetOpen = open;
    $('panel').classList.toggle('min', !open);
    const t = $('b-sheet');
    if (t) { t.setAttribute('aria-expanded', String(open)); t.textContent = open ? 'Fold' : 'Open'; }
    RD.fit(true);
  }
  function tabs() {
    const warrants = s.crew.filter(c => (c.status === 'free' || c.status === 'hiding') && c.evidence >= 80).length;
    $('tabs').innerHTML = TABS.map(([k, n]) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${tab === k}">${n}${k === 'police' && warrants ? `<span class="dot" aria-label="${warrants} close to arrest">${warrants}</span>` : ''}</button>`).join('');
    $('tabs').insertAdjacentHTML('beforeend', `<button class="tab sheet-t" id="b-sheet" aria-expanded="${sheetOpen}" aria-controls="pane">${sheetOpen ? 'Fold' : 'Open'}</button>`);
    $('b-sheet').onclick = () => setSheet(!sheetOpen);
    $('tabs').querySelectorAll('.tab[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; if (tab !== 'jobs') { sel = -1; RD.select(-1); } if (!sheetOpen) setSheet(true); draw(); $('pane').scrollTop = 0; }; });
  }
  function draw() {
    if (!s) return;
    top(); tabs();
    const p = $('pane');
    p.innerHTML = tab === 'jobs' ? (sel >= 0 ? districtView() : '') + jobsView() : tab === 'crew' ? crewView() : tab === 'money' ? moneyView() : tab === 'police' ? policeView() : logView();
    wire(p);
  }

  const dname = id => s.districts[id].name;
  const tierLock = t => `Needs ${money(GA.TIER_REP[t])} in total takings (you have ${money(s.rep)}).`;
  function jobCard(j) {
    const t = GA.JOB[j.tpl], plan = s.plans.find(p => p.job === j.id);
    const team = plan ? plan.team.map(id => GA.label(s.crew.find(c => c.id === id))).join(', ') : '';
    const left = j.until - s.week;
    const p = plan ? GA.chance(s, j, plan.team.map(id => s.crew.find(c => c.id === id)), plan.app) : null;
    return `<div class="item${plan ? ' on' : ''}${j.locked ? ' off' : ''}">
      <div class="head"><b>${esc(t.name)}</b><span class="chip ${t.tier >= 4 ? 'amber' : ''}">Tier ${t.tier}</span></div>
      <div class="row small muted"><span>${esc(dname(j.d))}</span>·<span>${money(j.pay)}</span>·<span>Difficulty ${j.diff}</span>·<span>Crew ${t.size[0]}–${t.size[1]}</span></div>
      <div class="row small"><span class="muted">Intel</span><span class="pips" aria-label="Intel ${j.intel} of 2">${'●'.repeat(j.intel)}${'○'.repeat(2 - j.intel)}</span><span class="muted">· ${left <= 0 ? 'last week' : left === 1 ? 'gone after next week' : `${left} weeks left`}</span></div>
      ${j.locked ? `<p class="small muted">${tierLock(t.tier)}</p>` : plan ? `<p class="small">Planned: <b>${esc(team)}</b>, ${GA.APP[plan.app].name.toLowerCase()}, ${Math.round(p * 100)}% chance.</p>
        <div class="btns"><button class="btn small" data-plan="${j.id}">Change plan</button><button class="btn small ghost" data-cancel="${j.id}">Cancel</button></div>`
        : `<div class="btns"><button class="btn small" data-plan="${j.id}">Plan job</button><button class="btn small ghost" data-recon="${j.id}"${j.intel >= 2 ? ' disabled' : ''}>Send someone to case it</button></div>`}
    </div>`;
  }
  function jobsView() {
    const list = s.jobs.filter(j => sel < 0 || j.d === sel).slice().sort((a, b) => (a.locked - b.locked) || GA.JOB[a.tpl].tier - GA.JOB[b.tpl].tier || b.pay - a.pay);
    const free = s.crew.filter(c => GA.free(c) && !GA.busy(s, c)).length;
    return `${sel < 0 ? `<h2>Jobs</h2><p class="small muted">${free} of your crew ${free === 1 ? 'is' : 'are'} free this week. Pick a job, or choose a district on the map. Diamonds on the map are jobs; the number is the tier.</p>` : `<h3>Jobs in ${esc(dname(sel))}</h3>`}
      ${list.length ? list.map(jobCard).join('') : '<p class="small muted">No jobs here right now.</p>'}
      ${sel >= 0 ? '<button class="btn small ghost" data-alljobs>Show all jobs</button>' : ''}`;
  }
  function districtView() {
    const d = s.districts[sel], T = GA.DTYPES[d.type];
    const f = d.front && GA.FRONT[d.front.id];
    return `<div class="item">
      <div class="head"><b>${esc(d.name)}</b><span class="chip">${esc(T.name)}</span></div>
      <div class="gauge"><span>Wealth</span><div class="meter green"><i style="width:${d.wealth * 20}%"></i></div><span>${d.wealth}/5</span></div>
      <div class="gauge"><span>Patrols</span><div class="meter"><i style="width:${d.patrol}%;background:var(--blue)"></i></div><span>${Math.round(d.patrol)}</span></div>
      <div class="gauge"><span>Heat</span><div class="meter red"><i style="width:${d.heat}%"></i></div><span>${Math.round(d.heat)}</span></div>
      ${d.station ? '<p class="small muted">There is a police station here.</p>' : ''}
      ${d.rival ? '<p class="small warn">A rival crew is working here.</p>' : ''}
      ${d.bribed ? `<p class="small good">The night shift is paid off for ${d.bribed} more week${d.bribed === 1 ? '' : 's'}.</p>` : ''}
      ${d.id === s.safehouse ? `<p class="small"><b class="warn">Your safehouse is here.</b>${s.safeKnown ? ' <span class="bad">The police know where it is.</span>' : ''}</p>` : ''}
      ${f ? `<p class="small">You own the <b>${f.name.toLowerCase()}</b> here. It launders up to ${money(f.cap)} a week.</p>
        <div class="gauge"><span>Suspicion</span><div class="meter red"><i style="width:${d.front.susp}%"></i></div><span>${Math.round(d.front.susp)}</span></div>` : ''}
      <div class="btns">
        ${d.id !== s.safehouse ? `<button class="btn small" data-move="${d.id}">Move safehouse here (${money(GA.MOVE)})</button>` : ''}
        ${!d.bribed ? `<button class="btn small" data-bribe="${d.id}">Pay off patrols (${money(GA.BRIBE(d))})</button>` : ''}
        ${f ? `<button class="btn small ghost" data-sell="${d.id}">Sell business</button>` : `<button class="btn small" data-buyfront="${d.id}">Buy a business here</button>`}
      </div>
    </div>`;
  }

  function skillBars(c, hot) {
    return `<div class="skills">${GA.SKILLS.map(k => {
      const base = c.skills[k.k], eff = GA.skillOf(s, c, k.k);
      return `<div class="sk${hot && hot[k.k] ? ' hot' : ''}" title="${k.name}: ${eff}"><span>${k.short} ${eff}</span><div class="bar">${[1, 2, 3, 4, 5, 6, 7].slice(0, Math.max(5, eff)).map(i => `<i class="${i <= Math.min(base, eff) ? 'on' : i <= eff ? 'plus' : ''}"></i>`).join('')}</div></div>`;
    }).join('')}</div>`;
  }
  const STATUS = { free: ['Free', 'green'], hiding: ['In hiding', 'blue'], custody: ['In custody', 'red'], gone: ['Gone', ''] };
  function memberCard(c) {
    const [st, sc] = STATUS[c.status];
    const plan = s.plans.find(p => p.team.includes(c.id));
    let doing = '';
    if (c.status === 'free') {
      if (plan) doing = `On the ${GA.JOB[s.jobs.find(j => j.id === plan.job).tpl].name.toLowerCase()} job.`;
      const opts = [['', 'Free (rests)'], ['lay', 'Lie low'], ['cover', 'Cover tracks'], ['recon', 'Case a job'], ['hide', 'Go into hiding']];
      const cur = c.task ? c.task.kind : '';
      const reconJobs = s.jobs.filter(j => !j.locked && j.intel < 2);
      if (!plan) doing += `<div class="row"><label class="small muted" for="task-${c.id}">This week</label>
        <select id="task-${c.id}" data-task="${c.id}">${opts.map(([v, n]) => `<option value="${v}"${cur === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
        ${cur === 'recon' ? `<select aria-label="Job to case" data-recontask="${c.id}">${reconJobs.map(j => `<option value="${j.id}"${c.task.job === j.id ? ' selected' : ''}>${esc(GA.JOB[j.tpl].name)}, ${esc(dname(j.d))}</option>`).join('')}</select>` : ''}</div>`;
      if (c.task && !plan) doing += `<p class="small muted">${GA.TASKS[c.task.kind].desc}</p>`;
      if (plan) doing += ` <button class="btn small ghost" data-unplan="${c.id}">Take off the job</button>`;
    }
    if (c.status === 'hiding') doing = `<div class="row"><span class="small muted">Out of town for ${c.weeks} week${c.weeks === 1 ? '' : 's'} ($2,000 a week).</span><button class="btn small" data-return="${c.id}">Bring back</button></div>`;
    if (c.status === 'custody') doing = `<div class="row"><span class="small muted">Trial in ${c.weeks} week${c.weeks === 1 ? '' : 's'}.</span>${c.evidence < 140 ? `<button class="btn small" data-bail="${c.id}">Pay bail (${money(GA.BAIL(c))})</button>` : '<span class="small bad">Bail refused.</span>'}</div>`;
    if (c.bailed && c.status === 'free') doing += `<p class="small warn">Out on bail. Trial in ${c.weeks} week${c.weeks === 1 ? '' : 's'}.</p>`;
    return `<div class="item${c.status === 'gone' ? ' off' : ''}">
      <div class="head"><b>${esc(c.boss ? 'You (the boss)' : c.name)} ${c.boss ? '' : `<span class="muted">“${esc(c.nick)}”</span>`}</b><span class="chip ${sc}">${st}</span></div>
      ${c.hurt ? `<p class="small bad">Hurt: −1 to every skill for ${c.hurt} more week${c.hurt === 1 ? '' : 's'}.</p>` : ''}
      ${skillBars(c)}
      ${c.status !== 'gone' ? `
      ${c.boss ? '' : `<div class="gauge"><span>Loyalty</span><div class="meter green"><i style="width:${c.loyalty}%"></i></div><span>${c.loyalty}</span></div>`}
      <div class="gauge"><span>Stress</span><div class="meter"><i style="width:${c.stress}%"></i></div><span>${c.stress}</span></div>
      <div class="gauge" title="At ${GA.level(s).warrant} the police get a warrant."><span>Evidence</span><div class="meter red"><i style="width:${Math.min(100, c.evidence * 100 / GA.level(s).warrant)}%"></i></div><span class="${c.evidence >= GA.level(s).warrant * 0.8 ? 'bad' : ''}">${c.evidence}</span></div>
      ${doing}` : '<p class="small muted">No longer with the crew.</p>'}
    </div>`;
  }
  function crewView() {
    const act = s.crew.filter(c => c.status !== 'gone'), gone = s.crew.filter(c => c.status === 'gone');
    return `<h2>Crew</h2><p class="small muted">Evidence is what the police have on each of you. At ${GA.level(s).warrant} they get a warrant and raid the safehouse. Cover tracks, lie low or hide to stay ahead.</p>
      ${act.map(memberCard).join('')}
      ${gone.length ? `<h3>Gone</h3>${gone.map(memberCard).join('')}` : ''}`;
  }

  function moneyView() {
    const fronts = s.districts.filter(d => d.front);
    const cap = fronts.reduce((t, d) => t + GA.FRONT[d.front.id].cap, 0);
    return `<h2>Money</h2>
      <dl class="kv"><dt>Dirty money</dt><dd class="warn">${money(s.dirty)}</dd><dt>Clean money</dt><dd class="good">${money(s.clean)} of ${money(GA.GOAL)}</dd><dt>Laundering</dt><dd>${money(cap)} a week</dd><dt>Total takings</dt><dd>${money(s.rep)} (tier ${GA.repTier(s)} jobs open)</dd>${s.fenceCut ? `<dt>Fence’s extra cut</dt><dd>${Math.round(s.fenceCut * 100)}%</dd>` : ''}</dl>
      <h3>Businesses</h3>
      ${fronts.length ? fronts.map(d => { const f = GA.FRONT[d.front.id]; return `<div class="item"><div class="head"><b>${f.name}</b><span class="muted small">${esc(d.name)}</span></div><div class="gauge"><span>Suspicion</span><div class="meter red"><i style="width:${d.front.susp}%"></i></div><span>${Math.round(d.front.susp)}</span></div><p class="small muted">Launders up to ${money(f.cap)} a week and keeps ${Math.round(f.take * 100)}%.</p></div>`; }).join('') : '<p class="small muted">You own no businesses, so none of your dirty money is being laundered. Choose a district on the map and buy one.</p>'}
      <h3>Lawyer</h3>
      <div class="item"><p class="small muted">On retainer, a lawyer slows investigations by 30%, makes people in custody less likely to talk and makes convictions less likely. ${money(GA.LAWYER)} a week.</p>
        <div class="btns">${s.lawyer ? '<button class="btn small danger" data-lawyer="0">Let her go</button>' : `<button class="btn small" data-lawyer="1">Hire a lawyer</button>`}</div></div>
      <h3>Gear</h3>
      ${GA.GEAR.map(g => `<div class="item${s.gear[g.id] ? ' on' : ''}"><div class="head"><b>${g.name}</b>${s.gear[g.id] ? '<span class="chip green">Owned</span>' : `<button class="btn small" data-gear="${g.id}">Buy ${money(g.cost)}</button>`}</div><p class="small muted">${g.desc} ${Object.entries(g.bonus).map(([k, v]) => `+${v} ${GA.SKILLS.find(x => x.k === k).name.toLowerCase()}`).join(', ')} for everyone.</p></div>`).join('')}
      <h3>Recruits</h3>
      <p class="small muted">New faces every two weeks. Some of them may be talking to the police.</p>
      ${s.recruits.map(r => `<div class="item"><div class="head"><b>${esc(r.name)} <span class="muted">“${esc(r.nick)}”</span></b><button class="btn small" data-recruit="${r.id}">Hire ${money(r.cost)}</button></div>${skillBars(r)}</div>`).join('') || '<p class="small muted">Nobody is looking for work right now.</p>'}`;
  }

  function policeView() {
    const tf = s.taskForce > 0;
    return `<h2>Police</h2>
      <div class="gauge"><span>City alert</span><div class="meter red"><i style="width:${s.alert}%"></i></div><span>${Math.round(s.alert)}</span></div>
      <p class="small muted">The alert rises with every job, makes jobs harder and brings in more inspectors. It falls in quiet weeks.</p>
      ${tf ? `<p class="small bad">A task force is active for ${s.taskForce} more week${s.taskForce === 1 ? '' : 's'}: more patrols and roadblocks.</p>` : ''}
      ${s.patrolCut ? `<p class="small good">Budget cuts: thin patrols for ${s.patrolCut} more week${s.patrolCut === 1 ? '' : 's'}.</p>` : ''}
      ${s.mayor ? `<p class="small ${s.mayor === 'soft' ? 'good' : 'bad'}">The new mayor is ${s.mayor === 'soft' ? 'cutting police budgets' : 'promising zero tolerance'}.</p>` : ''}
      <p class="small ${s.safeKnown ? 'bad' : 'muted'}">${s.safeKnown ? 'The police know where your safehouse is. Moving would help.' : 'The police do not know where your safehouse is.'}</p>
      <h3>Inspectors on your case</h3>
      ${s.inspectors.map(i => { const t = s.crew.find(c => c.id === i.target); return `<div class="item"><div class="head"><b>${esc(i.name)}</b><span class="chip blue">${GA.TRAITS[i.trait]}</span></div><p class="small muted">${esc(GA.INSPECTORS.find(x => x.name === i.name).note)}</p><p class="small">${i.bribed ? `<span class="good">Paid off for ${i.bribed} more weeks.</span>` : t ? `Investigating <b>${esc(GA.label(t))}</b>.` : 'Looking for a lead.'} <span class="muted">Skill ${i.skill}/5.</span></p></div>`; }).join('')}
      <h3>Evidence against the crew</h3>
      ${s.crew.filter(c => c.status !== 'gone').map(c => `<div class="gauge"><span>${esc(GA.label(c))}</span><div class="meter red"><i style="width:${Math.min(100, c.evidence * 100 / GA.level(s).warrant)}%"></i></div><span class="${c.evidence >= GA.level(s).warrant * 0.8 ? 'bad' : ''}">${c.evidence}</span></div>`).join('')}`;
  }
  function logView() {
    return `<h2>Log</h2><div class="log">${s.log.map(l => `<div class="${l.kind}"><b>W${l.w}</b>${esc(l.text)}</div>`).join('')}</div>`;
  }

  function wire(p) {
    const on = (sel, fn) => p.querySelectorAll(sel).forEach(el => { el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'click', () => fn(el)); });
    on('[data-plan]', el => planDialog(+el.dataset.plan));
    on('[data-cancel]', el => { GA.actCancel(s, +el.dataset.cancel); act(''); });
    on('[data-recon]', el => reconDialog(+el.dataset.recon));
    on('[data-alljobs]', () => { sel = -1; RD.select(-1); draw(); });
    on('[data-move]', el => act(GA.actMove(s, +el.dataset.move)));
    on('[data-bribe]', el => act(GA.actBribe(s, +el.dataset.bribe)));
    on('[data-sell]', el => confirmBox('Sell this business?', 'You get half of what you paid, in clean money.', 'Sell', () => act(GA.actSellFront(s, +el.dataset.sell))));
    on('[data-buyfront]', el => frontDialog(+el.dataset.buyfront));
    on('[data-task]', el => { const id = +el.dataset.task, v = el.value; if (v === 'recon') { const j = s.jobs.find(x => !x.locked && x.intel < 2); act(j ? GA.actTask(s, id, 'recon', j.id) : 'There is nothing to case.'); } else act(GA.actTask(s, id, v)); });
    on('[data-recontask]', el => act(GA.actTask(s, +el.dataset.recontask, 'recon', +el.value)));
    on('[data-unplan]', el => act(GA.actTask(s, +el.dataset.unplan, '')));
    on('[data-return]', el => act(GA.actTask(s, +el.dataset.return, 'return')));
    on('[data-bail]', el => act(GA.actBail(s, +el.dataset.bail)));
    on('[data-lawyer]', el => act(GA.actLawyer(s, el.dataset.lawyer === '1')));
    on('[data-gear]', el => act(GA.actGear(s, el.dataset.gear)));
    on('[data-recruit]', el => act(GA.actRecruit(s, +el.dataset.recruit)));
  }

  // ---------- Dialogs ----------
  let lastFocus = null;
  function modal(html, wireFn, cls = '') {
    lastFocus = document.activeElement;
    const m = $('modal'), c = m.querySelector('.card');
    c.className = 'card ' + cls; c.innerHTML = html;
    m.hidden = false;
    if (wireFn) wireFn(c);
    const f = c.querySelector('[data-autofocus]') || c.querySelector('button');
    if (f) f.focus();
  }
  function close() { $('modal').hidden = true; if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); }
  function confirmBox(title, text, yes, fn) {
    modal(`<h2 id="m-title">${esc(title)}</h2><p>${esc(text)}</p><div class="btns"><button class="btn ghost" data-no>Cancel</button><button class="btn primary" data-yes data-autofocus>${esc(yes)}</button></div>`, c => {
      c.querySelector('[data-no]').onclick = close;
      c.querySelector('[data-yes]').onclick = () => { close(); fn(); };
    });
  }

  function planDialog(jobId) {
    const job = s.jobs.find(j => j.id === jobId);
    if (!job) return;
    const t = GA.JOB[job.tpl], existing = s.plans.find(p => p.job === jobId);
    let team = existing ? existing.team.slice() : [];
    let app = existing ? existing.app : 'quiet';
    const elig = s.crew.filter(c => GA.free(c));
    if (!existing) {
      // Suggest the best free people for this job.
      const score = c => Object.keys(t.w).reduce((tot, k) => tot + GA.skillOf(s, c, k) * t.w[k], 0);
      team = elig.filter(c => !GA.busy(s, c)).sort((a, b) => score(b) - score(a)).slice(0, t.size[1]).map(c => c.id);
    }
    const render = c => {
      const mult = GA.APP[app].mult;
      const hot = {}; for (const k in t.w) hot[k] = 1;
      const members = team.map(id => s.crew.find(m => m.id === id));
      const p = GA.chance(s, job, members, app);
      const a = GA.APP[app];
      const heat = t.heat * a.heat;
      c.innerHTML = `
        <span class="kicker">Tier ${t.tier} · ${esc(dname(job.d))}</span>
        <h2 id="m-title">${esc(t.name)}</h2>
        <p>${esc(t.desc)}</p>
        <dl class="kv"><dt>Take</dt><dd>${money(job.pay)} before the crew’s 20% cut</dd><dt>Difficulty</dt><dd>${job.diff}</dd><dt>Patrols</dt><dd>${Math.round(s.districts[job.d].patrol)}</dd><dt>Intel</dt><dd>${job.intel} of 2</dd></dl>
        <h3 class="small muted">Approach</h3>
        <div class="approaches">${GA.APPROACHES.map(x => `<button class="opt" data-app="${x.id}" aria-pressed="${x.id === app}"><b>${x.name}</b><small>${x.desc}</small></button>`).join('')}</div>
        <h3 class="small muted">Crew (${t.size[0]}–${t.size[1]})</h3>
        <div class="picks">${elig.map(m => {
          const busy = GA.busy(s, m) && !team.includes(m.id) && !(existing && existing.team.includes(m.id));
          const other = s.plans.find(p => p.job !== jobId && p.team.includes(m.id));
          return `<button class="pick" data-m="${m.id}" aria-pressed="${team.includes(m.id)}"><span class="box">${team.includes(m.id) ? '✓' : ''}</span><span><b>${esc(GA.label(m))}</b> <span class="small muted">${other ? '· on another job' : m.task ? '· ' + GA.TASKS[m.task.kind].name.toLowerCase() : ''}${m.evidence >= 80 ? ' · <span class="bad">nearly wanted</span>' : ''}</span>${skillBars(m, hot)}</span></button>`;
        }).join('')}</div>
        <div class="odds"><span class="big ${p >= 0.6 ? 'good' : p >= 0.35 ? 'warn' : 'bad'}">${Math.round(p * 100)}%</span><span class="small muted">chance of success.<br>Heat ${heat >= 20 ? 'very high' : heat >= 10 ? 'high' : heat >= 5 ? 'moderate' : 'low'}${a.needIntel && job.intel < 1 ? '. <span class="bad">A con without intel rarely works.</span>' : ''}${Object.keys(mult).length ? '' : ''}</span></div>
        <div class="btns"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go ${team.length < t.size[0] || team.length > t.size[1] ? 'disabled' : ''}>Plan it</button></div>`;
      c.querySelectorAll('[data-app]').forEach(b => { b.onclick = () => { app = b.dataset.app; render(c); c.querySelector(`[data-app="${app}"]`).focus(); }; });
      c.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => {
        const id = +b.dataset.m;
        if (team.includes(id)) team = team.filter(x => x !== id);
        else if (team.length < t.size[1]) team.push(id);
        else toast(`This job takes at most ${t.size[1]} people.`, true);
        render(c); const nb = c.querySelector(`[data-m="${id}"]`); if (nb) nb.focus();
      }; });
      c.querySelector('[data-close]').onclick = close;
      c.querySelector('[data-go]').onclick = () => { const err = GA.actPlan(s, jobId, team, app); if (!err) close(); act(err); };
    };
    modal('', render);
  }
  function reconDialog(jobId) {
    const job = s.jobs.find(j => j.id === jobId);
    const elig = s.crew.filter(c => GA.free(c) && !GA.busy(s, c));
    if (!elig.length) { toast('Nobody is free to case it.', true); return; }
    modal(`<h2 id="m-title">Case the ${esc(GA.JOB[job.tpl].name.toLowerCase())}</h2><p>Someone watches the target for a week. Good stealth and planning make it more likely to work. Being noticed adds a little evidence.</p>
      <div class="opts">${elig.map(c => `<button class="opt" data-who="${c.id}"><b>${esc(GA.label(c))}</b><small>Stealth ${GA.skillOf(s, c, 'stealth')}, planning ${GA.skillOf(s, c, 'plan')}${c.task ? ' · currently: ' + GA.TASKS[c.task.kind].name.toLowerCase() : ''}</small></button>`).join('')}</div>
      <div class="btns"><button class="btn ghost" data-close>Cancel</button></div>`, c => {
      c.querySelector('[data-close]').onclick = close;
      c.querySelectorAll('[data-who]').forEach(b => { b.onclick = () => { close(); act(GA.actTask(s, +b.dataset.who, 'recon', jobId)); }; });
    });
  }
  function frontDialog(dId) {
    const d = s.districts[dId];
    modal(`<h2 id="m-title">Buy a business in ${esc(d.name)}</h2><p>Each week a business turns some of your dirty money into clean money. Clean money is paid first; anything paid in dirty money makes the business look suspicious from day one.</p>
      <div class="opts">${GA.FRONTS.map(f => `<button class="opt" data-front="${f.id}" ${s.clean + s.dirty < f.cost ? 'disabled' : ''}><b>${f.name} · ${money(f.cost)}</b><small>${f.desc} Launders up to ${money(f.cap)} a week, keeps ${Math.round(f.take * 100)}%.</small></button>`).join('')}</div>
      <div class="btns"><button class="btn ghost" data-close>Cancel</button></div>`, c => {
      c.querySelector('[data-close]').onclick = close;
      c.querySelectorAll('[data-front]').forEach(b => { b.onclick = () => { close(); act(GA.actBuyFront(s, dId, b.dataset.front)); }; });
    });
  }

  function endWeek() {
    const idle = s.crew.filter(c => GA.free(c) && !GA.busy(s, c)).length;
    const go = () => {
      const rep = GA.endWeek(s);
      save(); draw();
      if (!rep) return;
      reportDialog(rep);
    };
    if (!s.plans.length && idle === GA.active(s).filter(GA.free).length && s.week <= 2) confirmBox('End the week with nothing planned?', 'Nobody has a job or a task. Quiet weeks lower the heat, but they do not pay.', 'End week', go);
    else go();
  }
  function reportDialog(rep) {
    const lines = rep.lines.length ? rep.lines : [{ text: 'A quiet week.', kind: '' }];
    modal(`<span class="kicker">Week ${rep.week} report</span><h2 id="m-title">${s.over ? 'The end' : 'What happened'}</h2>
      <div class="report">${lines.map(l => `<div class="${l.kind}">${esc(l.text)}</div>`).join('')}</div>
      <div class="btns"><button class="btn primary" data-next data-autofocus>Continue</button></div>`, c => {
      c.querySelector('[data-next]').onclick = () => { close(); next(); };
    });
  }
  function next() {
    if (s.over) return endScreen();
    if (s.events.length) return eventDialog();
  }
  function eventDialog() {
    const ev = s.events[0], e = GA.EVT[ev.id];
    modal(`<span class="kicker">Week ${s.week}</span><h2 id="m-title">${esc(e.title)}</h2><p>${esc(GA.eventText(s, ev))}</p>
      <div class="opts">${e.opts.map((o, i) => `<button class="opt" data-o="${i}" ${o.cost && s.dirty + s.clean < o.cost ? 'disabled' : ''}><b>${esc(o.t)}</b></button>`).join('')}</div>`, c => {
      c.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => {
        const out = GA.resolveEvent(s, 0, +b.dataset.o);
        save(); draw();
        modal(`<h2 id="m-title">${esc(e.title)}</h2><p>${esc(out)}</p><div class="btns"><button class="btn primary" data-next data-autofocus>Continue</button></div>`, c2 => {
          c2.querySelector('[data-next]').onclick = () => { close(); next(); };
        });
      }; });
    });
  }
  function endScreen() {
    const o = s.over;
    const titles = { retired: ['You got away', `You walked away with ${money(s.clean)} of clean money in week ${o.week}. Somewhere warm, nobody knows your name.`], survived: ['Still free', `A year has passed and nobody has put you in a cell. You have ${money(s.clean)} of clean money: not the million, but you are still free.`], convicted: ['Convicted', `In week ${o.week} a jury found you guilty. The inspectors finally closed the case.`], nocrew: ['Alone', `By week ${o.week} everyone in the crew was gone or in custody. You cannot do this alone.`] };
    const [h, p] = titles[o.reason];
    localStorage.removeItem(SAVE);
    modal(`<span class="kicker">${o.win ? 'You win' : 'Game over'}</span><h2 id="m-title">${h}</h2><p>${esc(p)}</p>
      <dl class="kv"><dt>Jobs pulled</dt><dd>${s.stats.jobs} (${s.stats.ok} paid off)</dd><dt>Total takings</dt><dd>${money(s.rep)}</dd><dt>Laundered</dt><dd>${money(s.laundered)}</dd><dt>Arrests</dt><dd>${s.stats.arrests}</dd><dt>Difficulty</dt><dd>${GA.level(s).name}</dd><dt>City seed</dt><dd class="mono">${s.seed}</dd></dl>
      <div class="btns"><button class="btn primary" data-again data-autofocus>Play again</button></div>`, c => {
      c.querySelector('[data-again]').onclick = () => { close(); s = null; $('hud').hidden = true; $('title').hidden = false; $('b-continue').hidden = true; $('seed').value = ''; };
    });
  }
  function help() {
    modal(`<h2 id="m-title">How to play</h2><div class="help">
      <p>You run a small crew of robbers in a city that is getting tired of you. Every week you plan, then press <b>End week</b> and see what happened.</p>
      <h3>Jobs</h3><ul><li>Diamonds on the map are jobs; the number is the tier. Bigger jobs open up as your total takings grow.</li><li>Pick a crew and an approach. <b>Quiet</b> uses stealth and tech, <b>Loud</b> uses muscle and driving, a <b>Con</b> uses planning but needs intel.</li><li>Send someone to <b>case</b> a job first to gain intel and improve the odds.</li></ul>
      <h3>Money</h3><ul><li>Stolen money is <b>dirty</b>. The police can seize it in a raid.</li><li>Buy businesses to launder it into <b>clean</b> money. Reach ${money(GA.GOAL)} clean and you can retire and win.</li></ul>
      <h3>The police</h3><ul><li>Inspectors build <b>evidence</b> against each crew member. At 100 they get a warrant and raid your safehouse (120 on Easy, 90 on Hard).</li><li>Cover tracks, lie low, go into hiding, hire a lawyer, pay off patrols or move the safehouse to stay ahead.</li><li>Every job raises the <b>city alert</b>, which brings more patrols and more inspectors.</li><li>If you are convicted, the game is over.</li></ul>
      <h3>The year</h3><p>The game lasts ${GA.WEEKS} weeks. Retire rich, survive, or get caught. It saves in your browser after every move.</p>
      </div><div class="btns"><button class="btn primary" data-close data-autofocus>Got it</button></div>`, c => { c.querySelector('[data-close]').onclick = close; });
  }

  // ---------- Map input ----------
  function initMap() {
    const cv = $('map'), tip = $('tip');
    const pts = new Map();
    RD.init(cv);
    cv.addEventListener('mousemove', e => {
      if (!s || !$('modal').hidden || pts.size) return;
      const id = RD.pick(e.clientX, e.clientY);
      RD.hover(id);
      if (id < 0) { tip.hidden = true; return; }
      const d = s.districts[id], jobs = s.jobs.filter(j => j.d === id).length;
      tip.innerHTML = `<b>${esc(d.name)}</b>${esc(GA.DTYPES[d.type].name)} · ${jobs} job${jobs === 1 ? '' : 's'}<br>Patrols ${Math.round(d.patrol)} · Heat ${Math.round(d.heat)}${d.id === s.safehouse ? '<br>Your safehouse' : ''}${d.front ? '<br>Your ' + GA.FRONT[d.front.id].name.toLowerCase() : ''}`;
      tip.hidden = false;
      tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
    });
    cv.addEventListener('mouseleave', () => { tip.hidden = true; RD.hover(-1); });
    // Tap or click picks a district; drag pans; a pinch or the mouse wheel zooms.
    let moved = false, pinch = 0;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = false; pinch = 0; });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) RD.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dist / pinch);
        pinch = dist; moved = true; return;
      }
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      if (moved || Math.abs(dx) + Math.abs(dy) > 4) { moved = true; RD.panBy(dx, dy); tip.hidden = true; }
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) return;
      if (!moved && s) {
        const id = RD.pick(e.clientX, e.clientY);
        sel = id === sel ? -1 : id; RD.select(sel); tab = 'jobs';
        if (sel >= 0) setSheet(true);
        draw(); $('pane').scrollTop = 0;
      }
      pinch = 0;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = 0; });
    cv.addEventListener('wheel', e => { e.preventDefault(); RD.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('modal').hidden && !$('modal').querySelector('[data-next],[data-o],[data-again]')) close();
    });
  }

  // ---------- Start ----------
  function start(state) {
    s = state; sel = -1; tab = 'jobs';
    $('title').hidden = true; $('hud').hidden = false;
    RD.set(s); RD.select(-1);
    save(); draw();
    if (s.events && s.events.length) eventDialog();
  }
  function boot() {
    initMap();
    const saved = load();
    if (saved) $('b-continue').hidden = false;
    // A preview city behind the title card.
    const preview = GA.newGame(7);
    RD.set(preview);
    $('b-new').onclick = () => { const v = parseInt($('seed').value, 10); start(GA.newGame(Number.isFinite(v) ? v : 0, $('level').value)); if (s.week === 1) help(); };
    $('b-continue').onclick = () => { const v = load(); if (v) start(v); };
    $('b-how').onclick = help;
    G.getaway = { get state() { return s; }, save, draw, view: () => RD.view() };
  }
  boot();
})(window);

// Plays Getaway in a real browser on desktop and phone: title, help, planning, tasks, the map,
// businesses, weeks, events, saving and the end screen.
// Run: node tests/e2e.mjs
// Needs Playwright. Set PLAYWRIGHT to its entry file if it isn't installed here, and CHROME_PATH to use a local Chromium.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;
const SHOTS = path.join(root, 'tests/screenshots/');
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];
async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return page;
}
const st = page => page.evaluate(() => { const s = window.getaway.state; return s && { week: s.week, plans: s.plans.length, dirty: s.dirty, clean: s.clean, over: s.over, events: s.events.length, fronts: s.districts.filter(d => d.front).length, crew: s.crew.length }; });

// Clears whatever dialog is open: reports, events and their results.
async function clearDialogs(page) {
  for (let i = 0; i < 12; i++) {
    if (await page.locator('#modal').isHidden()) return;
    const again = page.locator('[data-again]');
    if (await again.count()) return 'over';
    const opt = page.locator('#modal [data-o]:not([disabled])');
    if (await opt.count()) { await opt.last().click(); continue; }
    const nxt = page.locator('#modal [data-next], #modal [data-close], #modal [data-yes]');
    if (await nxt.count()) { await nxt.first().click(); continue; }
    return;
  }
}

// ---------- Desktop ----------
{
  const page = await newPage({ width: 1440, height: 900 });
  await page.goto(base);
  ok(await page.locator('#title h1').textContent() === 'Getaway', 'title screen');
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '01-title.png' });
  await page.fill('#seed', '4242');
  await page.click('#b-new');
  ok(await page.locator('#modal h2').textContent() === 'How to play', 'help opens on the first game');
  await page.screenshot({ path: SHOTS + '02-help.png' });
  await page.click('#modal [data-close]');
  ok(await page.locator('#top .brand').isVisible(), 'HUD visible');
  ok((await page.evaluate(() => window.getaway.state.seed)) === 4242, 'seed used');
  ok(await page.locator('#pane .item').count() >= 5, 'jobs listed');
  await page.waitForTimeout(400);
  await page.screenshot({ path: SHOTS + '03-game.png' });

  // Plan the first open job.
  await page.locator('[data-plan]').first().click();
  ok(await page.locator('#modal .odds .big').isVisible(), 'plan dialog shows the odds');
  await page.click('#modal [data-app="loud"]');
  ok(await page.locator('#modal [data-app="loud"]').getAttribute('aria-pressed') === 'true', 'approach can be changed');
  await page.screenshot({ path: SHOTS + '04-plan.png' });
  await page.click('#modal [data-go]');
  ok((await st(page)).plans === 1, 'job planned');

  // A crew task.
  await page.click('[data-tab="crew"]');
  const sel = page.locator('select[data-task]').first();
  await sel.selectOption('cover');
  ok(await page.evaluate(() => window.getaway.state.crew.some(c => c.task && c.task.kind === 'cover')), 'task set from the crew panel');
  await page.screenshot({ path: SHOTS + '05-crew.png' });

  // Pick a district on the map and buy a business there.
  const pt = await page.evaluate(() => { const s = window.getaway.state; const d = s.districts.find(x => !x.station); return { id: d.id, xy: window.GA.render.toScreen(d.c[0], d.c[1] + 40) }; });
  await page.mouse.click(pt.xy[0], pt.xy[1]);
  const picked = await page.evaluate(() => document.querySelector('[data-buyfront], [data-sell]') ? +(document.querySelector('[data-buyfront]') || document.querySelector('[data-sell]')).dataset[document.querySelector('[data-buyfront]') ? 'buyfront' : 'sell'] : -1);
  ok(picked >= 0, 'clicking the map opens a district');
  await page.screenshot({ path: SHOTS + '06-district.png' });
  await page.click('[data-buyfront]');
  await page.click('#modal [data-front="laundromat"]');
  ok((await st(page)).fronts === 1, 'bought a business');

  for (const t of ['money', 'police', 'log']) {
    await page.click(`[data-tab="${t}"]`);
    ok(await page.locator('#pane h2').isVisible(), `${t} panel renders`);
    await page.screenshot({ path: SHOTS + `07-${t}.png` });
  }

  // Play twelve weeks.
  let over = false;
  for (let w = 0; w < 12 && !over; w++) {
    await page.click('[data-tab="jobs"]');
    const plan = page.locator('[data-plan]');
    if (await plan.count()) {
      await plan.first().click();
      const go = page.locator('#modal [data-go]:not([disabled])');
      if (await go.count()) await go.click(); else await page.click('#modal [data-close]');
    }
    const before = (await st(page)).week;
    await page.click('#b-end');
    if (await page.locator('#modal [data-yes]').count()) await page.click('#modal [data-yes]');
    if (w === 0) await page.screenshot({ path: SHOTS + '08-report.png' });
    over = (await clearDialogs(page)) === 'over';
    const after = await st(page);
    ok(over || after.week === before + 1, `week ${before} resolved`);
  }
  // Saving
  const wk = (await st(page)).week;
  await page.reload();
  if (!over) {
    ok(await page.locator('#b-continue').isVisible(), 'continue button after reload');
    await page.click('#b-continue');
    await clearDialogs(page);
    ok((await st(page)).week === wk, 'saved game restored');
  }
  // The end screen: force a retirement.
  await page.evaluate(() => { const s = window.getaway.state; if (s) { s.clean = 1200000; window.getaway.draw(); } });
  const canRetire = await page.evaluate(() => window.getaway.state && window.GA.canRetire(window.getaway.state));
  ok(!canRetire || await page.locator('#b-retire').count() === 1, 'retire button appears with a clean million');
  if (canRetire) {
    await page.click('#b-retire');
    await page.click('#modal [data-yes]');
    ok(await page.locator('#modal [data-again]').isVisible(), 'retiring shows the end screen');
    await page.screenshot({ path: SHOTS + '09-end.png' });
    await page.click('#modal [data-again]');
    ok(await page.locator('#title').isVisible(), 'back to the title');
  }
  await page.context().close();
}

// ---------- Difficulty ----------
{
  const page = await newPage({ width: 1280, height: 800 });
  await page.goto(base);
  await page.selectOption('#level', 'hard');
  await page.click('#b-new');
  ok((await page.evaluate(() => window.getaway.state.level)) === 'hard', 'difficulty used');
  ok((await page.evaluate(() => window.getaway.state.dirty)) === 14000, 'hard starts with less money');
  await page.context().close();
}

// ---------- Phone ----------
{
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(base);
  await page.click('#b-new');
  await page.click('#modal [data-close]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '10-phone.png' });
  const box = await page.locator('#panel').boundingBox();
  ok(box && box.y > 400, 'panel is a bottom sheet on phones');
  const topW = await page.evaluate(() => document.getElementById('top').scrollWidth <= innerWidth + 1);
  ok(topW, 'top bar fits on a phone');
  // The map starts zoomed in, can be dragged, and the sheet folds away.
  const k0 = await page.evaluate(() => window.getaway.view());
  const drag = async dx => { await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(200 + dx, 290, { steps: 5 }); await page.mouse.up(); return page.evaluate(() => window.getaway.view()); };
  const k1 = await drag(-80), k2 = await drag(160);
  ok(k1.x !== k0.x || k2.x !== k1.x, 'phone: the map can be dragged');
  ok(k0.k > 0.45, 'phone: the map starts zoomed in');
  await page.click('#b-sheet');
  await page.waitForTimeout(200);
  const folded = await page.locator('#panel').boundingBox();
  ok(folded && folded.height < 80, 'phone: the panel folds away');
  await page.screenshot({ path: SHOTS + '10b-phone-folded.png' });
  await page.click('#b-sheet');
  await page.locator('[data-plan]').first().click();
  await page.screenshot({ path: SHOTS + '11-phone-plan.png' });
  const go = page.locator('#modal [data-go]:not([disabled])');
  if (await go.count()) await go.click(); else await page.click('#modal [data-close]');
  await page.click('#b-end');
  if (await page.locator('#modal [data-yes]').count()) await page.click('#modal [data-yes]');
  await page.screenshot({ path: SHOTS + '12-phone-report.png' });
  await clearDialogs(page);
  ok((await st(page)).week === 2, 'phone: a week passes');
  await page.context().close();
}

ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close();
server.close();
console.log(fails ? `${fails} failures` : 'all checks passed');
process.exit(fails ? 1 : 0);

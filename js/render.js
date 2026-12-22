// Getaway: the night map. Districts, streets, the river, heat, patrols, jobs, the safehouse and businesses.
(function (G) {
  'use strict';
  const GA = G.GA;
  const R = GA.render = {};
  let cv, ctx, s, view = { k: 1, x: 0, y: 0 }, hover = -1, sel = -1, base = null, dpr = 1, t0 = performance.now();

  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    addEventListener('resize', R.resize);
    R.resize();
    requestAnimationFrame(loop);
  };
  R.set = function (state) { s = state; base = null; R.fit(); };
  R.select = id => { sel = id; };
  R.hover = id => { hover = id; };
  // The default view fits the whole city beside the panel. On phones it zooms in a little and
  // centres on the safehouse; the player can then drag and pinch.
  let fitK = 1;
  R.fit = function (keep) {
    if (!cv) return;
    const W = cv.clientWidth, H = cv.clientHeight, narrow = W <= 860;
    const panel = document.getElementById('panel');
    const hud = !document.getElementById('hud').hidden;
    const side = !narrow && hud ? 400 : 0, top = hud ? 56 : 0;
    const bottom = narrow ? (hud && panel ? panel.getBoundingClientRect().height : Math.min(H * 0.42, 340)) : 10;
    const aw = W - side - 24, ah = Math.max(120, H - top - bottom - 16);
    const contain = Math.max(0.2, Math.min(aw / GA.W, ah / GA.H));
    fitK = contain;
    R.area = { x: 12, y: top + 8, w: aw, h: ah };
    if (keep) { clampView(); base = null; return; }
    view.k = narrow ? Math.min(ah / GA.H, contain * 1.9) : contain;
    const focus = narrow && s ? s.districts[s.safehouse].c : [GA.W / 2, GA.H / 2];
    view.x = 12 + aw / 2 - focus[0] * view.k;
    view.y = top + 8 + ah / 2 - focus[1] * view.k;
    clampView();
    base = null;
  };
  function clampView() {
    const a = R.area; if (!a) return;
    view.k = Math.max(fitK, Math.min(fitK * 4, view.k));
    const mw = GA.W * view.k, mh = GA.H * view.k;
    view.x = mw <= a.w ? a.x + (a.w - mw) / 2 : Math.min(a.x, Math.max(a.x + a.w - mw, view.x));
    view.y = mh <= a.h ? a.y + (a.h - mh) / 2 : Math.min(a.y, Math.max(a.y + a.h - mh, view.y));
  }
  R.view = () => ({ x: view.x, y: view.y, k: view.k });
  R.panBy = (dx, dy) => { view.x += dx; view.y += dy; clampView(); base = null; };
  R.zoomAt = (px, py, f) => {
    const [wx, wy] = R.toWorld(px, py);
    view.k *= f; clampView();
    view.x = px - wx * view.k; view.y = py - wy * view.k; clampView(); base = null;
  };
  R.resize = function () {
    if (!cv) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
    R.fit(true);
  };
  R.toWorld = (px, py) => [(px - view.x) / view.k, (py - view.y) / view.k];
  R.toScreen = (x, y) => [view.x + x * view.k, view.y + y * view.k];
  R.pick = function (px, py) {
    if (!s) return -1;
    const p = R.toWorld(px, py);
    if (p[0] < 0 || p[1] < 0 || p[0] > GA.W || p[1] > GA.H) return -1;
    const d = s.districts.find(d => GA.inPoly(p, d.poly));
    return d ? d.id : -1;
  };

  function path(poly) { ctx.beginPath(); poly.forEach((v, i) => i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])); ctx.closePath(); }

  // The static layer: districts, streets and the river. Redrawn only when the view changes.
  function drawBase() {
    base = document.createElement('canvas');
    base.width = cv.width; base.height = cv.height;
    const c = ctx; ctx = base.getContext('2d');
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    ctx.fillStyle = '#0b0f17'; ctx.fillRect(-50, -50, GA.W + 100, GA.H + 100);
    for (const d of s.districts) {
      path(d.poly); ctx.fillStyle = GA.DTYPES[d.type].fill; ctx.fill();
      // Street grid, clipped to the district.
      ctx.save(); path(d.poly); ctx.clip();
      ctx.translate(d.c[0], d.c[1]); ctx.rotate(d.street);
      const gap = d.type === 'suburbs' ? 26 : d.type === 'financial' || d.type === 'oldtown' ? 15 : d.type === 'industrial' || d.type === 'docks' || d.type === 'airport' ? 34 : 20;
      ctx.strokeStyle = 'rgba(255, 196, 120, 0.10)'; ctx.lineWidth = 1.1 / view.k * 0.9 + 0.5;
      ctx.beginPath();
      for (let x = -260; x <= 260; x += gap) { ctx.moveTo(x, -260); ctx.lineTo(x, 260); }
      for (let y = -260; y <= 260; y += gap * (d.type === 'oldtown' ? 0.8 : 1.3)) { ctx.moveTo(-260, y); ctx.lineTo(260, y); }
      ctx.stroke();
      // Lit windows.
      ctx.fillStyle = 'rgba(255, 210, 140, 0.16)';
      for (let i = 0; i < 26; i++) {
        const a = Math.sin(d.id * 97 + i * 13.7) * 220, b = Math.cos(d.id * 31 + i * 7.3) * 220;
        ctx.fillRect(a, b, 2.2, 2.2);
      }
      ctx.restore();
    }
    // River.
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const river = () => { ctx.beginPath(); s.river.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); };
    river(); ctx.strokeStyle = '#0a1a2a'; ctx.lineWidth = 30; ctx.stroke();
    river(); ctx.strokeStyle = '#0f2740'; ctx.lineWidth = 22; ctx.stroke();
    river(); ctx.strokeStyle = 'rgba(120, 170, 220, 0.12)'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]); ctx.stroke(); ctx.setLineDash([]);
    // Bridges every few segments.
    ctx.strokeStyle = 'rgba(220, 200, 160, 0.35)'; ctx.lineWidth = 4;
    for (let i = 2; i < s.river.length - 1; i += 4) {
      const [x, y] = s.river[i];
      ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x, y + 18); ctx.stroke();
    }
    // District borders.
    for (const d of s.districts) { path(d.poly); ctx.strokeStyle = 'rgba(160, 175, 210, 0.28)'; ctx.lineWidth = 1.4; ctx.stroke(); }
    // Fade the city's rectangular edge into the night instead of ending on a hard line.
    ctx.globalCompositeOperation = 'destination-out';
    const f = 70, edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(0, 0, 0, 1)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, f, 0, -60, -60, f + 60, GA.H + 120);
    edge(GA.W, 0, GA.W - f, 0, GA.W - f, -60, f + 60, GA.H + 120);
    edge(0, 0, 0, f, -60, -60, GA.W + 120, f + 60);
    edge(0, GA.H, 0, GA.H - f, -60, GA.H - f, GA.W + 120, f + 60);
    ctx.globalCompositeOperation = 'source-over';
    ctx = c;
  }

  const ICON = {
    house: (x, y, r) => { ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x + r * 0.7, y + r * 0.8); ctx.lineTo(x - r * 0.7, y + r * 0.8); ctx.lineTo(x - r * 0.7, y); ctx.closePath(); },
    star: (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); },
    diamond: (x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); },
  };

  function loop(now) {
    requestAnimationFrame(loop);
    if (!s || !cv.width) return;
    if (!base || base.width !== cv.width) drawBase();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    const tt = (now - t0) / 1000;
    const inv = 1 / view.k;
    // Heat glow.
    for (const d of s.districts) if (d.heat > 2) {
      ctx.save(); path(d.poly); ctx.clip();
      const g = ctx.createRadialGradient(d.c[0], d.c[1], 4, d.c[0], d.c[1], 120);
      g.addColorStop(0, `rgba(255, 70, 50, ${Math.min(0.55, d.heat / 140)})`); g.addColorStop(1, 'rgba(255, 70, 50, 0)');
      ctx.fillStyle = g; ctx.fillRect(d.c[0] - 130, d.c[1] - 130, 260, 260);
      ctx.restore();
    }
    // Hover and selection.
    for (const id of [hover, sel]) if (id >= 0 && s.districts[id]) {
      path(s.districts[id].poly);
      ctx.fillStyle = id === sel ? 'rgba(255, 200, 90, 0.10)' : 'rgba(255, 255, 255, 0.05)'; ctx.fill();
      ctx.strokeStyle = id === sel ? '#ffc35a' : 'rgba(255,255,255,0.45)'; ctx.lineWidth = (id === sel ? 2.4 : 1.4) * inv; ctx.stroke();
    }
    // Patrol cars: blue and red dots circling each district's centre.
    for (const d of s.districts) {
      const n = Math.round(d.patrol / 22);
      for (let i = 0; i < n; i++) {
        const a = tt * (0.25 + (i % 3) * 0.08) * (i % 2 ? 1 : -1) + i * 2.1 + d.id;
        const rr = 26 + (i * 9) % 30;
        const x = d.c[0] + Math.cos(a) * rr, y = d.c[1] + Math.sin(a) * rr * 0.7;
        const on = Math.sin(tt * 6 + i * 1.7 + d.id) > 0;
        ctx.fillStyle = on ? '#4aa3ff' : '#ff4b4b';
        ctx.beginPath(); ctx.arc(x, y, 2.6 * Math.max(1, inv * 0.8), 0, 7); ctx.fill();
      }
    }
    // Labels and markers.
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    const fs = (view.k < 0.6 ? 10 : 12.5) * inv;
    // Labels: the selected, hovered and safehouse districts first, then skip any that would overlap.
    const boxes = [];
    const order = s.districts.slice().sort((a, b) => (b.id === sel) - (a.id === sel) || (b.id === hover) - (a.id === hover) || (b.id === s.safehouse) - (a.id === s.safehouse));
    ctx.font = `650 ${fs}px ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif`;
    for (const d of order) {
      const [x, y] = d.c, label = d.name.toUpperCase(), w = ctx.measureText(label).width + 6 * inv, h = fs * 1.25;
      const box = [x - w / 2, y - 22 * inv - h / 2, x + w / 2, y - 22 * inv + h / 2];
      if (boxes.some(b => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue;
      boxes.push(box);
      ctx.lineWidth = 3.5 * inv; ctx.strokeStyle = 'rgba(5, 8, 14, 0.9)'; ctx.strokeText(label, x, y - 22 * inv);
      ctx.fillStyle = d.id === sel ? '#ffc35a' : 'rgba(225, 230, 240, 0.86)'; ctx.fillText(label, x, y - 22 * inv);
    }
    for (const d of s.districts) {
      const [x, y] = d.c;
      let ox = -((d.id === s.safehouse) + !!d.front + d.station - 1) * 10 * inv;
      const r = 7 * Math.max(1, inv * 0.9);
      if (d.id === s.safehouse) { ICON.house(x + ox, y, r); ctx.fillStyle = '#ffc35a'; ctx.fill(); ox += 20 * inv; }
      if (d.front) { ctx.beginPath(); ctx.arc(x + ox, y, r * 0.9, 0, 7); ctx.fillStyle = '#3fbf7f'; ctx.fill(); ctx.fillStyle = '#062014'; ctx.font = `700 ${r * 1.3}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText('$', x + ox, y + 0.5); ox += 20 * inv; }
      if (d.station) { ICON.star(x + ox, y, r); ctx.fillStyle = '#4aa3ff'; ctx.fill(); }
    }
    // Jobs.
    const planned = new Set(s.plans.map(p => p.job));
    const byD = {};
    for (const j of s.jobs) (byD[j.d] ||= []).push(j);
    for (const id in byD) {
      const d = s.districts[id];
      byD[id].forEach((j, i) => {
        const t = GA.JOB[j.tpl];
        const x = d.c[0] - (byD[id].length - 1) * 9 * inv + i * 18 * inv, y = d.c[1] + 22 * inv;
        const r = 7.5 * Math.max(1, inv * 0.9);
        ICON.diamond(x, y, r);
        ctx.fillStyle = j.locked ? 'rgba(120, 125, 140, 0.55)' : planned.has(j.id) ? '#ffc35a' : '#e8e2d0';
        ctx.fill();
        if (planned.has(j.id)) { ctx.lineWidth = 2 * inv; ctx.strokeStyle = '#ffc35a'; ctx.beginPath(); ctx.arc(x, y, r + 4 * inv + Math.sin(tt * 4) * 1.5 * inv, 0, 7); ctx.stroke(); }
        ctx.fillStyle = '#10131a'; ctx.font = `800 ${r * 1.15}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillText(String(t.tier), x, y + 0.5);
      });
    }
  }
})(window);

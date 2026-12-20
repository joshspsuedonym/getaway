// Getaway: seeded random numbers and city generation (districts as Voronoi cells, a river and bridges).
(function (G) {
  'use strict';
  const GA = G.GA;
  GA.W = 1000; GA.H = 680;

  // Mulberry32: small, fast and good enough for a game. get/set let the save file carry the state.
  GA.rng = function (seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.get = () => a; f.set = v => { a = v >>> 0; };
    return f;
  };
  GA.pick = (R, list) => list[Math.floor(R() * list.length)];
  GA.shuffle = (R, list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Clip a convex polygon by the half-plane closer to p than to q.
  function clip(poly, p, q) {
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[0] - p[0], ny = q[1] - p[1];
    const side = v => (v[0] - mx) * nx + (v[1] - my) * ny; // <= 0 keeps the point
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
      if (sa <= 0) out.push(a);
      if ((sa <= 0) !== (sb <= 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function cells(seeds, W, H) {
    return seeds.map((p, i) => {
      let poly = [[0, 0], [W, 0], [W, H], [0, H]];
      seeds.forEach((q, j) => { if (j !== i) poly = clip(poly, p, q); });
      return poly;
    });
  }
  function centroid(poly) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length], f = x0 * y1 - x1 * y0;
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
    }
    a *= 0.5;
    return Math.abs(a) < 1e-6 ? poly[0] : [cx / (6 * a), cy / (6 * a)];
  }
  GA.inPoly = (pt, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  // Two cells are neighbours if they share an edge (two nearly equal vertices).
  function neighbours(polys) {
    const near = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
    return polys.map((p, i) => polys.map((q, j) => j).filter(j => j !== i && p.filter(v => polys[j].some(w => near(v, w))).length >= 2));
  }

  GA.makeCity = function (R, n = 20) {
    const W = GA.W, H = GA.H, pad = 40;
    let seeds = [];
    while (seeds.length < n) {
      const p = [pad + R() * (W - 2 * pad), pad + R() * (H - 2 * pad)];
      if (seeds.every(q => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 > 90 ** 2)) seeds.push(p);
    }
    for (let k = 0; k < 3; k++) seeds = cells(seeds, W, H).map(centroid); // Lloyd relaxation: rounder cells
    const polys = cells(seeds, W, H);
    const adj = neighbours(polys);
    // The financial core goes near the middle, the docks and the airport at the edges.
    const mid = [W / 2, H / 2];
    const byCentre = seeds.map((p, i) => [i, Math.hypot(p[0] - mid[0], p[1] - mid[1])]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    const type = new Array(n);
    let pool = GA.shuffle(R, GA.DTYPE_MIX);
    pool.splice(pool.indexOf('financial'), 1); pool.splice(pool.indexOf('financial'), 1);
    pool.splice(pool.indexOf('airport'), 1);
    type[byCentre[0]] = 'financial'; type[byCentre[1]] = 'financial';
    type[byCentre[n - 1]] = 'airport';
    // Docks hug the river mouth (the left edge); fill the rest from the pool.
    const leftmost = seeds.map((p, i) => [i, p[0]]).sort((a, b) => a[1] - b[1]).map(x => x[0]).filter(i => !type[i]);
    type[leftmost[0]] = 'docks';
    pool.splice(pool.indexOf('docks'), 1);
    for (let i = 0; i < n; i++) if (!type[i]) type[i] = pool.length ? pool.pop() : GA.pick(R, ['market', 'suburbs', 'industrial', 'oldtown']);
    const names = GA.shuffle(R, GA.DISTRICT_NAMES);
    const districts = seeds.map((c, i) => {
      const T = GA.DTYPES[type[i]];
      return {
        id: i, name: names[i], type: type[i], poly: polys[i].map(v => [Math.round(v[0] * 10) / 10, Math.round(v[1] * 10) / 10]), c: [Math.round(c[0]), Math.round(c[1])],
        adj: adj[i], wealth: T.wealth, base: 15 + T.patrol * 12, patrol: 15 + T.patrol * 12, heat: 0, bribed: 0, front: null, rival: 0, station: false,
        street: R() * Math.PI, // street grid angle for drawing
      };
    });
    // Police stations: in the two highest-patrol districts.
    districts.slice().sort((a, b) => b.base - a.base).slice(0, 2).forEach(d => { d.station = true; d.base += 10; d.patrol += 10; });
    // A river from the left edge winding to the right.
    const river = [];
    let y = H * (0.35 + R() * 0.3);
    for (let x = -20; x <= W + 20; x += 50) { river.push([x, Math.round(y)]); y = Math.max(120, Math.min(H - 120, y + (R() - 0.5) * 70)); }
    return { districts, river };
  };
})(typeof window !== 'undefined' ? window : globalThis);

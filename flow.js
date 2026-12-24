/* Follows the pipes on an extracted page: what is in each one, which way it flows, and how each valve normally stands. */
(function (root) {
  const hyp = Math.hypot, med = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0;
  /* Service codes printed in the line numbers. The letter S at the end of a code means sour (it can hold H2S). */
  const MEDIA = {
    gas: ['Process gas', '#e8a200', 'Gas from the wells or the process'], multi: ['Production fluid (multiphase)', '#b08968', 'Oil, gas and water together, straight from the wells'], crude: ['Crude oil', '#7b3f00', 'Oil after the gas and most water are taken out'],
    cond: ['Condensate', '#c66a1b', 'Light liquid that drops out of the gas'], fuel: ['Fuel gas', '#f0c419', 'Clean gas for turbines, purging and heating'], flare: ['Flare', '#d6249f', 'Gas on its way to be burned off safely'], vent: ['Vent', '#f29ad0', 'Gas released to a safe place'],
    closed: ['Closed drain', '#7a4fc9', 'Liquid drained under pressure to a closed vessel'], open: ['Open drain', '#b79ae8', 'Spills, rain and drip trays'], prodw: ['Produced water', '#2c7fb8', 'Water that came up with the oil and gas'],
    cool: ['Cooling medium', '#19b5c9', 'Circulates to take heat away'], heat: ['Heating medium', '#e4572e', 'Circulates to bring heat in'], sea: ['Seawater', '#1f5fbf', 'Lifted from the sea for cooling and washing'], fire: ['Firewater', '#b3123b', 'Kept ready for fire fighting'], fresh: ['Fresh water', '#5aa9e6', 'Utility, hot and drinking water'],
    waste: ['Sewage and grey water', '#7d7f4a', 'Waste water from the living quarters'], air: ['Air', '#7f9aa8', 'Instrument and utility air'], inert: ['Inert gas (nitrogen)', '#4d5d66', 'Does not burn, used for purging and blanketing'],
    glycol: ['Glycol', '#2aa58a', 'Takes water out of the gas'], meth: ['Methanol', '#9acb3f', 'Stops ice-like plugs (hydrates) forming'], chem: ['Chemicals', '#6b8e23', 'Inhibitors and other injected chemicals'], diesel: ['Diesel', '#a8763e', 'Fuel for engines and generators'], lube: ['Lube and seal oil', '#c9a45c', 'Oil for bearings and seals'], hyd: ['Hydraulic oil', '#8c1d8f', 'Pressurised oil that moves valves'],
    other: ['Other', '#5b6fd8', 'This code is not in the tool\'s list']
  };
  const CODE = { GP: 'gas', GPS: 'gas', GF: 'fuel', GFS: 'fuel', GI: 'inert', FH: 'flare', FHS: 'flare', FL: 'flare', FLS: 'flare', FY: 'vent', FYS: 'vent', PH: 'multi', PHS: 'multi', PT: 'multi', PTS: 'multi', OC: 'crude', OCS: 'crude', CP: 'cond', CPS: 'cond', DP: 'closed', DPS: 'closed', DO: 'open', DOS: 'open', WO: 'prodw', WOS: 'prodw', WC: 'cool', WG: 'cool', FM: 'heat', WS: 'sea', WF: 'fire', WU: 'fresh', WH: 'fresh', WP: 'fresh', WW: 'waste', SS: 'waste', AI: 'air', AU: 'air', GL: 'glycol', GLS: 'glycol', CM: 'meth', CG: 'chem', CZ: 'chem', CI: 'chem', CD: 'chem', CF: 'chem', CH: 'chem', CY: 'chem', CB: 'chem', AA: 'chem', OD: 'diesel', OL: 'lube', OS: 'lube', OH: 'hyd' };
  const LINE = /(?:^|[-\s])\d[\d .\/]*["”]?\s?-\s?([A-Z]{2,3})\s?-\s?(\d{3,7})(?:-(\d{3,4}))?/, DWGNO = /^[A-Z]{3,5}-\d{2,3}-\d{4,6}-\d{3,5}$/;

  function read(pg, seeds = []) { // seeds: {x, y, md} set by hand on a pipe
    const R = root.Reader, labels = pg.text.map(t => ({ t, m: t.s.match(LINE) })).filter(l => l.m && !/^\d+-[A-Z]{3}-\d{4}$/.test(l.t.s));
    const u = Math.min(med(labels.map(l => l.t.h)) || R.median(pg.text.map(t => t.h)) || 3.5, pg.w / 280);
    const seg = R.clean({ text: pg.text, seg: pg.seg.concat(pg.red.filter(s => s[6] && !s[4])) }, u), len = s => hyp(s[0] - s[2], s[1] - s[3]);
    // the usual pipe weight; leaders, signals and dimension lines are thinner or dashed
    const W0 = med(seg.filter(s => s[6] && !s[8] && len(s) > u * 6).map(s => s[6])) || .36, thin = s => s[6] && s[6] < W0 * .92;
    const solid = seg.filter(s => (!s[8] || s[6] > W0 * 1.8) && !thin(s)); // thick dashes are pipes shown for reference

    // ---- straight runs: pieces that lie on one line and touch
    const rows = [new Map(), new Map()];
    for (const s of solid) { if (s[4]) continue; const dx = Math.abs(s[0] - s[2]), dy = Math.abs(s[1] - s[3]), l = hyp(dx, dy); if (l < u * .8) continue; const v = dx < l * .01 ? 1 : dy < l * .01 ? 0 : -1; if (v < 0) continue; const c = v ? (s[0] + s[2]) / 2 : (s[1] + s[3]) / 2, k = Math.round(c / .4), a = v ? Math.min(s[1], s[3]) : Math.min(s[0], s[2]); const m = rows[v]; (m.get(k) ?? m.set(k, []).get(k)).push({ v, c, a, b: a + l, w: s[6] || 0 }); }
    let runs = []; for (const m of rows) for (const k of [...m.keys()].sort((a, b) => a - b)) { const L = m.get(k).concat((m.get(k + 1) || []).filter(q => Math.abs(q.c - m.get(k)[0].c) < .3 && !q.x)).filter(q => !q.x).sort((p, q) => p.a - q.a); let p = null; for (const q of L) { q.x = 1; if (p && q.a <= p.b + .25) { p.b = Math.max(p.b, q.b); p.w = Math.max(p.w, q.w); } else { p = { v: q.v, c: q.c, a: q.a, b: q.b, w: q.w }; runs.push(p); } } }
    runs = runs.filter(r => r.b - r.a > u * 1.9 && r.b - r.a < (r.v ? pg.h : pg.w) * .9); runs.forEach((r, i) => { r.i = i; r.l = r.b - r.a; r.J = []; });
    const P = (r, e) => r.v ? [r.c, e ? r.b : r.a] : [e ? r.b : r.a, r.c];
    // the border and title block: lines that reach the widest frame
    const G = new R.Grid(u * 5); for (const r of runs) for (let k = r.a; k < r.b + u * 5; k += u * 5) { const q = Math.min(k, r.b); G.add(r.v ? r.c : q, r.v ? q : r.c, r); }
    const near = (x, y, d) => { const o = new Set(); for (const r of G.near(x, y, d + u * 2.6)) { const off = Math.abs((r.v ? x : y) - r.c), al = r.v ? y : x; if (off <= d && al > r.a - d && al < r.b + d) o.add(r); } return [...o]; };

    // ---- small shapes: everything short that hangs together
    const isRun = s => { const l = len(s); return !s[4] && l > u * 1.9 && (Math.abs(s[0] - s[2]) < l * .01 || Math.abs(s[1] - s[3]) < l * .01); };
    const dup = new Set(), key = (x, y) => Math.round(x * 5) + ',' + Math.round(y * 5), small = solid.filter(s => { if (isRun(s) || len(s) < u * .03) return false; const a = key(s[0], s[1]), b = key(s[2], s[3]), k = a < b ? a + b : b + a; return dup.has(k) ? false : dup.add(k); }), g = new R.Grid(u * .25), id = new Map(), comps = []; small.forEach(s => { g.add(s[0], s[1], s); g.add(s[2], s[3], s); });
    const tiny = small.filter(s => len(s) < u * 4.5);
    for (const s0 of tiny) { if (id.has(s0)) continue; const c = { S: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, r: [] }, q = [s0]; id.set(s0, c); while (q.length) { const s = q.pop(); c.S.push(s); c.x0 = Math.min(c.x0, s[0], s[2]); c.x1 = Math.max(c.x1, s[0], s[2]); c.y0 = Math.min(c.y0, s[1], s[3]); c.y1 = Math.max(c.y1, s[1], s[3]); for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) for (const n of g.near(x, y, u * .25)) if (!id.has(n) && len(n) < u * 4.5 && (hyp(n[0] - x, n[1] - y) < u * .22 || hyp(n[2] - x, n[3] - y) < u * .22)) { id.set(n, c); q.push(n); } } c.W = c.x1 - c.x0; c.H = c.y1 - c.y0; c.cx = (c.x0 + c.x1) / 2; c.cy = (c.y0 + c.y1) / 2; comps.push(c); }
    const cg = new R.Grid(u * 4); for (const c of comps) cg.add(c.cx, c.cy, c);
    const bubble = c => Math.min(c.W, c.H) > u * 4 && Math.max(c.W, c.H) < u * 14 && Math.abs(c.W - c.H) < Math.max(c.W, c.H) * .3 && c.S.filter(s => s[4]).length >= 4 && (R0 => c.S.filter(s => s[4] && Math.abs(hyp((s[0] + s[2]) / 2 - c.cx, (s[1] + s[3]) / 2 - c.cy) - R0) < R0 * .3).length > c.S.length * .5)(Math.max(c.W, c.H) / 2);

    // ---- outlines of vessels and boxes: closed loops, or lines that meet a long slanting line
    const ends = new R.Grid(u); runs.forEach(r => { for (const e of [0, 1]) { const [x, y] = P(r, e); ends.add(x, y, { r, e, x, y }); } });
    const long = solid.filter(s => !s[4] && !isRun(s) && len(s) >= u * 1.5), slant = [];
    for (const s of long) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) for (const q of ends.near(x, y, u * .3)) if (hyp(q.x - x, q.y - y) < u * .3) slant.push([q, s]);
    for (const [q, s] of slant) if (len(s) > u * 5.5 && q.r.w > 0 && Math.abs((s[6] || 0) - q.r.w) < .05 && near(q.x, q.y, u * .3).length < 2) q.r.eq = 1;
    { const tips = new Map(); for (const [q, s] of slant) if (s[6] && !s[7]) { const at = q.r.v ? 0 : 1, far = hyp(s[0] - q.x, s[1] - q.y) > hyp(s[2] - q.x, s[3] - q.y) ? s[at] : s[at + 2], o = tips.get(q.r) ?? tips.set(q.r, [new Set(), new Set()]).get(q.r); o[q.e].add(Math.sign(far - q.r.c)); } for (const [r, [a, b]] of tips) if (a.size === 1 && b.size === 1 && [...a][0] === [...b][0] && r.l < u * 14) r.eq = r.loop = 1; } // the bow shapes round tie-in numbers: one slanting side at each end, both on the same side
    const corner = (r, e) => { const [x, y] = P(r, e); return ends.near(x, y, u * .3).filter(q => q.r !== r && hyp(q.x - x, q.y - y) < u * .3); };
    for (const r of runs) { // walk the corners
      let c = r, e = 1, n = 0; const seen = [r]; while (n++ < 12) { const k = corner(c, e); if (k.length !== 1) break; c = k[0].r; e = 1 - k[0].e; if (c === r) { if (seen.length > 2) for (const q of seen) q.eq = q.loop = 1; break; } seen.push(c); } }
    for (let n = 0; n < 6; n++) for (const r of runs) if (r.eq && !r.loop) for (const e of [0, 1]) { const k = corner(r, e); if (k.length === 1 && Math.abs(k[0].r.w - r.w) < .05) k[0].r.eq = 1; }

    // ---- valves
    const V = R.bodies(solid.filter(s => len(s) < u * 7), u).map((v, i) => ({ ...v, i })); const inTxt = v => pg.text.some(t => t.s.length > 2 && v.x > t.x0 && v.x < t.x1 && v.y > t.y0 && v.y < t.y1);
    const rd = R.read(pg), valves = V.filter(v => !inTxt(v)); for (const v of rd.V) if (!inTxt(v) && !valves.some(o => hyp(o.x - v.x, o.y - v.y) < u * 1.5)) valves.push({ ...v, r: v.r || u, fly: 1 });

    // ---- arrowheads
    const heads = []; { const dg = new R.Grid(u), S = seg.filter(s => !s[4] && len(s) > u * .8 && len(s) < u * 4 && Math.abs(s[0] - s[2]) > u * .12 && Math.abs(s[1] - s[3]) > u * .12); S.forEach(s => { dg.add(s[0], s[1], [s[0], s[1], s[2], s[3]]); dg.add(s[2], s[3], [s[2], s[3], s[0], s[1]]); });
      const done = new R.Grid(u); for (const s0 of S) for (const s of [[s0[0], s0[1], s0[2], s0[3]], [s0[2], s0[3], s0[0], s0[1]]]) for (const q of dg.near(s[0], s[1], u * .2)) { if (hyp(q[0] - s[0], q[1] - s[1]) > u * .15) continue; const ax = s[2] - s[0], ay = s[3] - s[1], bx = q[2] - q[0], by = q[3] - q[1], t = u * .15; let v; if (Math.abs(ax - bx) < t && Math.abs(ay + by) < t && Math.abs(ax) > Math.abs(ay) * 1.5) v = 0; else if (Math.abs(ay - by) < t && Math.abs(ax + bx) < t && Math.abs(ay) > Math.abs(ax) * 1.5) v = 1; else continue; if (done.near(s[0], s[1], u * .3).length) continue; if (valves.some(z => hyp(z.x - s[0], z.y - s[1]) < u * 1.3)) continue; done.add(s[0], s[1], 1); heads.push({ x: s[0], y: s[1], v, dir: v ? -Math.sign(ay) : -Math.sign(ax), l: v ? Math.abs(ay) : Math.abs(ax) }); } }
    // rules under lettering, boxes round it, and dimension lines
    for (const t of pg.text) { if (t.s.length < 2) continue; const up = Math.abs(Math.sin(t.a)) > .7, lo = up ? t.y0 : t.x0, hi = up ? t.y1 : t.x1, c = up ? t.cx : t.cy, hp = /^HP\/?LP$/.test(t.s), H = near(t.cx, t.cy, u * (hp ? 6 : 3)).filter(r => !!r.v === up && !r.eq && r.a < hi && r.b > lo);
      const dim = /DISTANCE|\bMIN\b\.?|\d ?MM\b|\d+ ?mm/.test(t.s) && !LINE.test(t.s);
      for (const r of H) { const off = Math.abs(r.c - c); if (dim && off < u * 2.6 && r.c > c - u * .3 && !valves.some(v => Math.abs((r.v ? v.x : v.y) - r.c) < u && (r.v ? v.y : v.x) > r.a - u && (r.v ? v.y : v.x) < r.b + u)) { const n = [[r.a, -1], [r.b, 1]].filter(([z, d]) => heads.some(h => !!h.v === !!r.v && h.dir === d && Math.abs((r.v ? h.x : h.y) - r.c) < u * .3 && Math.abs((r.v ? h.y : h.x) - z) < u * .8)).length;
        if (n === 2 || n && runs.some(q => q !== r && !!q.v === !!r.v && Math.abs(q.c - r.c) < u * 9 && Math.abs(q.c - r.c) > u && q.a < r.a + r.l * .3 && q.b > r.b - r.l * .3)) r.eq = r.dim = 1; } else if (off < u * 1.3 && Math.abs(r.a - lo) < u * 1.2 && Math.abs(r.b - hi) < u * 1.2 && r.c > c === !up) r.eq = 1; }
      if (hp) { for (const r of H) if (!r.v && r.l < u * 14) r.eq = r.loop = 1; } else if (!LINE.test(t.s)) for (const p of H) for (const q of H) if (p.c < c && q.c > c && q.c - p.c < u * 5 && Math.abs(p.a - q.a) < u * .5 && Math.abs(p.b - q.b) < u * .5 && p.a < lo + u && p.b > hi - u && p.l < hi - lo + u * 9) p.eq = q.eq = 1; }

    // ---- off-page arrows
    const D = []; for (const t of pg.text) if (DWGNO.test(t.s) && Math.abs(t.a) < .1) {
      const up = runs.filter(r => !r.v && r.c < t.cy && r.c > t.cy - u * 3 && r.a < t.x0 + u && r.b > t.x1 - u), dn = runs.filter(r => !r.v && r.c > t.cy && r.c < t.cy + u * 3 && r.a < t.x0 + u && r.b > t.x1 - u); if (!up.length || !dn.length) continue;
      const a = up[0], b = dn[0], x0 = Math.min(a.a, b.a), x1 = Math.max(a.b, b.b), y = (a.c + b.c) / 2; if (x1 - x0 > u * 40) continue; a.eq = b.eq = 1;
      const say = pg.text.filter(q => q !== t && Math.abs(q.a) < .1 && q.cy < a.c && q.cy > a.c - u * 6.5 && q.x0 < x1 && q.x1 > x0 && /[A-Z]{2}/.test(q.s) && !LINE.test(q.s) && !DWGNO.test(q.s)).sort((p, q) => p.cy - q.cy).map(q => q.s).join(' ');
      const from = say.lastIndexOf('FROM'), to = say.search(/\bTO\b/); D.push({ x0, x1, y, say, dir: from >= 0 && !(to >= 0 && to < from) ? 1 : to >= 0 ? -1 : 0, t, no: t.s, sig: /SIGNAL/.test(say) });
    }
    for (const d of D) { let b, bd = u * 4; for (const r of runs) if (!r.v && !r.eq && Math.abs(r.c - d.y) < u * .7) for (const e of [0, 1]) { const x = e ? r.b : r.a, g = Math.min(e ? Math.abs(d.x0 - x) : 1e9, e ? 1e9 : Math.abs(d.x1 - x)); if (g < bd) { bd = g; b = { r, e }; } } if (b && !d.sig) { d.r = b.r; d.e = b.e; b.r.page = d; } }

    // ---- joints
    const J = []; const join = (list, x, y, k, val) => { const L = [...new Map(list.map(q => [q.r.i + ':' + q.e, q])).values()].filter(q => !q.r.eq); if (new Set(L.map(q => q.r)).size < 2) return; const j = { L, x, y, k, val }; J.push(j); for (const q of L) q.r.J.push(j); };
    const got = new Set();
    for (const r of runs) if (!r.eq) for (const e of [0, 1]) { // corners and tees
      const [x, y] = P(r, e), L = [{ r, e }]; for (const q of near(x, y, u * .35)) if (q !== r && !q.eq) { const al = q.v ? y : x, end = Math.abs(al - q.a) < u * .4 ? 0 : Math.abs(al - q.b) < u * .4 ? 1 : 2; L.push({ r: q, e: end }); }
      if (L.length > 1) { const key = L.map(q => q.r.i).sort().join(); if (!got.has(key)) { got.add(key); r['t' + e] = 1; for (const q of L) if (q.e < 2) q.r['t' + q.e] = 1; join(L, x, y, 'pipe'); } }
    }
    { const C = solid.filter(s => s[4]), gc = new R.Grid(u); C.forEach(s => { gc.add(s[0], s[1], { s, x: s[0], y: s[1], fx: s[2], fy: s[3] }); gc.add(s[2], s[3], { s, x: s[2], y: s[3], fx: s[0], fy: s[1] }); }); // large bends, drawn as a chain of curves
      for (const r of runs) if (!r.eq && r.l > u * 3) for (const e of [0, 1]) { let [x, y] = P(r, e), L = 0; const [sx, sy] = [x, y], pts = [[x, y]], used = new Set(); for (let n = 0; n < 40; n++) { const q = gc.near(x, y, u * .3).find(q => !used.has(q.s) && hyp(q.x - x, q.y - y) < u * .3); if (!q) break; used.add(q.s); L += len(q.s); x = q.fx; y = q.fy; pts.push([x, y]); }
        if (L < u * 2.5) continue; const b = ends.near(x, y, u * .4).find(q => q.r !== r && !q.r.eq && q.r.v !== r.v && q.r.l > u * 3 && hyp(q.x - x, q.y - y) < u * .4); if (!b || b.r.i < r.i) continue; join([{ r, e }, { r: b.r, e: b.e }], x, y, 'pipe'); J[J.length - 1].bend = pts; r['t' + e] = b.r['t' + b.e] = 1; } }
    // across a symbol, a valve, or the gap left where two pipes cross: facing ends on one line
    const face = []; for (const r of runs) if (!r.eq && r.l > u * .9) { let b, bd = u * 13; for (const q of runs) if (q !== r && !q.eq && q.v === r.v && Math.abs(q.c - r.c) < u * .2 && q.a >= r.b - .3 && q.a - r.b < bd) { bd = q.a - r.b; b = q; } if (b) face.push([r, b, bd]); }
    for (const [r, q, d] of face) {
      const x = r.v ? r.c : (r.b + q.a) / 2, y = r.v ? (r.b + q.a) / 2 : r.c, on = (px, py, m) => r.v ? Math.abs(px - r.c) < m && py > r.b - u * .5 && py < q.a + u * .5 : Math.abs(py - r.c) < m && px > r.b - u * .5 && px < q.a + u * .5;
      const vs = valves.filter(v => on(v.x, v.y, u * .7)), things = cg.near(x, y, d / 2 + u * 2).filter(c => c.x1 > (r.v ? r.c - u * .3 : r.b - u * .3) && c.x0 < (r.v ? r.c + u * .3 : q.a + u * .3) && c.y1 > (r.v ? r.b - u * .3 : r.c - u * .3) && c.y0 < (r.v ? q.a + u * .3 : r.c + u * .3));
      if (!vs.length && things.some(bubble)) continue; const cross = runs.some(c => c.v !== r.v && c.a < r.c - u * .3 && c.b > r.c + u * .3 && c.c > r.b - .3 && c.c < q.a + .3 && !(c.eq && c.l > u * 14));
      const box = runs.some(c => c.v !== r.v && c.eq && c.l > u * 9 && c.a < r.c && c.b > r.c && c.c > r.b - u && c.c < q.a + u); if (box && !vs.length) continue;
      if (vs.length || (things.length && d < u * 9) || (cross && d < u * 5) || d < u * 1.2) { join([{ r, e: 1 }, { r: q, e: 0 }], x, y, 'line', vs); r.t1 = q.t0 = 1; }
    }
    // angle and three-way shapes: other loose ends that touch the same small shape
    for (const c of comps) { if (bubble(c) || Math.max(c.W, c.H) > u * 12) continue; const L = []; for (const q of ends.near(c.cx, c.cy, Math.max(c.W, c.H) / 2 + u)) { if (q.r.eq || L.some(o => o.r === q.r)) continue; if (c.S.some(s => dist(q.x, q.y, s) < u * .3)) L.push({ r: q.r, e: q.e, p: q }); } if (L.length < 2) continue; if (L.length === 2 && L[0].r.v === L[1].r.v && Math.abs(L[0].r.c - L[1].r.c) < u * .35) continue; if (L.length === 2 && J.some(j => j.L.some(q => q.r === L[0].r) && j.L.some(q => q.r === L[1].r))) continue; c.angle = L.length === 2 && L[0].r.v !== L[1].r.v; join(L, c.cx, c.cy, 'shape', valves.filter(v => v.x > c.x0 - 1 && v.x < c.x1 + 1 && v.y > c.y0 - 1 && v.y < c.y1 + 1)); J[J.length - 1].c = c; }

    // ---- name each valve from its bubble or number, and read the position printed beside it
    const KIND = /^(PSV|PRV|TSV|BDV|ESDV|SDV|SSV|XCV|XV|PCV|LCV|FCV|TCV|PDCV|PV|LV|FV|TV|WCV|MCV|UMV|SSSV|SCSSV|CHV|HCV)\b[- ]?(\d{3,6}[A-Z]?(?:-?[A-Z]\d?)?)?/, tags = [];
    for (const t of pg.text) { const m = t.s.match(KIND); if (!m || t.s.length > 30) continue; let n = m[2], box = t; if (!n) { let b, bd = t.h * 3; for (const q of pg.text) if (/^\d{3,6}/.test(q.s) && q.s.length < 9) { const d = hyp(q.cx - t.cx, q.cy - t.cy); if (d < bd) { bd = d; b = q; } } if (!b) continue; n = b.s; box = { ...t, x0: Math.min(t.x0, b.x0), x1: Math.max(t.x1, b.x1), y0: Math.min(t.y0, b.y0), y1: Math.max(t.y1, b.y1), cx: (t.cx + b.cx) / 2, cy: (t.cy + b.cy) / 2, round: 1 }; } tags.push({ ...box, kind: m[1], tag: m[1] + '-' + n }); }
    const lead = pg.seg.filter(s => !s[4] && len(s) > u * 1.2 && !s[8]), lg = new R.Grid(u * 5); for (const s of lead) { lg.add(s[0], s[1], [s[0], s[1], s[2], s[3]]); lg.add(s[2], s[3], [s[2], s[3], s[0], s[1]]); }
    for (const t of tags) if (t.round) { let b, bd = 1e9; for (const s of lg.near(t.cx, t.cy, u * 7)) { const d = hyp(s[0] - t.cx, s[1] - t.cy), f = hyp(s[2] - t.cx, s[3] - t.cy), l = hyp(s[0] - s[2], s[1] - s[3]), ax = Math.abs(s[0] - s[2]) < .1 || Math.abs(s[1] - s[3]) < .1; if (d > u * 6 || d < u * 2 || f < d + l * .85) continue; if (d + (ax ? u : 0) < bd) { bd = d + (ax ? u : 0); b = s; } } if (b) t.end = [b[2], b[3]]; }
    const cost = (t, v) => t.end ? Math.min(R.gap(t, v.x, v.y) + u * 2, Math.max(0, hyp(t.end[0] - v.x, t.end[1] - v.y) - u)) : R.gap(t, v.x, v.y) + (t.round ? u * 2 : 0);
    // relief valves are drawn as an angle: take the shape their line points to
    for (const t of tags) if (/^(PSV|PRV|TSV)$/.test(t.kind)) { const [x, y] = t.end || [t.cx, t.cy]; let b, bd = u * (t.end ? 4 : 9); for (const j of J) if (j.k === 'shape' && j.c.angle) { const d = hyp(j.x - x, j.y - y); if (d < bd) { bd = d; b = j; } } const v = { x: b ? b.x : x, y: b ? b.y : y, r: u * 1.4, tag: t.tag, kind: t.kind, relief: 1 }; if (!b && !t.end) continue; const near = valves.find(q => hyp(q.x - v.x, q.y - v.y) < u * 1.8); if (near) Object.assign(near, { tag: v.tag, kind: v.kind, relief: 1 }); else valves.push(v); if (b) b.val = [near || v]; t.used = 1; }
    for (const v of valves) if (v.relief) { const L = []; for (const q of ends.near(v.x, v.y, u * 4.5)) { const r = q.r, off = Math.abs((r.v ? v.x : v.y) - r.c), z = r.v ? v.y : v.x, d = q.e ? z - r.b : r.a - z; if (!r.eq && r.l > u * 1.9 && off < u * 1.1 && d > -u * .5 && d < u * 4.5 && !L.some(o => o.r.v === r.v && o.e === q.e && o.d <= d)) L.push({ r, e: q.e, d }); } if (L.length > 1) join(L.sort((a, b) => a.d - b.d).slice(0, 2), v.x, v.y, 'shape', [v]); }
    const free = tags.filter(t => !t.used), un = valves.filter(v => !v.relief); for (const [i, [j]] of R.pair(free, un, cost, u * 7)) { un[j].tag = free[i].tag; un[j].kind = free[i].kind; }
    const L = R.locks(pg.text, u), cand = valves.filter(v => !v.relief); for (const [i, [j]] of R.pair(L, cand, (l, v) => Math.max(0, R.gap(l, v.x, v.y) - u * .5), u * 5.5)) { const s = L[i].raw.replace(/[^A-Z]/g, ''); cand[j].print = /LC$/.test(s) ? 'LC' : /NC$/.test(s) ? 'NC' : /NO$/.test(s) ? 'NO' : 'LO'; }
    // (a solid black ball means a globe valve, not a shut one)
    const own = (o, pos) => { let b, bd = Math.max(u * 1.5, (o.v && o.v.r || 0) * .6); for (const v of valves) { const d = hyp(v.x - o.x, v.y - o.y); if (d < bd) { bd = d; b = v; } } if (b && !b.relief) b.print = pos; };
    for (const o of rd.valves) if (o.v && !o.struck) own(o, o.pos); for (const o of rd.nc) own({ x: o.x, y: o.y }, /O/.test(o.raw) ? 'NO' : 'NC');
    const thinRuns = seg.filter(s => !s[4] && !s[8] && len(s) > u * 5).map(s => Math.abs(s[1] - s[3]) < .1 ? { v: 0, c: s[1], a: Math.min(s[0], s[2]), b: Math.max(s[0], s[2]), l: len(s), s } : Math.abs(s[0] - s[2]) < .1 ? { v: 1, c: s[0], a: Math.min(s[1], s[3]), b: Math.max(s[1], s[3]), l: len(s), s } : null).filter(Boolean);
    const deadEnd = v => { // a pipe on one side only, and no instrument on the other: a drain, vent or spare connection
      const side = d => { const f = (x, y) => { const al = v.v ? y - v.y : x - v.x, off = v.v ? x - v.x : y - v.y; return Math.abs(off) < u * .5 && al * d > 0 && al * d < (v.r || u) + u * 1.6; }; return ends.near(v.x, v.y, (v.r || u) + u * 2).some(q => !!q.r.v === !!v.v && q.r.l > u * 1.9 && f(q.x, q.y)) || thinRuns.some(r => !!r.v === !!v.v && (f(r.v ? r.c : r.a, r.v ? r.a : r.c) || f(r.v ? r.c : r.b, r.v ? r.b : r.c))) || runs.some(r => r.eq && !!r.v !== !!v.v && r.a < (v.v ? v.x : v.y) && r.b > (v.v ? v.x : v.y) && (r.c - (v.v ? v.y : v.x)) * d > 0 && (r.c - (v.v ? v.y : v.x)) * d < u * 9) || cg.near(v.x + (v.v ? 0 : d * u * 6), v.y + (v.v ? d * u * 6 : 0), u * 5).some(c => bubble(c) && Math.abs(v.v ? c.cx - v.x : c.cy - v.y) < u * 1.5); };
      return !J.some(j => j.val && j.val.includes(v)) && side(1) !== side(-1); };
    for (const v of valves) {
      const k = v.kind || '';
      [v.pos, v.why] = v.print ? [/C$/.test(v.print) ? 'closed' : 'open', `${v.print} is printed beside it`] : v.relief ? ['closed', 'Relief valve: shut until the pressure gets too high'] : /^BDV/.test(k) ? ['closed', 'Blowdown valve: shut in normal running, opens to empty the plant to flare'] : /^(ESDV|SDV|SSV|XCV|XV)$/.test(k) ? ['open', 'Shutdown valve: open in normal running, shuts on a trip'] : /^(WCV|MCV|UMV|SSSV|SCSSV)$/.test(k) ? ['open', 'Well valve: open while the well is flowing, shuts on a trip'] : /^(PCV|LCV|FCV|TCV|PDCV|PV|LV|FV|TV)$/.test(k) ? ['control', 'Control valve: moves by itself to hold a set value'] : deadEnd(v) ? ['closed', 'Nothing is printed beside it. It ends in a drain, vent or spare connection, so it is taken as normally shut'] : ['open', 'Nothing is printed beside it, so it is taken as normally open'];
    }

    // ---- line numbers onto pipes
    const src = [], pair1 = (t, L) => { let b, bd = u * 2.6; const up = Math.abs(Math.sin(t.a)) > .7; for (const r of L) { if (!!r.v !== up) continue; const off = up ? Math.max(t.x0 - r.c, r.c - t.x1, 0) : Math.max(t.y0 - r.c, r.c - t.y1, 0), lo = up ? t.y0 : t.x0, hi = up ? t.y1 : t.x1, over = Math.min(hi, r.b) - Math.max(lo, r.a); if (over < Math.min(hi - lo, r.l) * .45) continue; if (off < bd) { bd = off; b = r; } } return b; };
    for (const { t, m } of labels) {
      if (t.cy > pg.h * .855 || t.cx > pg.w * .985) continue; const code = m[1], md = CODE[code] || 'other', lab = { t, code, md, no: t.s };
      const d = D.find(d => d.r && t.x0 < d.x1 + u && t.x1 > d.x0 - u && t.cy > d.y && t.cy < d.y + u * 5.5); if (d) { if (!d.lab) { d.lab = lab; src.push([d.r, lab]); } continue; }
      // an underlined number has a leader to its pipe
      const n = Math.abs(Math.sin(t.a)) > .7, wide = n ? t.y1 - t.y0 : t.x1 - t.x0, un = pair1(t, thinRuns.filter(r => r.l < wide * 1.45 && r.l > wide * .7)); let r;
      if (un) { let q = [[un.v ? un.c : un.a, un.v ? un.a : un.c], [un.v ? un.c : un.b, un.v ? un.b : un.c]], tip; for (const [x, y] of q) for (const s of lg.near(x, y, u)) if (hyp(s[0] - x, s[1] - y) < u * .3 && Math.abs(s[0] - s[2]) > .2 && Math.abs(s[1] - s[3]) > .2) tip = [s[2], s[3]]; if (!tip) for (const [x, y] of q) for (const s of lg.near(x, y, u)) if (hyp(s[0] - x, s[1] - y) < u * .3 && s[3] !== undefined && (un.v ? Math.abs(s[1] - s[3]) < .2 : Math.abs(s[0] - s[2]) < .2)) tip = [s[2], s[3]];
        if (tip) { let bd = u * 2; for (const c of near(tip[0], tip[1], u * 2)) { if (c.eq) continue; const dd = Math.max(Math.abs((c.v ? tip[0] : tip[1]) - c.c), c.a - (c.v ? tip[1] : tip[0]), (c.v ? tip[1] : tip[0]) - c.b, 0); if (dd < bd) { bd = dd; r = c; } } } }
      if (!r) r = pair1(t, runs.filter(r => !r.eq && r.l > u * 3)); if (r) src.push([r, lab]); else lab.lost = 1;
    }

    // ---- spread along the pipes; a valve is a likelier place for the contents to change than open pipe
    const best = new Map(), Q = []; const put = (r, d, lab) => { if (best.has(r) && best.get(r).d <= d) return; best.set(r, { d, lab }); Q.push([d, r, lab]); };
    const by = new Map(); for (const z of seeds) { let b, bd = u * 1.5; for (const r of runs) { if (r.eq) continue; const d = hyp((r.v ? z.x : z.y) - r.c, Math.max(r.a - (r.v ? z.y : z.x), 0, (r.v ? z.y : z.x) - r.b)); if (d < bd) { bd = d; b = r; } } if (b) by.set(b, { code: '', md: z.md, no: '', hand: 1 }); }
    for (const [r, lab] of by) put(r, -1, lab); for (const [r, lab] of src) if (!by.has(r)) put(r, 0, lab);
    while (Q.length) { let k = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[k][0]) k = i; const [d, r, lab] = Q.splice(k, 1)[0]; if (best.get(r).d < d) continue; for (const j of r.J) { const w = j.k === 'pipe' ? 1 : j.val && j.val.length ? (j.val.some(v => v.relief || v.kind === 'BDV') ? 400 : j.val.some(v => v.pos === 'closed') ? 120 : 40) : 6; for (const q of j.L) if (q.r !== r) put(q.r, d + w + r.l * .02, lab); } }
    for (const [r, b] of best) { r.lab = b.lab; r.md = b.lab.md; }

    // a valve with nothing printed that lets the process into a drain or vent is taken as shut
    for (const j of J) if (j.val && j.val.length) { const M = new Set(j.L.map(q => q.r.md).filter(Boolean)); if (M.size === 2 && [...M].some(m => /closed|open|vent/.test(m))) for (const v of j.val) if (!v.print && !v.relief && (!v.kind || v.kind === 'HCV')) { v.pos = 'closed'; v.why = 'Nothing is printed beside it. Drain and vent valves are normally shut'; } }

    // ---- which way it flows
    for (const h of heads) for (const r of runs) if (!!r.v === !!h.v && !r.eq && r.md && Math.abs((r.v ? h.x : h.y) - r.c) < u * .3) { const al = r.v ? h.y : h.x; if (al > r.a - u && al < r.b + h.l + u * .3 && al < r.b + u * 3) { r.dir = h.dir; r.sure = 1; } }
    for (const d of D) if (d.r && d.dir && !d.r.sure) { d.r.dir = d.e ? -d.dir : d.dir; d.r.dir = d.e === 1 ? (d.dir === 1 ? -1 : 1) : (d.dir === 1 ? 1 : -1); d.r.sure = 1; }
    const into = q => q.e === 2 ? null : !q.r.dir ? undefined : (q.r.dir > 0) === (q.e === 1); // does this pipe flow into the joint
    for (let n = 0, hit = 1; hit && n < 60; n++) { hit = 0; for (const j of J) { const L = j.L.filter(q => q.r.md); if (L.some(q => q.e === 2)) { // a branch that ends on a main: fill the branch only when the arrow says so
          continue; } const st = L.map(into), un = st.map((v, i) => v === undefined ? i : -1).filter(i => i >= 0); if (un.length !== 1 || L.length < 2) continue; const known = st.filter(v => v !== undefined); if (new Set(known).size !== 1) continue; const q = L[un[0]], want = !known[0]; q.r.dir = want === (q.e === 1) ? 1 : -1; hit = 1; } }

    const pipes = runs.filter(r => r.md).map(r => ({ id: r.i, v: r.v, c: r.c, a: r.a, b: r.b, w: r.w, md: r.md, code: r.lab.code, no: r.lab.no, hand: r.lab.hand || 0, dir: r.dir || 0 }));
    const links = J.filter(j => j.k !== 'pipe' || j.bend).map(j => { const A = j.L.filter(q => q.r.md); if (A.length !== 2) return null; const [p, q] = A; return { a: P(p.r, p.e), b: P(q.r, q.e), md: p.r.md === q.r.md ? p.r.md : null, ids: [p.r.i, q.r.i], bend: j.bend || null, straight: j.k === 'line' }; }).filter(Boolean);
    const onPipe = v => runs.some(r => r.md && (Math.abs((r.v ? v.x : v.y) - r.c) < u * .8 && (r.v ? v.y : v.x) > r.a - u * 6 && (r.v ? v.y : v.x) < r.b + u * 6)) || J.some(j => (j.val || []).includes(v) && j.L.some(q => q.r.md));
    const bare = runs.filter(r => !r.md && !r.eq && r.J.length && r.l > u * 3).map(r => ({ id: r.i, v: r.v, c: r.c, a: r.a, b: r.b }));
    return { u, pipes, bare, links, valves: valves.filter(v => v.print && v.x < pg.w * .8 && v.y < pg.h * .86 || onPipe(v)).map((v, i) => ({ id: i, x: v.x, y: v.y, v: !!v.v, tag: v.tag || '', kind: v.kind || '', print: v.print || '', pos: v.pos, why: v.why })), pages: D, labels: labels.length, used: src.length, dbg: { runs, J, heads, tags } };
  }
  function dist(x, y, s) { const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / l)) : 0; return hyp(x - s[0] - k * dx, y - s[1] - k * dy); }
  root.Flow = { read, MEDIA, CODE };
})(typeof module !== 'undefined' ? module.exports : window);

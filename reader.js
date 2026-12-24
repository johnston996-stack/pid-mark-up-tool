/* Finds locked valves on an extracted page, by the LO/LC marking rules. */
(function (root) {
  const LOCK = /(^|[\s,\/("'])((?:FB|FC|FO|F\/O|F\/C)?[\/,. ]*(?:L\.? ?O\.?|L\.? ?C\.?|CSO|N\.?C\.?|N\.?O\.?))(?=$|[\s,)\/("'])/g;
  const PROSE = /LOCKED|MODE|VALVES?\b|SHALL|FROM|\bIS\b|\bARE\b|\bBE\b|:|=/;
  const TAG = /(?:^|[^A-Z])HCV[- .]*(\d{4,6}) ?([A-Z]?)(?:-{1,2} ?([A-Z]{1,2}\d?))?(?![A-Z0-9])/g;
  const hyp = Math.hypot;
  const gap = (t, x, y) => hyp(Math.max(t.x0 - x, 0, x - t.x1), Math.max(t.y0 - y, 0, y - t.y1));
  const boxGap = (a, b) => hyp(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.y0 - b.y1, 0, b.y0 - a.y1));
  const median = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0;

  function part(t, i, n) { // the piece of a text run from letter i, n letters long
    const L = t.s.length, k = t.w / L, c = Math.cos(t.a), s = Math.sin(t.a);
    return root.Extract.box({ s: t.s.substr(i, n), x: t.x + c * k * i, y: t.y + s * k * i, a: t.a, h: t.h, w: k * n });
  }

  class Grid { constructor(z) { this.z = z; this.m = new Map(); } add(x, y, v) { const k = Math.floor(x / this.z) + ',' + Math.floor(y / this.z), a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); }
    near(x, y, r) { const o = [], z = this.z; for (let i = Math.floor((x - r) / z); i <= Math.floor((x + r) / z); i++) for (let j = Math.floor((y - r) / z); j <= Math.floor((y + r) / z); j++) { const a = this.m.get(i + ',' + j); if (a) for (const v of a) o.push(v); } return o; } }

  /* A valve is drawn as two triangles pointing at each other, with or without a ball between them. */
  function clean(pg, u) { // many drawings carry each letter as an outline as well as text; drop the outlines
    const g = new Grid(u * 4); for (const t of pg.text) for (let x = t.x0; x <= t.x1 + u * 4; x += u * 4) for (let y = t.y0; y <= t.y1 + u * 4; y += u * 4) g.add(Math.min(x, t.x1), Math.min(y, t.y1), t);
    return pg.seg.filter(s => { const l = hyp(s[0] - s[2], s[1] - s[3]); if (l > u * 1.3) return true; const e = u * .3; return !g.near(s[0], s[1], u * 3).some(t => s[0] > t.x0 - e && s[0] < t.x1 + e && s[2] > t.x0 - e && s[2] < t.x1 + e && s[1] > t.y0 - e && s[1] < t.y1 + e && s[3] > t.y0 - e && s[3] < t.y1 + e); });
  }

  function bodies(seg, u) {
    const D = [], seen = new Set();
    for (const s of seg) {
      if (s[4]) continue; const dx = s[2] - s[0], dy = s[3] - s[1], l = hyp(dx, dy); if (l < u * .4 || l > u * 7) continue;
      const a = Math.abs(Math.atan2(dy, dx)) * 57.3, b = Math.min(a, 180 - a); if (b < 9 || b > 81) continue;
      const k = [Math.min(s[0], s[2]), Math.min(s[1], s[3]), dx * dy > 0 ? 1 : 0, l].map(v => Math.round(v * 5)).join(); if (seen.has(k)) continue; seen.add(k);
      D.push({ x: (s[0] + s[2]) / 2, y: (s[1] + s[3]) / 2, dx: Math.abs(dx), dy: Math.abs(dy), up: dx * dy > 0 ? 1 : -1, l });
    }
    const g = new Grid(u * 2), V = [], H = [], t = u * .22; D.forEach((d, i) => { d.i = i; g.add(d.x, d.y, d); });
    for (const d of D) if (d.up > 0) for (const e of g.near(d.x, d.y, u * 3)) {
      if (e.up > 0 || Math.abs(e.dx - d.dx) > t || Math.abs(e.dy - d.dy) > t) continue;
      const ox = Math.abs(e.x - d.x), oy = Math.abs(e.y - d.y);
      if (ox < t && oy < t) { if (d.l > u * 1.6) V.push({ x: (d.x + e.x) / 2, y: (d.y + e.y) / 2, r: Math.max(d.dx, d.dy) / 2, v: d.dy > d.dx }); continue; } // the two long sides cross
      // two sides of one triangle: side by side across the pipe
      if (oy < t && ox > d.dx * .6 && ox < d.dx + u * 1.8 && ox > u * .3) { // points up or down
        const L = d.x < e.x ? d : e, apexDown = L.up > 0; const y = (d.y + e.y) / 2, W = ox + d.dx, n = ox - d.dx; if (W / d.dy > .55 && W / d.dy < 3) H.push({ v: 1, x: (d.x + e.x) / 2, ax: (d.x + e.x) / 2, ay: y + (apexDown ? 1 : -1) * d.dy / 2, dir: apexDown ? 1 : -1, W, len: d.dy, n });
      }
      if (ox < t && oy > d.dy * .6 && oy < d.dy + u * 1.8 && oy > u * .3) {
        const Tt = d.y < e.y ? d : e, right = Tt.up > 0, x = (d.x + e.x) / 2, W = oy + d.dy, n = oy - d.dy; if (W / d.dx > .55 && W / d.dx < 3) H.push({ v: 0, ax: x + (right ? 1 : -1) * d.dx / 2, ay: (d.y + e.y) / 2, dir: right ? 1 : -1, W, len: d.dx, n });
      }
    }
    const HH = H, gh = new Grid(u * 3); HH.forEach(h => gh.add(h.ax, h.ay, h)); const C = [];
    for (const h of H) if (h.dir > 0) for (const k of gh.near(h.ax, h.ay, u * 8)) {
      if (k.v !== h.v || k.dir > 0 || Math.abs(k.W - h.W) > t * 2 || Math.abs(k.len - h.len) > t * 2) continue;
      const off = h.v ? Math.abs(k.ax - h.ax) : Math.abs(k.ay - h.ay), ap = h.v ? k.ay - h.ay : k.ax - h.ax;
      if (off < t * 1.5 && ap > -t * 2 && ap < u * 7.5) C.push({ x: (h.ax + k.ax) / 2, y: (h.ay + k.ay) / 2, r: ap / 2 + h.len, v: !!h.v, gap: ap, h, k });
    }
    // each triangle belongs to one valve: the closest partner wins
    C.sort((a, b) => a.gap - b.gap); const taken = []; const same = (a, b) => Math.abs(a.ax - b.ax) < t && Math.abs(a.ay - b.ay) < t && hyp(a.ax - b.ax, a.ay - b.ay) < t && a.dir === b.dir && a.v === b.v;
    for (const c of C) { if (c.gap > u * .8 && taken.some(q => same(q, c.h) || same(q, c.k))) continue; taken.push(c.h, c.k); V.push(c); }
    const out = []; V.sort((a, b) => (a.gap || 0) - (b.gap || 0));
    for (const v of V) { const far = Math.max(u * .8, v.gap > u * 2 ? v.r * .9 : 0); if (!out.some(o => Math.abs(o.x - v.x) < far && Math.abs(o.y - v.y) < far && hyp(o.x - v.x, o.y - v.y) < Math.max(u * .8, v.gap > u * 2 ? Math.min(o.r, v.r) * 0.9 : 0))) out.push(v); }
    return out;
  }

  function tags(text, u) {
    const T = [], nums = text.filter(t => /^\d{4,6}[A-Z]?(-[A-Z]\d?)?$/.test(t.s));
    for (const t of text) {
      if (/HCV/.test(t.s) && t.s.length < 34) { TAG.lastIndex = 0; let m; while (m = TAG.exec(t.s)) { const i = m.index + m[0].indexOf('HCV'), q = part(t, i, m[0].length - (i - m.index)); q.tag = `HCV-${m[1]}${m[2]}${m[3] ? '-' + m[3] : ''}`; T.push(q); } }
      if (/(^|[^A-Z])HCV-?$/.test(t.s)) { // HCV printed above its number, usually in a circle
        const vx = Math.sin(t.a), vy = -Math.cos(t.a); let b, bd = 9e9;
        for (const n of nums) { const dx = n.cx - t.cx, dy = n.cy - t.cy, dn = -(dx * vx + dy * vy), sd = Math.abs(dx * vy - dy * vx); if (Math.abs(n.a - t.a) > .1 || dn < t.h * .4 || dn > t.h * 3.4 || sd > t.h * 1.8) continue; if (dn + sd < bd) { bd = dn + sd; b = n; } }
        if (b) T.push({ ...t, tag: 'HCV-' + b.s, x0: Math.min(t.x0, b.x0), x1: Math.max(t.x1, b.x1), y0: Math.min(t.y0, b.y0), y1: Math.max(t.y1, b.y1), cx: (t.cx + b.cx) / 2, cy: (t.cy + b.cy) / 2, round: 1 });
      }
    }
    const out = []; for (const t of T) if (!out.some(o => o.tag === t.tag && hyp(o.cx - t.cx, o.cy - t.cy) < u)) out.push(t); return out;
  }

  function locks(text, u) {
    const L = [], nums = text.filter(t => /^\d{3,6}[A-Z]?\d?$/.test(t.s));
    for (const t of text) {
      if (t.s.length > 40 || !/L|CSO|N/.test(t.s)) continue;
      if (/^LOCKED( OPEN| CLOSED)?$/.test(t.s)) { L.push({ ...t, pos: /CLOSED/.test(t.s) ? 'LC' : 'LO', raw: t.s, word: 1 }); continue; } if (PROSE.test(t.s)) continue; LOCK.lastIndex = 0; let m;
      while (m = LOCK.exec(t.s)) {
        const i = m.index + m[1].length, q = part(t, i, m[2].length), k = m[2].replace(/[^A-Z]/g, ''); q.pos = /N[CO]$/.test(k) ? 'N' : /LC$/.test(k) ? 'LC' : 'LO'; q.raw = m[2];
        if (/^L\.?[OC]$/.test(t.s) && nums.some(n => Math.abs(n.cx - t.cx) < t.h * .9 && n.cy - t.cy > t.h * .7 && n.cy - t.cy < t.h * 2.6 && Math.abs(n.a) < .1 && Math.abs(t.a) < .1)) { q.inst = 1; } // a level controller bubble
        L.push(q);
      }
    }
    const out = []; for (const t of L) if (!t.inst && !out.some(o => o.pos === t.pos && hyp(o.cx - t.cx, o.cy - t.cy) < t.h * .5)) out.push(t); return out;
  }

  /* BDV and ESDV: green on the hydraulic supply (HS) and return (HR) lines, named from the valve's number. XCV: never. */
  function hydraulics(text, V, u) {
    const B = []; for (const t of text) { const m = t.s.match(/^(SOV|ESDV|BDV|XCV|SSIV|SDV)(?:[- ](\d{4,6}[A-Z]?).*)?$/); if (!m) continue; if (m[2]) { B.push({ k: m[1], n: m[2], x: t.cx, y: t.cy }); continue; }
      let b, bd = t.h * 3.4; for (const n of text) if (/^\d{4,6} ?[A-Z]?\d?$/.test(n.s)) { const d = hyp(n.cx - t.cx, n.cy - t.cy); if (d < bd) { bd = d; b = n; } } if (b) B.push({ k: m[1], n: b.s.match(/\d+ ?[A-Z]?/)[0].replace(' ', ''), x: (t.cx + b.cx) / 2, y: (t.cy + b.cy) / 2 }); }
    const out = [], own = B.filter(b => b.k !== 'SOV'), sov = B.filter(b => b.k === 'SOV');
    for (const t of text) { const m = t.s.match(/^\(?H([SR])\)?$/); if (!m) continue; const near = (L, r) => { let b, bd = u * r; for (const q of L) { const d = hyp(q.x - t.cx, q.y - t.cy); if (d < bd) { bd = d; b = q; } } return b; };
      const s = near(sov, 26), n = s ? own.find(o => o.n === s.n) || own.find(o => o.n === s.n.replace(/[A-Z]$/, '')) : near(own, 30); if (!n || !/^(ESDV|BDV)$/.test(n.k)) continue;
      const tag = `HCV-${n.n}-${m[1]}1`, w = near(V, 14), dx = w ? w.x - t.cx : 0, dy = w ? w.y - t.cy : -1, l = hyp(dx, dy) || 1, horiz = Math.abs(dx) > Math.abs(dy);
      const k = horiz ? t.x1 - t.x0 : t.y1 - t.y0; const x = t.cx + (horiz ? Math.sign(dx) * (k / 2 + u * 1.8) : 0), y = t.cy + (horiz ? 0 : Math.sign(dy) * (k / 2 + u * 1.8));
      if (!out.some(o => o.t.tag === tag)) out.push({ pos: 'LO', hyd: 1, l: t, v: null, t: { ...t, tag }, x, y }); }
    return out;
  }

  /* best overall pairing (shortest augmenting paths); a pair dearer than max is not made */
  function pair(A, B, cost, max) {
    const n = A.length, m = B.length, out = new Map(); if (!n || !m) return out;
    const C = A.map(x => { const r = new Float64Array(m); for (let j = 0; j < m; j++) { const c = cost(x, B[j]); r[j] = c < max ? c : 1e6; } return r; });
    const M = m + n, U = new Float64Array(n + 1), W = new Float64Array(M + 1), P = new Int32Array(M + 1), way = new Int32Array(M + 1), at = (i, j) => j < m ? C[i][j] : j - m === i ? max : 1e6;
    for (let i = 1; i <= n; i++) {
      P[0] = i; let j0 = 0; const mn = new Float64Array(M + 1).fill(Infinity), used = new Uint8Array(M + 1);
      do { used[j0] = 1; const i0 = P[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= M; j++) if (!used[j]) { const c = at(i0 - 1, j - 1) - U[i0] - W[j]; if (c < mn[j]) { mn[j] = c; way[j] = j0; } if (mn[j] < d) { d = mn[j]; j1 = j; } }
        for (let j = 0; j <= M; j++) if (used[j]) { U[P[j]] += d; W[j] -= d; } else mn[j] -= d; j0 = j1; } while (P[j0]);
      do { const j1 = way[j0]; P[j0] = P[j1]; j0 = j1; } while (j0);
    }
    for (let j = 1; j <= m; j++) if (P[j] && C[P[j] - 1][j - 1] < max) out.set(P[j] - 1, [j - 1, C[P[j] - 1][j - 1]]); return out;
  }

  function read(pg) {
    const u = median(pg.text.filter(t => /HCV|^(FB\/)?L[OC]$/.test(t.s)).map(t => t.h)) || median(pg.text.map(t => t.h)) || 3.5;
    const solid = pg.text.filter(t => t.s.length > 2 && !/^(FB|FC|FO)?.?L.?[OC]/.test(t.s)), seg = clean(pg, u), V = bodies(seg, u).filter(v => !(v.r < u * 1.6 && solid.some(t => v.x > t.x0 && v.x < t.x1 && v.y > t.y0 && v.y < t.y1))), T = tags(pg.text, u), L = locks(pg.text, u), notes = [];
    // butterfly valves (type 8W) are a dot with a slanted line, not two triangles: look for the dot near the number
    { const w8 = pg.text.filter(t => /V[A-Z0-9]{2}8W/.test(t.s)), dots = seg.filter(s => s[4] && hyp(s[0] - s[2], s[1] - s[3]) < u * 1.9).map(s => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]), slant = seg.filter(s => { const dx = Math.abs(s[0] - s[2]), dy = Math.abs(s[1] - s[3]), l = hyp(dx, dy); return !s[4] && l > u * .5 && l < u * 5 && Math.min(dx, dy) / l > .2; });
      for (const w of w8) { let b, bd = u * 9;
        for (const d of dots) { const g = gap(w, d[0], d[1]); if (g >= bd || V.some(v => hyp(v.x - d[0], v.y - d[1]) < Math.max(u * 1.4, v.r || 0))) continue; const c = dots.filter(e => hyp(e[0] - d[0], e[1] - d[1]) < u * 1.3), x = c.reduce((n, e) => n + e[0], 0) / c.length, y = c.reduce((n, e) => n + e[1], 0) / c.length; if (c.length < 2 || c.length > 40 || !slant.some(s => Math.min(hyp(s[0] - x, s[1] - y), hyp(s[2] - x, s[3] - y), hyp((s[0] + s[2]) / 2 - x, (s[1] + s[3]) / 2 - y)) < u * .9)) continue; bd = g; b = { x, y, r: u * 1.3, v: false, fly: 1, gap: 0 }; }
        if (b) V.push(b); } }
    for (const v of V) if (v.gap > u * 1.6) { // the small valve teed off between a double-block pair is its bleed
      for (const b of V) if (b !== v && !(b.gap > u * 1.6)) { const dx = Math.abs(b.x - v.x), dy = Math.abs(b.y - v.y); if ((v.v ? dy : dx) < u * .7 && (v.v ? dx : dy) < u * 5.5 && b.v !== v.v) { b.bleed = v; v.pair = 1; } } }
    { const g = new Grid(u * 6); V.forEach(v => g.add(v.x, v.y, v)); // the same, drawn as two whole valves in line
      for (const a of V) for (const c of g.near(a.x, a.y, u * 11)) { if (a.i2 || c === a || a.v !== c.v || a.fly || c.fly) continue; const al = a.v ? c.y - a.y : c.x - a.x, off = a.v ? c.x - a.x : c.y - a.y; if (al < u * 1.5 || al > u * 11 || Math.abs(off) > u * .4) continue; const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
        for (const b of g.near(mx, my, u * 6)) if (b !== a && b !== c && b.v !== a.v && Math.abs(a.v ? b.y - my : b.x - mx) < u * .6 && Math.abs(a.v ? b.x - mx : b.y - my) < u * 6) { b.bleed = a; } } }
    // a line from a number to the valve (or to the box drawn round it) says more than nearness
    { const long = pg.seg.filter(s => !s[4] && hyp(s[0] - s[2], s[1] - s[3]) > u * 1.2), g = new Grid(u * 5); for (const s of long) { g.add(s[0], s[1], [s[0], s[1], s[2], s[3]]); g.add(s[2], s[3], [s[2], s[3], s[0], s[1]]); }
      for (const t of T) { let b, bd = 1e9; const R = t.round ? hyp(t.x1 - t.x0, t.y1 - t.y0) / 2 : 0;
        for (const s of g.near(t.cx, t.cy, u * 6)) { const d = hyp(s[0] - t.cx, s[1] - t.cy), f = hyp(s[2] - t.cx, s[3] - t.cy), l = hyp(s[0] - s[2], s[1] - s[3]); if (!t.round || d > R + u * 2.6 || d < R * .7 || f < d + l * .85) continue; if (d < bd) { bd = d; b = s; } }
        if (b) t.end = [b[2], b[3]]; } }
    const vg = (t, v) => (v.bleed ? u * 3.5 : 0) + (t.tag && Math.abs(Math.sin(t.a)) > .7 && !v.v && !v.fly ? u * 1.5 : 0) + span(t, v);
    // the pair of a double block is long, so measure to either half as well
    const ends = v => v.pair ? [v, { x: v.v ? v.x : v.x - v.gap / 2 - u * .5, y: v.v ? v.y - v.gap / 2 - u * .5 : v.y }, { x: v.v ? v.x : v.x + v.gap / 2 + u * .5, y: v.v ? v.y + v.gap / 2 + u * .5 : v.y }] : [v];
    const span = (t, v) => Math.min(...ends(v).map(e => one(t, e))); const one = (t, v) => t.end ? Math.min(gap(t, v.x, v.y) + u, Math.max(0, hyp(t.end[0] - v.x, t.end[1] - v.y) - u * 1.5)) : Math.max(0, gap(t, v.x, v.y) - u * .6);
    const tv = pair(T, V, (t, v) => vg(t, v) / Math.max(1, t.h / u), u * 9), tagOf = new Map([...tv].map(([i, [j]]) => [j, i]));
    V.forEach((v, i) => { v.i = i; }); const lv = pair(L, V, (l, v) => vg(l, v) / Math.max(1, l.h / u) + (tagOf.has(v.i) ? 0 : u * 2), u * 7.5);
    const used = new Set(), out = [];
    L.forEach((l, i) => {
      if (l.pos === 'N') { const m = lv.get(i), t = m && tagOf.get(m[0]); if (t !== undefined) used.add(t); return; }
      const m = lv.get(i), v = m && V[m[0]]; let t = m ? tagOf.get(m[0]) : undefined;
      out.push({ pos: l.pos, l, v, t: t === undefined ? null : T[t], x: v ? v.x : l.cx, y: v ? v.y : l.cy }); if (t !== undefined) used.add(t);
    });
    // no valve shape found beside the letters: take the nearest number nobody else has
    const lone = out.filter(o => !o.t), free = T.map((t, i) => i).filter(i => !used.has(i) && !tv.has(i));
    const p2 = pair(lone, free.map(i => T[i]), (o, t) => o.v ? gap(t, o.x, o.y) : boxGap(o.l, t), u * 5); for (const [i, [j]] of p2) lone[i].t = T[free[j]];
    // a number whose line ends on the box drawn round a group belongs to the locked valve in that box
    { const mine = new Set(out.map(o => o.t)), rest = T.filter(t => t.end && !mine.has(t)), bare = out.filter(o => !o.t && o.v); for (const [i, [j]] of pair(bare, rest, (o, t) => hyp(t.end[0] - o.x, t.end[1] - o.y), u * 18)) { bare[i].t = rest[j]; bare[i].far = 1; } }
    for (const h of hydraulics(pg.text, V, u)) out.push(h);
    // two locked valves in line with one number between them are a double block: one row, two marks
    for (const o of out) if (!o.t && o.v) { let b, bd = u * 9; for (const q of out) if (q.t && q.v && !q.twin && q.pos === o.pos) { const d = hyp(q.x - o.x, q.y - o.y); if (d < bd && Math.min(Math.abs(q.x - o.x), Math.abs(q.y - o.y)) < u * .5) { bd = d; b = q; } } if (b) { o.t = b.t; o.twin = b; } }
    // red pen: a scored-out LO/LC is ignored, and so is anything inside a red as-built cloud
    const red = pg.red || [], long = red.filter(r => hyp(r[0] - r[2], r[1] - r[3]) > u * .9);
    for (const o of out) { const b = o.l; o.struck = long.some(r => { for (let k = .1; k < 1; k += .1) { const x = r[0] + (r[2] - r[0]) * k, y = r[1] + (r[3] - r[1]) * k; if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true; } return false; }); }
    const arcs = red.filter(r => r[4]); if (arcs.length > 7) { const g = new Grid(u * 4), id = new Map(); arcs.forEach(a => g.add(a[0], a[1], a)); let n = 0; const bx = [];
      for (const a of arcs) { if (id.has(a)) continue; const q = [a], b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, n: 0 }; id.set(a, n); while (q.length) { const c = q.pop(); b.n++; b.x0 = Math.min(b.x0, c[0], c[2]); b.x1 = Math.max(b.x1, c[0], c[2]); b.y0 = Math.min(b.y0, c[1], c[3]); b.y1 = Math.max(b.y1, c[1], c[3]); for (const e of g.near(c[2], c[3], u * 4)) if (!id.has(e)) { id.set(e, n); q.push(e); } } bx.push(b); n++; }
      for (const o of out) o.cloud = bx.some(b => b.n > 7 && b.x1 - b.x0 > u * 4 && b.y1 - b.y0 > u * 3 && (b.x1 - b.x0) * (b.y1 - b.y0) < pg.w * pg.h * .2 && o.x > b.x0 && o.x < b.x1 && o.y > b.y0 && o.y < b.y1); }
    // lettering that is drawn but not stored as text, next to a numbered valve with no position read: someone must look
    const look = [], posd = new Set([...lv.values()].map(m => m[0])), g2 = new Grid(u * 2), txt = new Grid(u * 4);
    for (const t of pg.text) for (let x = t.x0; x <= t.x1 + u * 3; x += u * 3) txt.add(Math.min(x, t.x1), t.cy, t);
    for (const s of seg) if (hyp(s[0] - s[2], s[1] - s[3]) < u * 1.15) g2.add((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, s);
    for (const [i, [j]] of tv) { const v = V[j]; if (posd.has(j) || used.has(i)) continue; const R = (v.r || u), S = g2.near(v.x, v.y, R + u * 3.5).filter(s => { const x = (s[0] + s[2]) / 2, y = (s[1] + s[3]) / 2, a = Math.abs(v.v ? x - v.x : y - v.y), b = Math.abs(v.v ? y - v.y : x - v.x); return a > u * 1.15 && a < u * 4.2 && b < u * 2.2; });
      for (const s of S) { const c = S.filter(e => Math.abs(e[0] - s[0]) < u * 1.8 && Math.abs(e[1] - s[1]) < u * 1.8); const xs = c.flatMap(e => [e[0], e[2]]), ys = c.flatMap(e => [e[1], e[3]]), W = Math.max(...xs) - Math.min(...xs), Hh = Math.max(...ys) - Math.min(...ys), curved = c.filter(e => e[4]).length; if (c.length >= 10 && curved >= 4 && Math.max(W, Hh) > u * 1.1 && Math.max(W, Hh) < u * 2.4 && Math.min(W, Hh) > u * .6 && Math.min(W, Hh) < u * 1.3) { look.push({ t: T[i], x: v.x, y: v.y }); break; } } }
    const nc = []; L.forEach((l, i) => { if (l.pos === 'N') { const m = lv.get(i), t = m && tagOf.get(m[0]); if (t !== undefined) nc.push({ tag: T[t].tag, x: V[m[0]].x, y: V[m[0]].y, raw: l.raw }); } });
    const where = T.map((t, i) => { const m = tv.get(i), v = m && V[m[0]]; return { tag: t.tag, x: v ? v.x : t.cx, y: v ? v.y : t.cy, tx: t.cx, ty: t.cy, v: v || null }; });
    return { u, look, nc, where, valves: out, V, T, L, notes };
  }
  root.Reader = { read, clean, bodies, tags, locks, gap, Grid, part, pair, median };
})(typeof module !== 'undefined' ? module.exports : window);

/* The training mark up: colours each pipe by what is in it, shows the flow and the normal valve positions, and adds a legend. */
(function (root) {
  const M = () => Flow.MEDIA, POS = { open: ['Open', '#00a800'], closed: ['Closed', '#ff1a1a'], control: ['Control valve', '#ff9d00'] };
  let S, X; // the drawing on show and the page's own helpers
  const esc = s => X.esc(s), page = () => S.pages[S.n], flow = p => p.flow || (p.flow = p.scan ? null : Flow.read(p.ext, p.seeds || []));
  const used = f => { const m = new Map(); for (const p of f.pipes) { const o = m.get(p.md) || { md: p.md, len: 0, codes: new Set() }; o.len += p.b - p.a; if (p.code) o.codes.add(p.code); m.set(p.md, o); } return [...m.values()].sort((a, b) => b.len - a.len); };

  /* everything that is drawn, once, for both the screen and the PDF */
  function shapes(p, only) {
    const f = flow(p); if (!f) return []; const u = f.u, w = u * 1.15, out = [], dim = md => only && md !== only;
    for (const r of f.pipes) { const c = M()[r.md][1], a = r.v ? [r.c, r.a] : [r.a, r.c], b = r.v ? [r.c, r.b] : [r.b, r.c]; out.push({ k: 'line', pts: [a, b], c, w, dim: dim(r.md) }); }
    for (const l of f.links) if (l.md) out.push({ k: 'line', pts: l.bend || [l.a, l.b], c: M()[l.md][1], w, dim: dim(l.md) });
    for (const r of f.pipes) if (r.dir && r.b - r.a > u * 5) { const L = r.b - r.a, n = Math.max(1, Math.min(4, Math.round(L / (u * 45)))); for (let i = 0; i < n; i++) { const m = r.a + L * (i + .5) / n, s = u * 1.35 * r.dir, h = u * 1.1; if (f.valves.some(v => Math.abs((r.v ? v.x : v.y) - r.c) < u * 2 && Math.abs((r.v ? v.y : v.x) - m) < u * 3)) continue; const q = [[m + s, 0], [m - s * .7, -h], [m - s * .7, h]].map(([z, o]) => r.v ? [r.c + o, z] : [z, r.c + o]); out.push({ k: 'poly', pts: q, c: M()[r.md][1], dim: dim(r.md) }); } }
    for (const v of f.valves) { const s = u * 2.6, c = POS[v.pos][1]; out.push({ k: 'rect', x: v.x - s / 2, y: v.y - s / 2, w: s, h: s, c, solid: !!(v.print || v.hand), lw: u * .42, dim: !!only }); }
    return out;
  }

  /* the legend: rows first, then a clear space to put it in */
  function legend(p) {
    const f = flow(p); if (!f || !f.pipes.length && !f.valves.length) return null;
    if (!p.leg) { const rows = used(f).length + new Set(f.valves.map(v => v.pos + !!(v.print || v.hand))).size + 1, t = p.w / 1190; for (const k of [1.15, 1, .85, .72, .6]) { const W = 178 * k * t, H = (rows * 13 + 44) * k * t, at = clear(p, W, H); if (at) { p.leg = { ...at, k: k * t }; break; } } if (!p.leg) p.leg = { ...clear(p, 178 * .6 * t, (rows * 13 + 44) * .6 * t, 1), k: .6 * t, tight: 1 }; }
    const k = p.leg.k, x = p.leg.x, y = p.leg.y, out = [], T = (s, dx, dy, fs, o = {}) => out.push({ k: 'text', s, x: x + dx * k, y: y + dy * k, fs: fs * k, c: '#1d2b2f', ...o }); let h = 17;
    T('Training mark up', 9, h, 10.5, { bold: 1 }); h += 14;
    for (const m of used(f)) { const c = M()[m.md]; out.push({ k: 'line', pts: [[x + 9 * k, y + (h - 3) * k], [x + 31 * k, y + (h - 3) * k]], c: c[1], w: 5 * k }); T(c[0] + (m.codes.size ? `  (${[...m.codes].sort().join(', ')})` : ''), 37, h, 8); h += 13; }
    out.push({ k: 'line', pts: [[x + 9 * k, y + (h - 3) * k], [x + 31 * k, y + (h - 3) * k]], c: '#8a979b', w: 5 * k }, { k: 'poly', pts: [[27, 0], [17, -4.5], [17, 4.5]].map(([a, b]) => [x + a * k, y + (h - 3 + b) * k]), c: '#55636a' }); T('Direction of flow', 37, h, 8); h += 13;
    for (const [pos, solid, s] of [['open', 1, 'Normally open, as printed'], ['open', 0, 'Normally open, not printed'], ['closed', 1, 'Normally closed, as printed'], ['closed', 0, 'Normally closed, not printed'], ['control', 0, 'Control valve, moves by itself'], ['control', 1, 'Control valve']]) if (f.valves.some(v => v.pos === pos && !!(v.print || v.hand) === !!solid)) { out.push({ k: 'rect', x: x + 15 * k, y: y + (h - 8) * k, w: 10 * k, h: 10 * k, c: POS[pos][1], solid, lw: 1.8 * k }); T(s, 37, h, 8); h += 13; }
    T('For training only. Use the current P&ID for work.', 9, h + 1, 6.6, { c: '#5b6a6f' }); h += 9;
    p.leg.w = 178 * k; p.leg.h = h * k; return { box: { x, y, w: 178 * k, h: h * k, k }, items: out };
  }
  function clear(p, W, H, least) { // look for a space with nothing drawn in it, inside the drawing area
    const z = p.w / 170, nx = Math.ceil(p.w / z), ny = Math.ceil(p.h / z);
    if (!p.busy) { const g = p.busy = new Uint32Array((nx + 1) * (ny + 1)), hit = new Uint8Array(nx * ny), put = (x, y) => { const i = Math.floor(x / z), j = Math.floor(y / z); if (i >= 0 && j >= 0 && i < nx && j < ny) hit[j * nx + i] = 1; };
      for (const L of [p.ext.seg, p.ext.red]) for (const s of L) { const n = Math.ceil(Math.hypot(s[0] - s[2], s[1] - s[3]) / z * 2) || 1; for (let i = 0; i <= n; i++) put(s[0] + (s[2] - s[0]) * i / n, s[1] + (s[3] - s[1]) * i / n); }
      for (const t of p.ext.text) for (let x = t.x0; x <= t.x1 + z / 2; x += z / 2) for (let y = t.y0; y <= t.y1 + z / 2; y += z / 2) put(Math.min(x, t.x1), Math.min(y, t.y1));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[(j + 1) * (nx + 1) + i + 1] = hit[j * nx + i] + g[j * (nx + 1) + i + 1] + g[(j + 1) * (nx + 1) + i] - g[j * (nx + 1) + i]; }
    const g = p.busy, w = Math.ceil(W / z) + 2, h = Math.ceil(H / z) + 2, N = nx + 1, notes = p.ext.text.find(t => /^NOTES:?$/.test(t.s)), right = notes && notes.cx > p.w * .6 ? notes.x0 - p.w * .06 : p.w * .955, low = p.h * .84; let b, bd = 1e9;
    for (let j = Math.ceil(p.h * .035 / z); (j + h) * z < low; j++) for (let i = Math.ceil(p.w * .04 / z); (i + w) * z < right; i++) { const n = g[(j + h) * N + i + w] - g[j * N + i + w] - g[(j + h) * N + i] + g[j * N + i]; if (!least && n) continue; const d = n * 1e4 + (nx - i - w) * .6 + (ny - j - h); if (d < bd) { bd = d; b = { x: (i + 1) * z, y: (j + 1) * z }; } }
    return b || (least ? { x: p.w * .05, y: p.h * .05 } : null);
  }

  // ---------- on the screen ----------
  const svg = o => { const op = o.dim ? ' opacity=".12"' : ''; return o.k === 'line' ? `<polyline points="${o.pts.map(q => q.join()).join(' ')}" fill="none" stroke="${o.c}" stroke-width="${o.w}"${op}/>` : o.k === 'poly' ? `<polygon points="${o.pts.map(q => q.join()).join(' ')}" fill="${o.c}"${op}/>` : o.k === 'rect' ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.solid ? o.c : 'none'}" stroke="${o.c}" stroke-width="${o.lw}"${op}/>` : `<text x="${o.x}" y="${o.y}" font-size="${o.fs}" font-family="Arial,Helvetica,sans-serif" fill="${o.c}"${o.bold ? ' font-weight="700"' : ''}>${esc(o.s)}</text>`; };
  function marks() {
    const p = page(), L = legend(p), sel = S.pick; let h = `<g style="mix-blend-mode:multiply">${shapes(p, S.only).map(svg).join('')}</g>`;
    if (sel && sel.v) { const u = p.flow.u; h += `<circle cx="${sel.v.x}" cy="${sel.v.y}" r="${u * 3.2}" fill="none" stroke="#2a6fdb" stroke-width="${u * .45}"/>`; } else if (sel && sel.r) { const r = sel.r, u = p.flow.u; h += `<rect x="${(r.v ? r.c : r.a) - u}" y="${(r.v ? r.a : r.c) - u}" width="${(r.v ? 0 : r.b - r.a) + u * 2}" height="${(r.v ? r.b - r.a : 0) + u * 2}" rx="${u}" fill="none" stroke="#2a6fdb" stroke-width="${u * .4}"/>`; }
    if (L) h += `<rect x="${L.box.x}" y="${L.box.y}" width="${L.box.w}" height="${L.box.h}" rx="${3 * L.box.k}" fill="#fff" stroke="#1d2b2f" stroke-width="${.8 * L.box.k}"/>${L.items.map(svg).join('')}`; X.$('marks').innerHTML = h;
  }
  const flowsTo = r => { const f = page().flow, d = f.pages.find(d => d.r && d.r.i === r.id); return d && d.say ? d.say.toLowerCase().replace(/\b[a-z]{2,3}\b/g, m => /^(to|of|in|on|at|or|by|and|for|the|gas|oil|sea|air|via|new|pig|low|dry|wet|hot|raw|no)$/.test(m) ? m : m.toUpperCase()).replace(/^./, c => c.toUpperCase()) : ''; };
  function card() {
    const s = S.pick; if (!s) return ''; if (s.v) { const v = s.v; return `<div class="pickc"><h3>${esc(v.tag || 'Valve with no number')}</h3><p>${esc(v.hand ? 'Position set by you.' : v.why + '.')}</p><div class="acts">${Object.entries(POS).map(([k, [n]]) => `<button data-pos="${k}" aria-pressed="${v.pos === k}"${v.pos === k ? ' class="on"' : ''}>${k === 'control' ? 'Control' : n}</button>`).join('')}</div></div>`; }
    const r = s.r, m = r.md && M()[r.md], go = r.md ? flowsTo(r) : '';
    return `<div class="pickc"><h3>${m ? `<i style="background:${m[1]}"></i>${esc(m[0])}` : 'Pipe not coloured'}</h3><p>${m ? esc(m[2] + '.') + (/S$/.test(r.code) && r.code.length === 3 ? ' The S in the line number means sour, so it can contain H2S.' : '') : 'No line number leads to this pipe. Choose what is in it.'}</p>${r.no ? `<p>Line number ${esc(r.no)}</p>` : ''}${go ? `<p>${esc(go)}</p>` : ''}<label>What is in this pipe<select id="tmd">${m ? '' : '<option value="">Choose</option>'}${Object.entries(M()).map(([k, v]) => `<option value="${k}"${k === r.md ? ' selected' : ''}>${esc(v[0])}</option>`).join('')}</select></label></div>`;
  }
  function list() {
    const p = page(), f = flow(p), $ = X.$; $('sum').textContent = 'Training mark up'; $('note').hidden = $('scan').hidden = $('tabs').hidden = $('dxls').hidden = $('blank').hidden = true; $('tabs').innerHTML = '';
    $('dpdf').textContent = 'Download training PDF';
    if (!f) { $('info').textContent = 'This sheet is a scan, so its pipes cannot be followed. Use the original PDF from the drawing system.'; $('list').innerHTML = ''; return; }
    const U = used(f), n = k => f.valves.filter(v => v.pos === k).length;
    $('info').textContent = f.pipes.length ? 'Tap a pipe or valve on the drawing to learn about it or change it. Drag the legend to move it.' : 'No line numbers could be read here, so nothing is coloured. Tap a pipe to say what is in it.';
    $('list').innerHTML = card() + (U.length ? `<h3>In the pipes</h3>${U.map(m => { const c = M()[m.md]; return `<div class="med${S.only === m.md ? ' sel' : ''}"><button class="see" data-md="${m.md}" aria-pressed="${S.only === m.md}"><i style="background:${c[1]}"></i><span><b>${esc(c[0])}</b><small>${esc(c[2])}</small></span></button></div>`; }).join('')}` : '') +
      (f.valves.length ? `<h3>Normal valve positions</h3><div class="vpos">${Object.entries(POS).filter(([k]) => n(k)).map(([k, [t, c]]) => `<p><i style="background:${c}"></i><b>${n(k)}</b> ${k === 'control' ? (n(k) === 1 ? 'control valve' : 'control valves') : t.toLowerCase()}</p>`).join('')}<p class="key">Solid: printed on the drawing. Outline: not printed, so taken from the type of valve. Check those before you rely on them.</p></div>` : '');
  }
  const redo = () => { list(); marks(); };
  function tap(x, y, slack) {
    const f = flow(page()); if (!f) return; let b, bd = Math.max(slack, f.u * 1.5); for (const v of f.valves) { const d = Math.hypot(v.x - x, v.y - y); if (d < bd) { bd = d; b = { v }; } }
    if (!b) { bd = Math.max(slack, f.u); for (const r of [...f.pipes, ...f.bare]) { const d = Math.hypot((r.v ? x : y) - r.c, Math.max(r.a - (r.v ? y : x), 0, (r.v ? y : x) - r.b)); if (d < bd) { bd = d; b = { r }; } } }
    S.pick = b || null; S.only = null; S.at = [x, y]; redo(); if (b) X.$('list').scrollTop = 0;
  }
  function wire() {
    X.$('list').addEventListener('click', e => { if (!S || !X.live()) return; const m = e.target.closest('[data-md]'), q = e.target.closest('[data-pos]'); if (m) { S.only = S.only === m.dataset.md ? null : m.dataset.md; redo(); } else if (q && S.pick?.v) { Object.assign(S.pick.v, { pos: q.dataset.pos, hand: 1 }); S.dirty = true; redo(); } });
    X.$('list').addEventListener('change', e => { if (e.target.id !== 'tmd' || !S || !S.pick?.r || !e.target.value) return; const p = page(), r = S.pick.r, old = p.flow, m = (r.a + r.b) / 2, z = { x: r.v ? r.c : m, y: r.v ? m : r.c, md: e.target.value }; p.seeds = (p.seeds || []).filter(q => Math.hypot(q.x - z.x, q.y - z.y) > 1).concat(z); p.flow = Flow.read(p.ext, p.seeds);
      for (const v of old.valves) if (v.hand) { const n = p.flow.valves.find(q => Math.hypot(q.x - v.x, q.y - v.y) < 1); if (n) Object.assign(n, { pos: v.pos, hand: 1 }); } S.pick = { r: p.flow.pipes.find(q => q.id === r.id) || r }; S.dirty = true; if (p.leg && !p.leg.own) p.leg = null; redo(); });
  }

  // ---------- the PDF ----------
  async function pdf() {
    await Exporter.load('lib/pdf-lib.min.js'); const { PDFDocument, rgb, BlendMode, StandardFonts, degrees, LineCapStyle } = PDFLib, doc = await PDFDocument.load(S.bytes), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), col = h => rgb(...[1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255));
    doc.getPages().forEach((pg, n) => {
      const p = S.pages[n]; if (p.scan) return; const vp = p.vp, put = q => vp.convertToPdfPoint(q[0], q[1]), H = pg.getHeight();
      const draw = (o, mode) => { const c = col(o.c), blendMode = mode;
        if (o.k === 'line') for (let i = 1; i < o.pts.length; i++) { const a = put(o.pts[i - 1]), b = put(o.pts[i]); pg.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: o.w, color: c, blendMode, lineCap: o.pts.length > 2 ? LineCapStyle.Round : LineCapStyle.Butt }); }
        else if (o.k === 'poly') { const q = o.pts.map(put); pg.drawSvgPath('M' + q.map(([x, y]) => `${x} ${-y}`).join('L') + 'Z', { x: 0, y: 0, color: c, blendMode }); }
        else if (o.k === 'rect') { const a = put([o.x, o.y]), b = put([o.x + o.w, o.y + o.h]), g = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) }; pg.drawRectangle(o.solid ? { ...g, color: c, blendMode } : { ...g, borderColor: c, borderWidth: o.lw, blendMode }); }
        else { const a = put([o.x, o.y]); pg.drawText(o.s, { x: a[0], y: a[1], size: o.fs, font: o.bold ? bold : font, color: c, rotate: degrees(vp.rotation) }); } };
      for (const o of shapes(p)) draw(o, BlendMode.Multiply); const L = legend(p); if (!L) return; const a = put([L.box.x, L.box.y]), b = put([L.box.x + L.box.w, L.box.y + L.box.h]);
      pg.drawRectangle({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]), color: rgb(1, 1, 1), borderColor: col('#1d2b2f'), borderWidth: .8 * L.box.k }); for (const o of L.items) draw(o);
    });
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
  root.Train = { init(x) { X = x; wire(); }, show(s) { S = s; }, list, marks, tap, pdf, onLegend(x, y) { const l = page().leg; return l && x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h ? l : null; } };
})(window);

/* The training mark up: colours each pipe by what is in it, shows the flow and the normal valve positions, and adds a legend. */
(function (root) {
  const M = () => Flow.MEDIA, POS = { open: ['Open', '#12a150'], closed: ['Closed', '#e5262f'], control: ['Control valve', '#f08a00'] };
  const VEIL = .3; // the drawing itself is lightened so the colours lead
  let S, X; // the drawing on show and the page's own helpers
  const esc = s => X.esc(s), page = () => S.pages[S.n], flow = p => p.flow || (p.flow = p.scan ? null : Flow.read(p.ext, p.seeds || []));
  const used = f => { const m = new Map(); for (const p of f.pipes) { const o = m.get(p.md) || { md: p.md, len: 0, codes: new Set() }; o.len += p.b - p.a; if (p.code) o.codes.add(p.code); m.set(p.md, o); } return [...m.values()].sort((a, b) => b.len - a.len); };

  const deep = (c, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
  /* everything that is drawn, once, for both the screen and the PDF. mode m: laid over the drawing so its lines still show */
  function shapes(p, only) {
    const f = flow(p); if (!f) return []; const u = f.u, out = [], by = new Map(), dim = md => only && md !== only;
    const add = (md, w, pts) => { const k = md + w; (by.get(k) ?? by.set(k, { k: 'path', m: 1, md, c: M()[md][1], w, subs: [], dim: dim(md) }).get(k)).subs.push(pts); };
    out.push({ k: 'veil', x: 0, y: 0, w: p.w, h: p.h });
    for (const d of f.pages) { const md = d.r && (f.pipes.find(q => q.id === d.r.i) || {}).md; if (md) out.push({ k: 'poly', m: 1, pts: d.poly, c: M()[md][1], op: .3, dim: dim(md) }); }
    for (const r of f.pipes) add(r.md, r.tube ? u * .8 : u * 1.2, r.v ? [[r.c, r.a], [r.c, r.b]] : [[r.a, r.c], [r.b, r.c]]);
    for (const l of f.links) if (l.md) add(l.md, u * 1.2, l.bend || [l.a, l.b]);
    out.push(...by.values());
    for (const r of f.pipes) if (r.dir && r.b - r.a > u * 6) { const L = r.b - r.a, n = Math.max(1, Math.min(4, Math.round(L / (u * 55)))); for (let i = 0; i < n; i++) { const m = r.a + L * (i + .5) / n, s = u * 1.5 * r.dir, h = u * 1.15; if (f.valves.some(v => Math.abs((r.v ? v.x : v.y) - r.c) < u * 2 && Math.abs((r.v ? v.y : v.x) - m) < u * 4)) continue; const q = [[m + s, 0], [m - s * .75, -h], [m - s * .3, 0], [m - s * .75, h]].map(([z, o]) => r.v ? [r.c + o, z] : [z, r.c + o]); out.push({ k: 'poly', pts: q, c: deep(M()[r.md][1], .62), edge: '#ffffff', lw: u * .3, dim: dim(r.md) }); } }
    for (const v of f.valves) out.push(...badge(v.x, v.y, u * 1.55, v.pos, v.pos !== 'control' && !!(v.print || v.hand), u * .4, !!only));
    return out;
  }
  const badge = (x, y, r, pos, solid, lw, dim) => { const c = POS[pos][1]; return [{ k: 'dot', m: 1, x, y, r, c, op: solid ? .5 : .1, dim }, { k: 'ring', x, y, r, c, lw, dim }]; };

  /* the legend: rows first, then a clear space to put it in */
  const KEYS = [['open', 1, 'Open'], ['open', 0, 'Open, assumed'], ['closed', 1, 'Closed'], ['closed', 0, 'Closed, assumed'], ['control', 0, 'Control valve']], LW = 210;
  function legend(p) {
    const f = flow(p); if (!f || !f.pipes.length && !f.valves.length) return null; const U = used(f), keys = KEYS.filter(([pos, solid]) => f.valves.some(v => v.pos === pos && (pos === 'control' || !!(v.print || v.hand) === !!solid))), two = Math.ceil(keys.length / 2), tall = 30 + (U.length ? 17 + (U.length + 1) * 14 : 0) + (keys.length ? 19 + two * 15 : 0) + 25;
    if (!p.leg) { const t = p.w / 1190; for (const [k, z] of [[1.15], [1], [.88], [.76], [.86, 1], [.76, 1], [.64], [.56]]) { const at = clear(p, LW * k * t, tall * k * t, 0, z); if (at) { p.leg = { ...at, k: k * t }; break; } } if (!p.leg) p.leg = { ...clear(p, LW * .56 * t, tall * .56 * t, 1), k: .56 * t, tight: 1 }; }
    const k = p.leg.k, x = p.leg.x, y = p.leg.y, out = [], ink = '#14262e', soft = '#61727a', T = (s, dx, dy, fs, o = {}) => out.push({ k: 'text', s, x: x + dx * k, y: y + dy * k, fs: fs * k, c: ink, ...o }), rule = (h, c = '#dfe6e9') => out.push({ k: 'path', c, w: .6 * k, subs: [[[x + 12 * k, y + h * k], [x + (LW - 12) * k, y + h * k]]] }), pipe = (c, h) => out.push({ k: 'path', c, w: 5.4 * k, subs: [[[x + 15 * k, y + h * k], [x + 33 * k, y + h * k]]] }, { k: 'path', c: deep(c, .35), w: .9 * k, subs: [[[x + 15 * k, y + h * k], [x + 33 * k, y + h * k]]] });
    out.push({ k: 'box', x, y, w: LW * k, h: tall * k, c: '#ffffff', edge: '#c5d0d5', lw: .7 * k }, { k: 'box', x, y, w: LW * k, h: 24 * k, c: '#0b2c40' }); T('Flow and valve guide', 12, 15.8, 10.5, { bold: 1, c: '#ffffff' }); out.push({ k: 'text', s: 'TRAINING', x: x + (LW - 12) * k, y: y + 15.4 * k, fs: 6.4 * k, c: '#9fc3d4', bold: 1, right: 1 });
    let h = 37; if (U.length) { T('WHAT IS IN THE PIPE', 12, h, 6.2, { bold: 1, c: soft }); h += 14; for (const m of U) { const c = M()[m.md]; pipe(c[1], h - 2.8); T(c[0], 42, h, 8.4); if (m.codes.size) { const s = [...m.codes].sort(); out.push({ k: 'text', s: s.slice(0, 5).join('  ') + (s.length > 5 ? ' ...' : ''), x: x + (LW - 12) * k, y: y + h * k, fs: 7 * k, c: soft, right: 1 }); } h += 14; }
      out.push({ k: 'path', c: '#aebbc1', w: 5.4 * k, subs: [[[x + 15 * k, y + (h - 2.8) * k], [x + 33 * k, y + (h - 2.8) * k]]] }, { k: 'poly', pts: [[31, 0], [19, -5], [22.5, 0], [19, 5]].map(([a, b]) => [x + a * k, y + (h - 2.8 + b) * k]), c: '#3d4f57', edge: '#ffffff', lw: 1 * k }); T('Direction of flow', 42, h, 8.4); h += 14; }
    if (keys.length) { rule(h - 5); h += 8; T('NORMAL VALVE POSITION', 12, h, 6.2, { bold: 1, c: soft }); h += 14; keys.forEach(([pos, solid, s], i) => { const col = i % two, dx = i < two ? 0 : 97, yy = h + col * 15; out.push(...badge(x + (19 + dx) * k, y + (yy - 3) * k, 5 * k, pos, solid, 1.3 * k)); T(s, 30 + dx, yy, 8); }); h += two * 15; }
    rule(h - 5); T('Assumed: not printed on the drawing. For training only, not for work.', 12, h + 6, 5.7, { c: soft });
    p.leg.w = LW * k; p.leg.h = tall * k; return { box: { x, y, w: LW * k, h: tall * k, k }, items: out };
  }
  function clear(p, W, H, least, all) { // look for a space with nothing drawn in it, inside the drawing area
    const z = p.w / 170, nx = Math.ceil(p.w / z), ny = Math.ceil(p.h / z);
    if (!p.busy) { const g = p.busy = new Uint32Array((nx + 1) * (ny + 1)), hit = new Uint8Array(nx * ny), put = (x, y, w = 1) => { const i = Math.floor(x / z), j = Math.floor(y / z); if (i >= 0 && j >= 0 && i < nx && j < ny) hit[j * nx + i] = w; };
      for (const L of [p.ext.seg, p.ext.red]) for (const s of L) { const n = Math.ceil(Math.hypot(s[0] - s[2], s[1] - s[3]) / z * 2) || 1; for (let i = 0; i <= n; i++) put(s[0] + (s[2] - s[0]) * i / n, s[1] + (s[3] - s[1]) * i / n); }
      for (const t of p.ext.text) for (let x = t.x0; x <= t.x1 + z / 2; x += z / 2) for (let y = t.y0; y <= t.y1 + z / 2; y += z / 2) put(Math.min(x, t.x1), Math.min(y, t.y1), 5);
      const F = flow(p); for (const r of F ? F.pipes : []) for (let q = r.a; q <= r.b; q += z / 2) { const i = Math.floor((r.v ? r.c : q) / z), j = Math.floor((r.v ? q : r.c) / z); if (i >= 0 && j >= 0 && i < nx && j < ny) hit[j * nx + i] = 15; } // a pipe is the last thing to cover
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[(j + 1) * (nx + 1) + i + 1] = hit[j * nx + i] + g[j * (nx + 1) + i + 1] + g[(j + 1) * (nx + 1) + i] - g[j * (nx + 1) + i]; }
    const g = p.busy, w = Math.ceil(W / z) + 2, h = Math.ceil(H / z) + 2, N = nx + 1, notes = p.ext.text.find(t => /^NOTES:?$/.test(t.s)), right = !all && notes && notes.cx > p.w * .6 ? notes.x0 - p.w * .06 : p.w * .955, low = p.h * .84; let b, bd = 1e9;
    for (let j = Math.ceil(p.h * .035 / z); (j + h) * z < low; j++) for (let i = Math.ceil(p.w * .04 / z); (i + w) * z < right; i++) { const n = g[(j + h) * N + i + w] - g[j * N + i + w] - g[(j + h) * N + i] + g[j * N + i]; if (!least && n) continue; const d = n * 1e4 + (nx - i - w) * .6 + (ny - j - h); if (d < bd) { bd = d; b = { x: (i + 1) * z, y: (j + 1) * z }; } }
    return b || (least ? { x: p.w * .05, y: p.h * .05 } : null);
  }

  // ---------- on the screen ----------
  const P2 = q => q.map(z => z.map(n => +n.toFixed(2)).join()).join(' ');
  const svg = o => { const op = o.dim ? ' opacity=".12"' : '', fo = o.op ? ` fill-opacity="${o.op}"` : '', st = o.edge ? ` stroke="${o.edge}" stroke-width="${o.lw}" stroke-linejoin="round"` : ''; switch (o.k) {
    case 'veil': return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#fff" opacity="${VEIL}"/>`;
    case 'path': return `<path d="${o.subs.map(s => 'M' + P2(s)).join('')}" fill="none" stroke="${o.c}" stroke-width="${o.w}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
    case 'poly': return `<polygon points="${P2(o.pts)}" fill="${o.c}"${fo}${st}${op}/>`;
    case 'dot': return `<circle cx="${o.x}" cy="${o.y}" r="${o.r}" fill="${o.c}"${fo}${op}/>`;
    case 'ring': return `<circle cx="${o.x}" cy="${o.y}" r="${o.r}" fill="none" stroke="${o.c}" stroke-width="${o.lw}"${op}/>`;
    case 'box': return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.c}"${st}/>`;
    default: return `<text x="${o.x}" y="${o.y}" font-size="${o.fs}" font-family="Arial,Helvetica,sans-serif" fill="${o.c}"${o.right ? ' text-anchor="end"' : ''}${o.bold ? ' font-weight="700"' : ''}>${esc(o.s)}</text>`; } };
  function marks() {
    const p = page(), L = legend(p), sel = S.pick, A = shapes(p, S.only), f = p.flow; let h = A.filter(o => o.k === 'veil').map(svg).join('') + `<g style="mix-blend-mode:multiply">${A.filter(o => o.m).map(svg).join('')}</g>` + A.filter(o => !o.m && o.k !== 'veil').map(svg).join('');
    if (f && !S.only) h += f.groups.flat().map(r => `<line x1="${r.v ? r.c : r.a}" y1="${r.v ? r.a : r.c}" x2="${r.v ? r.c : r.b}" y2="${r.v ? r.b : r.c}" stroke="#5f6f77" stroke-opacity=".55" stroke-width="${f.u * 1.1}" stroke-dasharray="${f.u * 1.6} ${f.u * 1.1}"/>`).join('');
    if (sel && sel.v) { const u = f.u; h += `<circle cx="${sel.v.x}" cy="${sel.v.y}" r="${u * 3.2}" fill="none" stroke="#2a6fdb" stroke-width="${u * .45}"/>`; } else if (sel && sel.r) { const r = sel.r, u = f.u; h += `<rect x="${(r.v ? r.c : r.a) - u}" y="${(r.v ? r.a : r.c) - u}" width="${(r.v ? 0 : r.b - r.a) + u * 2}" height="${(r.v ? r.b - r.a : 0) + u * 2}" rx="${u}" fill="none" stroke="#2a6fdb" stroke-width="${u * .4}"/>`; }
    if (L) h += L.items.map(svg).join(''); X.$('marks').innerHTML = h;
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
      ((f.missing.length || f.groups.length) ? `<h3>Not coloured</h3><div class="vpos">${f.missing.map(m => `<p class="key">${esc(M()[m][0])} is printed on this drawing, but the tool could not find its pipe. Tap the pipe to set it.</p>`).join('')}${f.groups.length ? `<p class="key">${f.groups.length === 1 ? 'One pipe has' : f.groups.length + ' pipes have'} nothing printed that says what is inside. Dashed grey on screen, left out of the PDF.</p><button class="btn soft" data-next="1">Show ${f.groups.length === 1 ? 'it' : 'the next one'}</button>` : ''}</div>` : '') +
      (f.valves.length ? `<h3>Normal valve positions</h3><div class="vpos">${Object.entries(POS).filter(([k]) => n(k)).map(([k, [t, c]]) => `<p><i style="background:${c}"></i><b>${n(k)}</b> ${k === 'control' ? (n(k) === 1 ? 'control valve' : 'control valves') : t.toLowerCase()}</p>`).join('')}<p class="key">Filled: printed on the drawing. Ring only: not printed, so assumed from the type of valve. Check those before you rely on them.</p></div>` : '');
  }
  const redo = () => { list(); marks(); };
  function tap(x, y, slack) {
    const f = flow(page()); if (!f) return; let b, bd = Math.max(slack, f.u * 1.5); for (const v of f.valves) { const d = Math.hypot(v.x - x, v.y - y); if (d < bd) { bd = d; b = { v }; } }
    if (!b) { bd = Math.max(slack, f.u); for (const r of [...f.pipes, ...f.bare]) { const d = Math.hypot((r.v ? x : y) - r.c, Math.max(r.a - (r.v ? y : x), 0, (r.v ? y : x) - r.b)); if (d < bd) { bd = d; b = { r }; } } }
    S.pick = b || null; S.only = null; S.at = [x, y]; redo(); if (b) X.$('list').scrollTop = 0;
  }
  function wire() {
    X.$('list').addEventListener('click', e => { if (!S || !X.live()) return; const m = e.target.closest('[data-md]'), q = e.target.closest('[data-pos]'); if (e.target.closest('[data-next]')) { const g = flow(page()).groups; S.gi = ((S.gi ?? -1) + 1) % g.length; S.only = null; S.pick = { r: g[S.gi][0] }; redo(); X.$('list').scrollTop = 0; } else if (m) { S.only = S.only === m.dataset.md ? null : m.dataset.md; redo(); } else if (q && S.pick?.v) { Object.assign(S.pick.v, { pos: q.dataset.pos, hand: 1 }); S.dirty = true; redo(); } });
    X.$('list').addEventListener('change', e => { if (e.target.id !== 'tmd' || !S || !S.pick?.r || !e.target.value) return; const p = page(), r = S.pick.r, old = p.flow, m = (r.a + r.b) / 2, z = { x: r.v ? r.c : m, y: r.v ? m : r.c, md: e.target.value }; p.seeds = (p.seeds || []).filter(q => Math.hypot(q.x - z.x, q.y - z.y) > 1).concat(z); p.flow = Flow.read(p.ext, p.seeds);
      for (const v of old.valves) if (v.hand) { const n = p.flow.valves.find(q => Math.hypot(q.x - v.x, q.y - v.y) < 1); if (n) Object.assign(n, { pos: v.pos, hand: 1 }); } S.pick = { r: p.flow.pipes.find(q => q.id === r.id) || r }; S.dirty = true; if (p.leg && !p.leg.own) p.leg = null; redo(); });
  }

  // ---------- the PDF ----------
  async function pdf() {
    await Exporter.load('lib/pdf-lib.min.js'); const { PDFDocument, rgb, StandardFonts, degrees } = PDFLib, doc = await PDFDocument.load(S.bytes), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), col = h => rgb(...[1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255));
    doc.getPages().forEach((pg, n) => {
      const p = S.pages[n]; if (p.scan) return; const vp = p.vp, put = q => vp.convertToPdfPoint(q[0], q[1]);
      const D = PDFLib, num = n => D.PDFNumber.of(+n.toFixed(3)), gs = new Map(), state = (op, m) => { const k = op + (m ? 'm' : 'n'); if (!gs.has(k)) gs.set(k, pg.node.newExtGState('Tr', doc.context.obj({ Type: 'ExtGState', ca: op, CA: op, BM: m ? 'Multiply' : 'Normal' }))); return gs.get(k); };
      const op = (name, ...a) => D.PDFOperator.of(name, a.map(v => typeof v === 'number' ? num(v) : v)), rg = (n, c) => { const q = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16) / 255); return op(n, ...q); }, line = (q, close) => [...q.map((z, i) => op(i ? 'l' : 'm', ...put(z))), ...(close ? [op('h')] : [])];
      const circ = o => { const r = o.r, c = r * .5523, z = (a, b) => put([o.x + a, o.y + b]); return [op('m', ...z(r, 0)), op('c', ...z(r, c), ...z(c, r), ...z(0, r)), op('c', ...z(-c, r), ...z(-r, c), ...z(-r, 0)), op('c', ...z(-r, -c), ...z(-c, -r), ...z(0, -r)), op('c', ...z(c, -r), ...z(r, -c), ...z(r, 0)), op('h')]; }, rect = o => line([[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]], 1);
      const draw = o => { if (o.k === 'text') { const f = o.bold ? bold : font, x = o.right ? o.x - f.widthOfTextAtSize(o.s, o.fs) : o.x, a = put([x, o.y]); pg.drawText(o.s, { x: a[0], y: a[1], size: o.fs, font: f, color: col(o.c), rotate: degrees(vp.rotation) }); return; }
        const L = [op('q'), op('gs', state(o.k === 'veil' ? VEIL : o.op || 1, o.m))], C = o.k === 'veil' ? '#ffffff' : o.c; if (o.k === 'path' || o.k === 'ring') L.push(rg('RG', C), op('w', o.k === 'ring' ? o.lw : o.w), op('J', 1), op('j', 1), ...(o.k === 'ring' ? circ(o) : o.subs.flatMap(s => line(s))), op('S')); else { L.push(rg('rg', C)); if (o.edge) L.push(rg('RG', o.edge), op('w', o.lw), op('j', 1)); L.push(...(o.k === 'dot' ? circ(o) : o.k === 'poly' ? line(o.pts, 1) : rect(o)), op(o.edge ? 'B' : 'f')); } pg.pushOperators(...L, op('Q')); };
      const A = shapes(p); for (const o of [...A.filter(o => o.k === 'veil'), ...A.filter(o => o.m), ...A.filter(o => !o.m && o.k !== 'veil')]) draw(o); const L = legend(p); if (L) for (const o of L.items) draw(o);
    });
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
  root.Train = { init(x) { X = x; wire(); }, show(s) { S = s; }, list, marks, tap, pdf, onLegend(x, y) { const l = page().leg; return l && x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h ? l : null; } };
})(window);

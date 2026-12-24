{
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  let toastT = 0; // one message at a time, with at most one thing to press
  const say = (t, o = {}) => { clearTimeout(toastT); $('toast').hidden = !t; $('msg').textContent = t || ''; $('act').hidden = !o.act; $('msgx').hidden = !!o.act; if (o.act) { $('act').textContent = o.act; $('act').onclick = () => { say(''); o.go(); }; } if (t) toastT = setTimeout(() => say(''), o.ms || 9000); }; $('msgx').onclick = () => say('');
  const hold = t => { $('wait').hidden = !t; $('waitt').textContent = t || ''; };
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', document.baseURI).href;
  const cap = {}; let S = null, busy = false;
  if (window.claude?.use) { claude.use('downloads').then(x => cap.downloads = x); claude.use('sample').then(x => { cap.sample = x; if (S) scanCard(); }); }

  // ---------- opening a drawing ----------
  async function open(file, train) {
    const bytes = new Uint8Array(await file.arrayBuffer()), pdf = await pdfjsLib.getDocument({ data: bytes.slice(), verbosity: 0 }).promise, pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      hold(pdf.numPages > 1 ? `Reading sheet ${n} of ${pdf.numPages}` : 'Reading the drawing'); await new Promise(r => setTimeout(r, 20));
      const page = await pdf.getPage(n), ext = await Extract.extract(page, pdfjsLib), scan = ext.text.length < 60;
      const read = scan || train ? { u: Math.min(ext.w, ext.h) / 240, look: [], nc: [], where: [], valves: [] } : Reader.read(ext);
      pages.push({ ext: train ? ext : null, page, w: ext.w, h: ext.h, vp: page.getViewport({ scale: 1 }), blocks: ext.blocks, scan, read, tb: scan ? null : Compare.titleBlock(ext) });
    }
    return { file, bytes, pdf, pages };
  }
  const failed = e => { console.error(e); say(e.name === 'PasswordException' ? 'This PDF is protected with a password, so it cannot be read.' : 'This file could not be read. Choose a PDF drawing.'); };
  async function start(file, train) {
    if (busy) return; busy = true; say(''); hold('Opening the drawing');
    try {
      const D = await open(file, train);
      const tb = (D.pages.find(p => p.tb) || {}).tb, named = Compare.fromName(file.name);
      S = { ...D, train: !!train, items: [], prevD: null, no: tb ? tb.no : named || file.name.replace(/\.pdf$/i, ''), rev: tb ? tb.rev : '', n: 0, sel: null, k: 1, x: 0, y: 0, note: '', undo: [] };
      if (tb && named && tb.no !== named) S.note = `The title block reads ${tb.no}, but the file is named ${named}. Using ${S.no}. You can change it at the top.`;
      $('no').value = S.no; $('rev').value = S.rev; if (train) Train.show(S); screen(true); if (train) list(); else await compare(); showPage(0, true);
    } catch (e) { failed(e); }
    hold(''); busy = false;
  }
  async function earlier(file) {
    if (busy || !S || S.train) return; busy = true; hold('Opening the earlier revision');
    try { const P = await open(file); S.prevD = P; if (prevMap()) { await compare(); say('Compared with the earlier revision.'); } else { S.prevD = null; say('The earlier revision is a scan, so it cannot be compared.'); } } catch (e) { failed(e); }
    hold(''); busy = false;
  }
  function screen(on) { $('start').hidden = on; $('name').hidden = on; $('work').hidden = !on; $('again').hidden = !on; $('ident').hidden = !on; document.body.classList.toggle('busy', on); const t = !!(on && S && S.train); document.body.classList.toggle('train', t); $('addp').hidden = $('dxls').hidden = $('tabs').hidden = t; if (on && !t) $('dpdf').textContent = 'Download marked PDF'; }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (S) { unplace(); pick(null); } } if ((e.ctrlKey || e.metaKey) && e.key === 'z' && S && !S.train && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); back(); } });
  const prevMap = () => { const P = S.prevD; if (!P || P.pages.every(p => p.scan)) return null; const m = new Map(); for (const p of P.pages) for (const v of p.read.valves) if (v.t) m.set(v.t.tag, v.pos); return m; };

  async function compare() {
    const old = S.items || [], done = new Set((S.undo || []).map(u => u.i)); // valves already decided, moved, numbered or added stay as they were
    S.base = prevMap(); S.items = Compare.build(S.pages.map(p => p.read), S.base); S.sel = null; S.dirty = done.size > 0;
    if (S.pages.some(p => p.scan && !p.done)) for (const i of S.items) if (i.kind === 'gone') i.why = ['On the earlier revision. Not looked for yet, because this drawing is a scan'];
    const at = i => i.marks.length ? [i.page, i.marks[0].x, i.marks[0].y].join() : i.tag;
    for (const i of S.items) { i.tag0 = i.tag; i.at0 = at(i); }
    for (const o of old) if (done.has(o)) {
      let i = S.items.find(q => q.at0 === o.at0); const twin = S.items.find(q => q !== i && q.kind === 'gone' && q.tag === o.tag);
      if (twin) S.items.splice(S.items.indexOf(twin), 1);
      if (!i) { if (o.kind !== 'hand') continue; i = { ...o, id: Math.max(0, ...S.items.map(q => q.id)) + 1 }; S.items.push(i); }
      Object.assign(i, { tag: o.tag, pos: o.pos, on: o.on, marks: o.marks, page: o.page, ok: o.ok, label: o.label }); if (S.base && S.base.has(i.tag)) { i.was = S.base.get(i.tag); i.tag0 = i.tag; }
    }
    S.undo = []; S.tab = todo().length ? 'review' : S.base && S.items.some(changed) ? 'changes' : 'all'; list(); marks(); scanCard();
  }

  // ---------- list ----------
  const open1 = i => !i.ok && (i.on === null || i.kind === 'look'); // still wants a look
  const todo = () => S.items.filter(open1), changed = i => i.on === false ? !!i.was : i.on && (!i.was || i.was !== i.pos || i.tag !== i.tag0);
  const order = (a, b) => a.page - b.page || (a.tag < b.tag ? -1 : 1);
  const counts = () => { const on = S.items.filter(i => i.on); return { on, lo: on.filter(i => i.pos === 'LO').length, lc: on.filter(i => i.pos === 'LC').length, ask: S.items.filter(i => i.on === null).length }; };
  function list() {
    if (S.train) return Train.list();
    const c = counts(), T = { review: todo(), changes: S.items.filter(i => !open1(i) && changed(i)), all: S.items.filter(i => i.on) }, off = S.items.filter(i => i.on === false && !open1(i)), unread = S.pages.some(p => p.scan && !p.done);
    $('sum').innerHTML = `${c.on.length} ${c.on.length === 1 ? 'valve' : 'valves'} <span class="pos LO">${c.lo} LO</span><span class="pos LC">${c.lc} LC</span>`;
    $('info').innerHTML = S.base ? 'Compared with the earlier revision.' : '<button class="link" id="addprev">Compare with an earlier revision</button>'; if ($('addprev')) $('addprev').onclick = () => $('f2').click();
    $('note').hidden = !S.note; $('note').textContent = S.note;
    $('tabs').innerHTML = [['review', 'Review'], ...(S.base ? [['changes', 'Changes']] : []), ['all', 'All']].map(([k, n]) => `<button data-t="${k}" aria-pressed="${S.tab === k}">${n} <span>${T[k].length}</span></button>`).join('');
    const none = { review: unread ? 'The scan has not been read yet.' : 'Nothing to review.', changes: unread ? 'The scan has not been read yet.' : 'No changes.', all: 'No valves marked.' }[S.tab], rows = L => L.sort(order).map(row).join('');
    $('list').innerHTML = (T[S.tab].length ? rows(T[S.tab]) : `<p class="none">${none}</p>`) + (S.tab === 'all' && off.length ? `<h3>Left out</h3>${rows(off)}` : '');
    const empty = S.pages.map((p, n) => n).filter(n => !S.items.some(i => i.on && i.marks.some(m => m.page === n))); S.empty = empty.length < S.pages.length ? empty : [];
    const k = S.empty.length, them = k === 1 ? 'sheet' : 'sheets'; $('blank').hidden = !k; $('blankt').textContent = S.skip !== false ? `${k} ${them} with no LO/LC will be left out of the PDF.` : `All sheets stay in the PDF, ${k} with no LO/LC.`; $('skip').textContent = S.skip !== false ? `Keep ${k === 1 ? 'it' : 'them'}` : `Leave ${k === 1 ? 'it' : 'them'} out`;
  }
  $('skip').onclick = () => { S.skip = S.skip === false; list(); };
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) { S.tab = b.dataset.t; list(); $('list').scrollTop = 0; } };
  const state = i => i.on === false ? (i.was ? 'Removed' : 'Left out') : i.on === null ? '' : !i.was ? (S.base ? 'New' : '') : i.was !== i.pos ? 'Was ' + i.was : i.tag !== i.tag0 ? 'Renumbered' : '';
  const btn = (a, t, on) => `<button data-a="${a}" ${on ? 'class="on"' : ''}>${t}</button>`;
  function row(i) {
    const sel = S.sel === i, rev = open1(i), why = i.why.map(w => w + '.').join(' '); let b = '';
    if (rev && i.kind === 'changed') b = btn('LO', 'Mark LO') + btn('LC', 'Mark LC') + btn('off', 'Leave out');
    else if (rev && i.was) b = btn('on', i.marks.length ? 'Keep' : 'Keep, show where') + btn('off', 'Removed');
    else if (rev && i.kind === 'look') b = btn('LO', 'LO') + btn('LC', 'LC') + btn('off', 'Neither');
    else if (rev) b = btn('on', 'Mark ' + i.pos) + btn('off', 'Leave out');
    else if (sel) b = (i.marks.length ? btn('LO', 'LO', i.on && i.pos === 'LO') + btn('LC', 'LC', i.on && i.pos === 'LC') : btn('on', 'Keep, show where')) + btn('off', i.was ? 'Removed' : 'Leave out', i.on === false);
    if ((sel || rev && i.kind === 'bare') && i.marks.length) b = `<label>Valve number<input type="text" class="etag" id="etag${i.id}" value="${esc(i.tag)}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>` + b;
    const st = state(i), sh = S.pages.length > 1 && i.marks.length ? `Sheet ${i.page + 1}` : '';
    return `<div class="row ${sel ? 'sel' : ''} ${rev ? 'rev' : ''} ${i.on === false && !rev ? 'off' : ''}" id="r${i.id}" data-i="${i.id}"><button class="see" data-a="see"><span class="pos ${i.pos}">${i.pos}</span><span class="tag">${esc(i.tag)}</span><i>${[st, sh].filter(Boolean).join(' · ')}</i></button>${why && (rev || sel) ? `<p>${esc(why)}</p>` : ''}${b ? `<div class="acts">${b}</div>` : ''}</div>`;
  }
  const keep = i => say('') || S.undo.push({ i, was: { ...i, why: [...i.why], marks: i.marks.map(m => ({ ...m })) }, tab: S.tab, n: S.items.includes(i) });
  function back() { const u = S.undo.pop(); if (!u) return; if (u.n) { for (const k in u.i) delete u.i[k]; Object.assign(u.i, u.was); if (u.gone) S.items.push(u.gone); } else S.items = S.items.filter(q => q !== u.i); S.tab = u.tab; pick(u.n ? u.i : null, true); }
  $('list').onclick = e => {
    const b = e.target.closest('button'), r = e.target.closest('.row'); if (!b || !r) return; const i = S.items.find(q => q.id == r.dataset.i), a = b.dataset.a; if (!i) return;
    if (a === 'see') return pick(S.sel === i ? null : i, true);
    if (a === 'on' && !i.marks.length) return placing(i, `Tap where ${i.tag} is`);
    const rev = open1(i), at = todo().sort(order).indexOf(i); keep(i); i.ok = 1; if (a === 'off') i.on = false; else { i.on = true; if (a !== 'on') { i.pos = a; } }
    S.dirty = true; if (rev) return next(at, i); S.sel = i; refresh();
  };
  function next(at, i) { // on to the one after it, so a review is one press a valve
    const L = todo().sort(order), n = L[Math.min(at, L.length - 1)], t = `${i.tag} ${i.on ? 'marked ' + i.pos : i.was ? 'removed' : 'left out'}.`; if (!n && S.tab === 'review') S.tab = S.base && S.items.some(changed) ? 'changes' : 'all';
    pick(S.tab === 'review' ? n || null : i, true); if (!n) whole(); say(n ? t : t + ' Review finished.', { act: 'Undo', go: back, ms: 6000 });
  }
  function refresh() { const y = $('list').scrollTop; list(); $('list').scrollTop = y; marks(); }
  function pick(i, zoomTo) {
    if (S.train) { S.pick = S.only = null; Train.list(); return Train.marks(); }
    S.sel = i; if (i && zoomTo && i.marks.length) { const m = i.marks[0], r = $('view').getBoundingClientRect(); if (m.page !== S.n) showPage(m.page); S.k = Math.min(r.width, r.height * 1.3) / (i.u * 62); S.x = r.width / 2 - m.x * S.k; S.y = r.height / 2 - m.y * S.k; moved(); }
    if (i && !$('r' + i.id) || i && !zoomTo) { if (!(S.tab === 'review' && open1(i)) && !(S.tab === 'changes' && changed(i))) S.tab = 'all'; } refresh(); if (i) $('r' + i.id)?.scrollIntoView({ block: 'nearest' });
  }
  const later = () => setTimeout(() => { if (S && !document.activeElement?.matches('.etag')) refresh(); }, 250); // let a press on the next button land first
  $('list').addEventListener('change', e => {
    if (!e.target.matches('.etag')) return; const i = S.items.find(q => q.id == e.target.closest('.row').dataset.i); let t = e.target.value.trim().toUpperCase().replace(/\s+/g, ' '); if (/^\d{3,6}\b/.test(t)) t = 'HCV-' + t; if (!t || t === i.tag) { e.target.value = i.tag; return; } const twin = S.items.find(q => q !== i && q.tag === t);
    if (twin && !(twin.kind === 'gone' && !twin.marks.length)) { say(`${t} is already on this drawing.`); e.target.value = i.tag; return; }
    keep(i); if (twin) { S.undo[S.undo.length - 1].gone = twin; S.items = S.items.filter(q => q !== twin); i.was = twin.was; i.tag0 = t; i.kind = i.was === i.pos ? 'same' : 'changed'; i.why = ['Number entered by you, matched to the earlier revision']; }
    i.tag = t; i.label = 1; e.target.value = t; S.dirty = true; marks(); later();
  });
  $('list').addEventListener('keydown', e => { if (e.target.matches('.etag') && e.key === 'Enter') e.target.blur(); });
  let place = null; function placing(i, t) { place = i || true; $('hint').hidden = false; $('hintt').textContent = t; $('view').classList.add('place');  } function unplace() { place = null; $('hint').hidden = true; $('view').classList.remove('place'); } $('hintx').onclick = unplace;
  $('addb').onclick = () => placing(null, 'Tap the valve on the drawing');
  function dropAt(x, y) {
    let i = place; unplace(); const m = { x, y, page: S.n };
    if (i === true) { let n = 1, t; say(''); S.undo.push({ n: false, tab: S.tab }); do t = 'NO TAG ' + String(n++).padStart(2, '0'); while (S.items.some(q => q.tag === t)); i = { id: Math.max(0, ...S.items.map(q => q.id)) + 1, tag: t, tag0: t, pos: 'LO', kind: 'hand', on: true, marks: [m], page: S.n, u: S.pages[S.n].read.u, why: [], label: 1 }; S.items.push(i); S.undo[S.undo.length - 1].i = i; }
    else { keep(i); i.ok = 1; i.marks = [m]; i.page = S.n; i.on = true; i.label = 1; }
    S.dirty = true; S.tab = S.base ? 'changes' : 'all'; pick(i); if (i.kind === 'hand') { const q = $('etag' + i.id); q.focus(); q.select(); }
  }

  // ---------- viewer ----------
  let task = null, fineT = 0;
  async function showPage(n, fit) {
    S.n = n; const p = S.pages[n], L = $('layer'); L.style.width = p.w + 'px'; L.style.height = p.h + 'px'; $('marks').setAttribute('viewBox', `0 0 ${p.w} ${p.h}`); $('pn').textContent = `${n + 1} of ${S.pages.length}`; $('sheets').hidden = S.pages.length < 2; $('pp').disabled = !n; $('np').disabled = n === S.pages.length - 1;
    if (fit !== undefined) whole(); marks(); $('fine').width = 0;
    const k = Math.min(2.5, Math.sqrt(6e6 / (p.w * p.h))), c = document.createElement('canvas'); c.width = p.w * k; c.height = p.h * k; await p.page.render({ canvasContext: c.getContext('2d'), viewport: p.page.getViewport({ scale: k }) }).promise.catch(() => { });
    if (S && S.pages[S.n] === p) { const b = $('base'); b.width = c.width; b.height = c.height; b.getContext('2d').drawImage(c, 0, 0); } c.width = 0; moved();
  }
  $('pp').onclick = () => { S.sel = S.pick = S.only = null; showPage(S.n - 1, true); list(); }; $('np').onclick = () => { S.sel = S.pick = S.only = null; showPage(S.n + 1, true); list(); };
  function whole() { const r = $('view').getBoundingClientRect(), p = S.pages[S.n]; S.k = Math.min(r.width / p.w, r.height / p.h); S.x = (r.width - p.w * S.k) / 2; S.y = (r.height - p.h * S.k) / 2; moved(); } $('fit').onclick = whole;
  function moved() { if (!S) return; const L = $('layer'); L.style.transform = `translate(${S.x}px,${S.y}px) scale(${S.k})`; clearTimeout(fineT); fineT = setTimeout(fine, 180); }
  async function fine() { // redraw just the part on show, sharp
    if (!S) return; const p = S.pages[S.n], r = $('view').getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), k = S.k * d, f = $('fine'); if (task) task.cancel(); if (S.k * d < 1.6) { f.width = 0; return; }
    const x = Math.max(0, -S.x / S.k), y = Math.max(0, -S.y / S.k), w = Math.min(p.w - x, r.width / S.k), h = Math.min(p.h - y, r.height / S.k); if (w <= 0 || h <= 0) return;
    const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const t = task = p.page.render({ canvasContext: c.getContext('2d'), viewport: p.page.getViewport({ scale: k, offsetX: -x * k, offsetY: -y * k }) });
    try { await t.promise; if (task !== t) return; f.width = c.width; f.height = c.height; f.getContext('2d').drawImage(c, 0, 0); Object.assign(f.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); } catch (e) { }
  }
  const size = i => i.u * 2.75;
  function tagSpot(i, m) { const s = size(i); const w = i.tag.length * i.u * .78; return { lx: /-S\d$/.test(i.tag) ? m.x + s * .4 - w : m.x - s / 2, ly: m.y - s * .68, fs: i.u * 1.25 }; }
  function marks() {
    if (!S) return; if (S.train) return Train.marks(); $('marks').innerHTML = S.items.map(i => i.marks.map((m, n) => { if (m.page !== S.n) return ''; const s = size(i), a = `x="${m.x - s / 2}" y="${m.y - s / 2}" width="${s}" height="${s}"`, on = i.on, t = tagSpot(i, m); if (on === false && S.sel !== i) return ''; return (on ? `<rect ${a} fill="${i.pos === 'LO' ? '#0f0' : '#f00'}"/>` : `<rect ${a} fill="none" stroke="${on === null ? '#e07000' : '#777'}" stroke-width="${s * .12}" stroke-dasharray="${s * .3} ${s * .15}"/>`) + (S.sel === i ? `<circle cx="${m.x}" cy="${m.y}" r="${s * 1.25}" fill="none" stroke="#2a6fdb" stroke-width="${s * .14}"/>` : '') + (on && n === 0 && (i.hyd || i.label) ? `<text x="${t.lx}" y="${t.ly}" font-size="${t.fs}" font-weight="700" font-family="Arial" fill="${i.pos === 'LO' ? '#008000' : '#c00'}">${esc(i.tag)}</text>` : ''); }).join('')).join('');
  }
  const pts = new Map(); let g0 = null; const V = $('view');
  const spot = e => { const r = V.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, near = q => { let b, bd = 22 / S.k; for (const i of S.items) if (i.on !== false || i === S.sel) for (const m of i.marks) if (m.page === S.n) { const d = Math.max(0, Math.hypot(m.x - (q.x - S.x) / S.k, m.y - (q.y - S.y) / S.k) - size(i) / 2); if (d < bd) { bd = d; b = { i, m }; } } return b; };
  const zoom = (f, c) => { const k = Math.min(40, Math.max(.1, S.k * f)); S.x = c.x - (c.x - S.x) * k / S.k; S.y = c.y - (c.y - S.y) * k / S.k; S.k = k; moved(); }, mid = () => { const r = V.getBoundingClientRect(); return { x: r.width / 2, y: r.height / 2 }; };
  $('zin').onclick = () => zoom(1.5, mid()); $('zout').onclick = () => zoom(1 / 1.5, mid());
  V.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), spot(e)); }, { passive: false });
  V.onpointerdown = e => { if (e.target.closest('#hint,.pill')) return; try { V.setPointerCapture(e.pointerId); } catch (x) { } const q = spot(e); pts.set(e.pointerId, q); const h = !place && pts.size === 1 && near(q); g0 = { q, far: 0, drag: h && h.i === S.sel ? h : null, leg: S.train && pts.size === 1 && Train.onLegend((q.x - S.x) / S.k, (q.y - S.y) / S.k), multi: pts.size > 1 || (g0 && pts.size > 1) }; };
  V.onpointermove = e => {
    const o = pts.get(e.pointerId); if (!o || !g0) return; const q = spot(e);
    if (pts.size === 2) { const [r] = [...pts].filter(p => p[0] !== e.pointerId).map(p => p[1]); const a = Math.hypot(o.x - r.x, o.y - r.y) || 1, b = Math.hypot(q.x - r.x, q.y - r.y), m0 = { x: (o.x + r.x) / 2, y: (o.y + r.y) / 2 }, m1 = { x: (q.x + r.x) / 2, y: (q.y + r.y) / 2 }; S.x += m1.x - m0.x; S.y += m1.y - m0.y; zoom(b / a, m1); g0.multi = true; }
    else { g0.far = Math.max(g0.far, Math.hypot(q.x - g0.q.x, q.y - g0.q.y)); if (g0.far > 6) { if (g0.leg) { g0.leg.x += (q.x - o.x) / S.k; g0.leg.y += (q.y - o.y) / S.k; g0.leg.own = 1; S.dirty = true; Train.marks(); } else if (g0.drag) { if (!g0.kept) { keep(g0.drag.i); g0.kept = 1; } g0.drag.m.x += (q.x - o.x) / S.k; g0.drag.m.y += (q.y - o.y) / S.k; S.dirty = true; marks(); } else { S.x += q.x - o.x; S.y += q.y - o.y; moved(); } } }
    pts.set(e.pointerId, q);
  };
  V.onpointerup = V.onpointercancel = e => { const q = pts.get(e.pointerId); pts.delete(e.pointerId); if (!q || !g0 || pts.size || e.type === 'pointercancel') return; if (g0.far <= 6 && !g0.multi) { if (S.train) { if (!g0.leg) Train.tap((q.x - S.x) / S.k, (q.y - S.y) / S.k, 12 / S.k); } else if (place) dropAt((q.x - S.x) / S.k, (q.y - S.y) / S.k); else { const h = near(q); pick(h ? h.i : null); } } g0 = null; };
  let seen = 0; const ro = new ResizeObserver(() => { const w = V.clientWidth; if (S && w && Math.abs(w - seen) > 40) { seen = w; whole(); } }); ro.observe(V);

  // ---------- scans ----------
  let ctl = null;
  function scanCard() {
    const L = S.train ? [] : S.pages.filter(p => p.scan && !p.done); $('scan').hidden = !L.length; if (!L.length) return; $('stop').hidden = $('prog').hidden = true; $('scanb').hidden = !cap.sample;
    $('scant').innerHTML = `<b>${L.length === S.pages.length ? 'This drawing is a scan' : L.length + ' of these sheets are scans'}</b>${cap.sample ? `Claude can read it by eye, a few minutes a sheet, on your own Claude allowance. Only the picture is sent to Claude. Check every valve it finds.` : 'This version cannot read scans. You can add valves by hand.'}`;
  }
  $('scanb').onclick = async () => {
    const L = S.pages.filter(p => p.scan && !p.done), me = S; ctl = new AbortController(); $('stop').onclick = () => ctl.abort(); $('scanb').hidden = true; $('stop').hidden = $('prog').hidden = false; $('prog').firstChild.style.width = 0; $('scant').innerHTML = '<b>Claude is reading the scan</b>Keep this page open.';
    try {
      const lim = await cap.sample.limits(); if (!lim.images) throw { code: 'images_unavailable' };
      const r = await Scan.read(cap.sample, L, ctl.signal, (a, b) => { if (S === me) $('prog').firstChild.style.width = a / b * 100 + '%'; }); if (S !== me) return; if (ctl.signal.aborted) throw {};
      L.forEach((p, n) => { p.read.valves = r.pages[n]; p.done = !r.failed; }); await compare();
      say(r.failed ? `${r.failed} of ${r.all} parts were not read, so valves may be missing. Check the whole sheet, or try again.` : 'Scan read. Check each valve against the drawing.', { ms: 15000 });
    } catch (e) {
      if (S !== me) return; scanCard();
      say(ctl.signal.aborted ? 'Stopped. Nothing was kept from the scan.' : ({ not_granted: 'Claude was not allowed to read the scan, so nothing was sent.', rate_limited: 'Your Claude allowance is used up for now. Try again later.', images_unavailable: 'Claude cannot look at pictures from this page right now.' })[e.code] || 'The scan could not be read. ' + (e.message || ''));
    }
  };

  // ---------- results ----------
  const label = n => S.pages.length > 1 && S.empty.length ? `${S.no} (Sheet ${n + 1} of ${S.pages.length})` : S.no;
  const file = () => S.no.replace(/[^\w .-]/g, '_') || 'drawing';
  async function give(filename, make) {
    if (!cap.downloads) return say('Downloads are not available here.'); if (busy) return; busy = true; say('Preparing your file…', { ms: 60000 });
    try { const data = await make(); say(''); await cap.downloads.save({ filename, data }); const a = S && !S.train ? counts().ask : 0; if (a) say(`${a} ${a === 1 ? 'valve is' : 'valves are'} not decided yet, so ${a === 1 ? 'it is' : 'they are'} not marked.`, { act: 'Review', go: () => { S.tab = 'review'; list(); } }); }
    catch (e) { console.error(e); say(e.code === 'declined' ? '' : 'The file could not be made. ' + (/encrypt/i.test(e.message) ? 'This PDF is locked against changes.' : e.message || '')); } busy = false;
  }
  function pdfMarks() { return S.pages.map((p, n) => ({ vp: p.vp, marks: S.items.filter(i => i.on).flatMap(i => i.marks.map((m, k) => ({ m, i, k })).filter(q => q.m.page === n).map(({ m, i, k }) => ({ x: m.x, y: m.y, s: size(i), pos: i.pos, label: k === 0 && (i.hyd || i.label) ? i.tag : '', ...tagSpot(i, m), done: (p.blocks || []).some(b => b.p === i.pos && m.x > b.x0 - 2 && m.x < b.x1 + 2 && m.y > b.y0 - 2 && m.y < b.y1 + 2) }))) })); }
  $('dpdf').onclick = () => S.train ? give(file() + ' training.pdf', Train.pdf) : give(file() + '.pdf', () => Exporter.pdf(S.bytes, pdfMarks(), S.skip !== false ? S.empty : []));
  function change(i) { if (i.on === null) return 'To decide'; if (!i.on) return i.was ? 'Removed' : ''; if (!i.was) return 'New valve'; if (i.was !== i.pos) return 'Position changed'; return i.tag !== i.tag0 ? 'Renumbered from ' + i.tag0 : ''; }
  $('dxls').onclick = () => give(`${file()} valve list.xlsx`, () => {
    const sorts = ['New valve', 'Position changed', 'Renumbered', 'Removed', 'To decide'], key = c => sorts.findIndex(o => c.startsWith(o)), by = (a, b) => a.tag < b.tag ? -1 : 1, note = i => i.kind === 'hand' ? 'Added by hand' : /^NO TAG/.test(i.tag) ? 'No number printed on the drawing' : '';
    const ch = S.base && S.items.map(i => [change(i), i]).filter(c => c[0]).sort((a, b) => key(a[0]) - key(b[0]) || by(a[1], b[1])).map(([c, i]) => [c, i.tag, i.pos, i.was || '', i.marks.length ? i.page + 1 : '', i.why.join('. ')]);
    return Exporter.excel(S.no + (S.rev ? ' Rev ' + S.rev : ''), counts().on.sort(by).map(i => [i.tag, label(i.page), i.pos, i.page + 1, note(i)]), ch);
  });
  $('no').onchange = () => { S.no = $('no').value.trim().toUpperCase(); S.note = ''; list(); }; $('rev').onchange = () => S.rev = $('rev').value.trim();

  // ---------- choosing files ----------
  for (const [id, go] of [['f1', start], ['f3', f => start(f, true)], ['f2', earlier]]) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) go(f); };
  addEventListener('dragover', e => { e.preventDefault(); $('start').classList.add('over'); for (const c of document.querySelectorAll('.way')) c.classList.toggle('over', c === e.target.closest?.('.way')); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('start').classList.remove('over'); });
  addEventListener('drop', e => { e.preventDefault(); $('start').classList.remove('over'); const f = e.dataTransfer.files[0]; if (!f) return; if (!S) start(f, !!e.target.closest?.('#way2')); else if (S.train) say('Discard this drawing first, then open the next one.'); else say('Use this file as the earlier revision?', { act: 'Compare', go: () => earlier(f) }); });
  // Discard is one press, with Undo in case it was the wrong one.
  const leave = () => { if (!S || busy) return; ctl?.abort(); const was = S; S = null; screen(false); hold(''); say(was.dirty ? 'Changes discarded.' : 'Drawing closed.', { act: 'Undo', ms: 12000, go: () => { if (S || busy) return; S = was; if (S.train) Train.show(S); $('no').value = S.no; $('rev').value = S.rev; screen(true); list(); scanCard(); showPage(S.n, true); } }); };
  $('again').onclick = $('home').onclick = leave;
  Train.init({ $, esc, live: () => !!(S && S.train) });
}

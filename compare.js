/* Turns what was read into one list of valves, compared with the earlier revision when there is one. No page code in here. */
(function (root) {
  const DWG = /\b([A-Z]{2,5}-\d{2,3}-\d{4,6}-\d{3,5})\b/;
  /* The drawing number and revision printed in the title block: the largest drawing number near the edge of the sheet. */
  function titleBlock(pg) {
    let b, bs = 0; for (const t of pg.text) { const m = t.s.match(DWG); if (!m) continue; const only = t.s.replace(DWG, '').trim().length < 3, edge = t.cx > pg.w * .74 || t.cy > pg.h * .8 || t.cx < pg.w * .12; const s = t.h * (only ? 1 : .3) * (edge ? 1.5 : 1) * (t.cx > pg.w * .74 && t.cy > pg.h * .92 ? 1.5 : 1); if (s > bs) { bs = s; b = { no: m[1], t }; } }
    if (!b) for (const l of pg.text) { // another numbering style: whatever stands beside the words "Drawing no."
      if (!/^(drawing|dwg|document|doc)\.? ?(no|number|nr)\b/i.test(l.s)) continue; let bd = l.h * 12;
      for (const t of pg.text) { if (t === l || t.s.length < 5 || t.s.length > 40 || !/\d{2}/.test(t.s) || !/^[A-Z0-9]+([-_.\/ ][A-Z0-9]+)+$/i.test(t.s) || /^\d+[./]\d+[./]\d+$/.test(t.s)) continue; const d = Math.hypot(Math.max(t.x0 - l.x1, 0, l.x0 - t.x1), Math.max(t.y0 - l.y1, 0, l.y0 - t.y1)); if (d < bd) { bd = d; b = { no: t.s, t }; } }
      if (b) break;
    }
    if (!b) return null; let rev = ''; const L = pg.text.filter(t => /^Rev\.?$/i.test(t.s)), T = b.t; let d0 = 1e9;
    for (const l of L) { const d = Math.hypot(l.cx - T.cx, l.cy - T.cy); if (d > T.w * 4 + 200 || d > d0) continue; let r, rd = l.h * 7; for (const t of pg.text) if (t !== l && /^[A-Z]?\d{0,2}[A-Z]?$/.test(t.s) && t.s.length <= 3) { const e = Math.hypot(t.cx - l.cx, t.cy - l.cy); if (e < rd) { rd = e; r = t.s; } } if (r) { rev = r; d0 = d; } }
    return { no: b.no, rev };
  }
  const fromName = n => (n.match(DWG) || [])[1] || '';

  function marksOf(o, u) {
    const v = o.v; if (v && v.gap > u * 1.6) { const k = v.gap / 2 + u * .2; return v.v ? [{ x: v.x, y: v.y - k }, { x: v.x, y: v.y + k }] : [{ x: v.x - k, y: v.y }, { x: v.x + k, y: v.y }]; }
    return [{ x: o.x, y: o.y }];
  }

  /* reads: one per sheet. prev: Map tag -> position printed on the earlier revision, or null. */
  function build(reads, prev) {
    const items = [], by = new Map(); let id = 0;
    const add = o => { o.id = ++id; o.why = o.why || []; items.push(o); if (o.tag) by.set(o.tag, o); return o; };
    const own = new Map();
    reads.forEach((r, page) => { for (const o of r.valves) if (!o.twin) {
      const tag = o.t ? o.t.tag : '', marks = marksOf(o, r.u).map(m => ({ ...m, page })), hit = tag && by.get(tag), why = [];
      if (o.l && o.l.word) why.push('Printed as LOCKED, taken as LO');
      if (o.struck) why.push('A red line crosses this LO/LC. If it is scored out, leave it out');
      if (o.cloud) why.push('Inside a red as-built cloud, so it may not be final');
      if (o.hyd) why.push('Hydraulic supply or return line on an ESDV or BDV. No LO is printed, so mark it only if your site locks these');
      if (o.scan) why.push(o.unsure ? 'Read from the scan, and the number is not clear. Check it' : 'Read from the scan, check it');
      if (hit) { if (hit.pos === o.pos) { hit.marks.push(...marks); own.set(o, hit); continue; } hit.both = 1; hit.marks.push(...marks); own.set(o, hit); continue; }
      own.set(o, add({ tag, pos: o.pos, read: o.pos, page, marks, hyd: !!o.hyd, u: r.u, why, ask: !!(o.struck || o.cloud || o.scan || o.hyd), sure: o.sure }));
    } for (const o of r.valves) if (o.twin && own.get(o.twin)) own.get(o.twin).marks.push(...marksOf(o, r.u).map(m => ({ ...m, page }))); });

    const B = prev || new Map(), seen = new Set();
    for (const i of items) if (i.tag) {
      if (B.has(i.tag)) { seen.add(i.tag); i.was = B.get(i.tag); if (i.was === i.pos) { i.kind = 'same'; i.on = true; } else { i.kind = 'changed'; i.on = null; i.why.push(`It was ${i.was} on the earlier revision, and is ${i.pos} on this one`); } }
      else { i.kind = 'new'; i.on = i.ask ? null : true; if (prev) i.why.push('Not on the earlier revision'); }
      if (i.both) { i.on = null; i.why.push('Printed as both LO and LC on this drawing'); if (i.kind === 'same') i.kind = 'changed'; }
    }
    // two numbers printed at one valve: when the earlier revision used the other one, keep that
    for (const [tag, pos] of B) if (!seen.has(tag)) {
      let b, bd = 1e9; reads.forEach((r, page) => { for (const a of r.where) if (a.tag === tag) for (const i of items) if (i.kind === 'new' && i.pos === pos) for (const m of i.marks) if (m.page === page) { const d = Math.hypot(m.x - (a.tx ?? a.x), m.y - (a.ty ?? a.y)); if (d < r.u * 11 && d < bd) { bd = d; b = i; } } });
      if (b) { by.delete(b.tag); b.why = [`Also printed here as ${b.tag}. The earlier revision used ${tag}`]; b.tag = tag; b.was = pos; b.kind = 'same'; b.on = true; by.set(tag, b); seen.add(tag); }
    }
    let n = 0; for (const i of items) if (!i.tag) { i.tag = 'NO TAG ' + String(++n).padStart(2, '0'); i.kind = 'bare'; i.label = 1; i.on = null; i.why.push('No number is printed beside it. Type one if you know it'); }

    // on the earlier revision but not read on this one
    for (const [tag, pos] of B) if (!seen.has(tag)) {
      let w, nc, page = 0; reads.forEach((r, p) => { const a = r.where.find(q => q.tag === tag); if (a && !w) { w = a; page = p; } const c = r.nc.find(q => q.tag === tag); if (c) nc = c; });
      const i = add({ tag, pos, was: pos, page, marks: w ? marksOf({ v: w.v, x: w.x, y: w.y }, reads[page].u).map(m => ({ ...m, page })) : [], u: reads[page] ? reads[page].u : 3.5, kind: 'gone', on: null });
      if (nc) i.why.push(`The drawing prints ${nc.raw} beside it, not ${pos}`);
      else if (w) i.why.push(`It was ${pos} on the earlier revision. The number is still here, but I could not read LO or LC beside it`);
      else i.why.push(/-[SR]1$/.test(tag) ? 'Its HS or HR line was not found on this revision' : 'It was on the earlier revision, but I could not find it on this one');
    }
    // lettering beside a numbered valve that is drawn, not stored as text
    reads.forEach((r, page) => { for (const l of r.look) if (!by.has(l.t.tag)) add({ tag: l.t.tag, pos: 'LO', page, marks: [{ x: l.x, y: l.y, page }], u: r.u, kind: 'look', on: false, why: ['There is lettering beside this valve that I could not read. Look at it'] }); });
    return items;
  }
  root.Compare = { build, titleBlock, fromName, DWG };
})(typeof module !== 'undefined' ? module.exports : window);

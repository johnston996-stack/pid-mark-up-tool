/* Reads one PDF page into plain text boxes, line segments and coloured blocks, in page points with y pointing down. */
(function (root) {
  const shift = s => [...s].map(c => String.fromCharCode(c.charCodeAt(0) + 29)).join('');
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  function box(t) { // corners of a text run: along the baseline, then up by the letter height
    const c = Math.cos(t.a), s = Math.sin(t.a), xs = [t.x, t.x + c * t.w, t.x + s * t.h * .75, t.x + c * t.w + s * t.h * .75], ys = [t.y, t.y + s * t.w, t.y - c * t.h * .75, t.y + s * t.w - c * t.h * .75];
    t.x0 = Math.min(...xs); t.x1 = Math.max(...xs); t.y0 = Math.min(...ys); t.y1 = Math.max(...ys); t.cx = (t.x0 + t.x1) / 2; t.cy = (t.y0 + t.y1) / 2; return t;
  }

  async function text(page, vp, Util) {
    const tc = await page.getTextContent({ disableCombineTextItems: true }), raw = [], fonts = {};
    for (const i of tc.items) {
      if (!i.str) continue; const m = Util.transform(vp.transform, i.transform), h = Math.hypot(m[2], m[3]) || i.height;
      raw.push({ s: i.str, x: m[4], y: m[5], a: Math.atan2(m[1], m[0]), h, w: i.width || 0, f: i.fontName }); (fonts[i.fontName] ??= []).push(i.str);
    }
    for (const f in fonts) { // some drawings store every letter 29 places early
      const j = fonts[f].join(' '), k = shift(fonts[f].join('\u0003')), ok = s => (s.match(/HCV|NOTE|VALVE|PIT|FB\/L|\b[A-Z]{3,5}-\d\d-\d{4}/g) || []).length;
      if (ok(k) > ok(j)) for (const r of raw) if (r.f === f) r.s = shift(r.s).replace(/[^\x20-\x7e]/g, ' ');
    }
    for (const r of raw) { // blanks at either end would stretch the box
      const n = r.s.length, wt = t => [...t].reduce((k, c) => k + (c === ' ' ? .55 : 1), 0), lead = n - r.s.trimStart().length, all = wt(r.s) || 1, body = r.s.trim(); if (body.length === n || !body) continue;
      const k = r.w / all, off = lead * .55 * k; r.x += Math.cos(r.a) * off; r.y += Math.sin(r.a) * off; r.w = wt(body) * k; r.s = body; r.gap = 1;
    }
    // join letters or pieces that sit on one baseline with no real gap
    const out = [];
    for (const r of raw) {
      if (!r.s.trim()) continue; const p = out[out.length - 1];
      if (p && Math.abs(p.a - r.a) < .03 && Math.abs(p.h - r.h) < .4) {
        const c = Math.cos(p.a), s = Math.sin(p.a), dx = r.x - p.x, dy = r.y - p.y, along = dx * c + dy * s - p.w, off = Math.abs(dy * c - dx * s);
        if (off < p.h * .2 && along > -p.h * .5 && along < p.h * .55) { if (along > p.h * .22 && !/\s$/.test(p.s) && !/^\s/.test(r.s)) p.s += ' '; p.s += r.s; p.w = Math.max(p.w, along + p.w + r.w); continue; }
      }
      out.push({ ...r });
    }
    return out.filter(t => t.s.trim()).map(t => { t.s = t.s.trim(); return box(t); });
  }

  const colour = a => a.length === 1 ? [a[0] * 255, a[0] * 255, a[0] * 255] : a.length === 4 ? [255 * (1 - a[0]) * (1 - a[3]), 255 * (1 - a[1]) * (1 - a[3]), 255 * (1 - a[2]) * (1 - a[3])] : [...a];
  const isRed = c => c[0] > 180 && c[1] < 90 && c[2] < 90, isGreen = c => c[1] > 180 && c[0] < 110 && c[2] < 110;

  async function lines(page, vp, OPS) {
    const ol = await page.getOperatorList(), F = ol.fnArray, A = ol.argsArray, seg = [], blocks = [], red = []; let m = vp.transform.slice(), st = [], fill = [0, 0, 0], stroke = [0, 0, 0], path = [], rects = [], big = 0, wide = 1, dash = 0, pid = 0;
    const paint = (f, s) => {
      if (f) for (const r of rects) if (isRed(fill) || isGreen(fill)) blocks.push({ p: isGreen(fill) ? 'LO' : 'LC', ...r });
      const rd = isRed(s ? stroke : fill), wd = wide * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); pid++; for (const g of path) { g.push(pid, s ? wd : 0, f, dash); (rd ? red : seg).push(g); }
      path = []; rects = [];
    };
    for (let i = 0; i < F.length; i++) {
      const a = A[i];
      switch (F[i]) {
        case OPS.save: st.push([m, fill, stroke, wide, dash]); break;
        case OPS.restore: if (st.length) [m, fill, stroke, wide, dash] = st.pop(); break;
        case OPS.transform: m = mul(m, a); break;
        case OPS.paintFormXObjectBegin: st.push([m, fill, stroke, wide, dash]); if (a[0]) m = mul(m, a[0]); break;
        case OPS.paintFormXObjectEnd: if (st.length) [m, fill, stroke, wide, dash] = st.pop(); break;
        case OPS.setLineWidth: wide = a[0]; break;
        case OPS.setDash: dash = a[0].length ? 1 : 0; break;
        case OPS.setFillRGBColor: fill = colour(a); break;
        case OPS.setStrokeRGBColor: stroke = colour(a); break;
        case OPS.setFillGray: fill = colour([a[0]]); break;
        case OPS.setStrokeGray: stroke = colour([a[0]]); break;
        case OPS.constructPath: {
          const o = a[0], c = a[1]; let k = 0, p = null, z = null;
          const ln = (q, cv) => { if (p) path.push([p[0], p[1], q[0], q[1], cv]); p = q; };
          for (const op of o) {
            if (op === OPS.moveTo) { p = z = at(m, c[k], c[k + 1]); k += 2; }
            else if (op === OPS.lineTo) { ln(at(m, c[k], c[k + 1]), 0); k += 2; }
            else if (op === OPS.curveTo) { ln(at(m, c[k + 4], c[k + 5]), 1); k += 6; }
            else if (op === OPS.curveTo2 || op === OPS.curveTo3) { ln(at(m, c[k + 2], c[k + 3]), 1); k += 4; }
            else if (op === OPS.closePath) { if (z) ln(z, 0); }
            else if (op === OPS.rectangle) {
              const [x, y, w, h] = c.slice(k, k + 4); k += 4; const q = [at(m, x, y), at(m, x + w, y), at(m, x + w, y + h), at(m, x, y + h)];
              for (let j = 0; j < 4; j++) path.push([...q[j], ...q[(j + 1) % 4], 0]);
              const xs = q.map(v => v[0]), ys = q.map(v => v[1]); rects.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
            }
          } break;
        }
        case OPS.fill: case OPS.eoFill: paint(1, 0); break;
        case OPS.stroke: case OPS.closeStroke: paint(0, 1); break;
        case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: paint(1, 1); break;
        case OPS.endPath: path = []; rects = []; break;
        case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintJpegXObject: big = Math.max(big, Math.abs(m[0] * m[3] - m[1] * m[2])); break;
      }
    }
    const pg = vp.width * vp.height, bl = blocks.filter(b => { const w = b.x1 - b.x0, h = b.y1 - b.y0; return w > 4 && h > 4 && w < 40 && h < 40 && w / h < 2.5 && h / w < 2.5; });
    return { seg, red, blocks: bl, image: big / pg };
  }

  async function extract(page, pdfjs) {
    const vp = page.getViewport({ scale: 1 }), T = await text(page, vp, pdfjs.Util), L = await lines(page, vp, pdfjs.OPS);
    return { w: vp.width, h: vp.height, text: T, ...L };
  }
  root.Extract = { extract, box };
})(typeof module !== 'undefined' ? module.exports : window);

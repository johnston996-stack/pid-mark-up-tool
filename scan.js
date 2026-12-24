/* Reads a scanned sheet by showing it to Claude in overlapping tiles. Runs only when the button is pressed. */
(function (root) {
  const COLS = 4, ROWS = 3, OVER = .1;
  const ASK = `This picture is one tile of a scanned P&ID (piping and instrumentation drawing). Find every valve that has a locked position printed beside it.
Locked open (LO) is printed as LO, L.O., FB/LO, CSO or LO,FB. Locked closed (LC) is printed as LC, L.C., FB/LC or CSC.
Rules:
- "tag" is the valve number printed beside that valve, such as HCV-12345 or HCV-12345-A. A bare number 12345 beside a valve means HCV-12345. If no number is printed beside it, use "". Never guess digits: if any digit is unclear, set "sure" to false.
- "x" and "y" are the centre of the valve symbol itself (the bow-tie), not the lettering, in thousandths of the picture width and height, 0 to 1000 from the top left.
- Two valves in a row that share one number and one LO or LC are a double block: give two entries with the same tag.
- On ESDV and BDV actuators, the HS (hydraulic supply) line gives "HCV-<digits>-S1" and the HR (hydraulic return) line gives "HCV-<digits>-R1", both LO, placed on that line. Do not do this for XCV, SSIV or gas-lift valves.
- Skip valves with NC, NO or nothing beside them, and anything in notes, legends, title blocks or typical details.
- Skip a valve that is cut off at the edge of the picture; the next tile shows it whole.
Answer with JSON only: {"valves":[{"tag":"HCV-12345","pos":"LO","x":500,"y":500,"sure":true}]}. If there are none: {"valves":[]}.`;

  async function tile(page, vp, x, y, w, h) {
    const k = Math.min(Math.sqrt(1.15e6 / (w * h)), 1560 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: page.getViewport({ scale: k, offsetX: -x * k, offsetY: -y * k }) }).promise;
    const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 0; i < d.length; i += 64) if (d[i] < 140) ink++;
    const blob = ink / (d.length / 64) < .002 ? null : await new Promise(r => c.toBlob(r, 'image/png')); c.width = c.height = 0; return blob;
  }

  /* pages: [{page, w, h}]. Calls tick(done, all). Resolves one valve list per page, plus the tiles that failed. */
  async function read(sample, pages, signal, tick) {
    const jobs = []; pages.forEach((p, n) => { const w = p.w / (COLS - (COLS - 1) * OVER), h = p.h / (ROWS - (ROWS - 1) * OVER); for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) jobs.push({ n, p, x: c * w * (1 - OVER), y: r * h * (1 - OVER), w, h }); });
    const found = pages.map(() => []); let next = 0, done = 0, failed = 0, stop = null; tick(0, jobs.length);
    async function run() {
      while (next < jobs.length && !stop && !signal.aborted) {
        const j = jobs[next++];
        try {
          const img = await tile(j.p.page, null, j.x, j.y, j.w, j.h);
          if (img) { const a = await sample.json(ASK, { images: [img], modelTier: 'complex', signal, cache: false }); for (const v of (a && a.valves) || []) { const o = clean(v, j); if (o) found[j.n].push(o); } }
        } catch (e) { if (signal.aborted) break; if (['invalid_json', 'internal', 'timeout'].includes(e.code)) failed++; else { stop = e; break; } }
        tick(++done, jobs.length);
      }
    }
    await Promise.all([run(), run()]);
    if (stop && !done) throw stop; return { pages: found.map(dedupe), failed: failed + (jobs.length - done - failed > 0 ? jobs.length - done : 0), all: jobs.length, stop };
  }
  function clean(v, j) {
    const pos = /^LC|^CSC/.test(v.pos) ? 'LC' : /^LO|^CSO/.test(v.pos) ? 'LO' : ''; if (!pos || !(v.x >= 0 && v.x <= 1000 && v.y >= 0 && v.y <= 1000)) return null;
    let tag = String(v.tag || '').toUpperCase().replace(/\s+/g, ''); if (/^\d{4,6}(-[A-Z0-9]+)*$/.test(tag)) tag = 'HCV-' + tag; if (!/^HCV-\d{3,6}[A-Z]?(-[A-Z0-9]{1,3})*$/.test(tag)) tag = '';
    return { pos, x: j.x + v.x / 1000 * j.w, y: j.y + v.y / 1000 * j.h, t: tag ? { tag } : null, v: null, l: {}, scan: 1, unsure: v.sure === false, hyd: /-[SR]\d$/.test(tag) };
  }
  function dedupe(L) { const out = []; for (const o of L) if (!out.some(q => q.pos === o.pos && (q.t && q.t.tag) === (o.t && o.t.tag) && Math.hypot(q.x - o.x, q.y - o.y) < 9)) out.push(o); return out.filter(o => o.t || !out.some(q => q.t && q.pos === o.pos && Math.hypot(q.x - o.x, q.y - o.y) < 9)); }
  root.Scan = { read, clean, dedupe };
})(window);

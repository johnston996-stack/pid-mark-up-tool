/* Makes the marked PDF and the Excel valve list. */
(function (root) {
  const load = src => new Promise((ok, no) => { if ([...document.scripts].some(s => s.dataset.lib === src && s.dataset.ok)) return ok(); const s = document.createElement('script'); s.src = src; s.dataset.lib = src; s.onload = () => { s.dataset.ok = 1; ok(); }; s.onerror = () => no(new Error('Could not load ' + src)); document.head.append(s); });
  const LO = [0, 1, 0], LC = [1, 0, 0];

  /* sheets: [{vp, marks:[{x,y,s,pos,label,done}]}], skip: page numbers to leave out */
  async function pdf(bytes, sheets, skip) {
    await load('lib/pdf-lib.min.js'); const { PDFDocument, rgb, BlendMode, StandardFonts, degrees } = PDFLib;
    const doc = await PDFDocument.load(bytes), font = await doc.embedFont(StandardFonts.HelveticaBold);
    doc.getPages().forEach((pg, n) => {
      const { vp, marks } = sheets[n], put = (x, y) => vp.convertToPdfPoint(x, y);
      for (const m of marks) {
        const [ax, ay] = put(m.x - m.s / 2, m.y - m.s / 2), [bx, by] = put(m.x + m.s / 2, m.y + m.s / 2), c = rgb(...(m.pos === 'LO' ? LO : LC));
        if (!m.done) pg.drawRectangle({ x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay), color: c, blendMode: BlendMode.Multiply });
        if (m.label) { const [tx, ty] = put(m.lx, m.ly); pg.drawText(m.label.replace(/[^\x20-\x7e]/g, '?'), { x: tx, y: ty, size: m.fs, font, color: m.pos === 'LO' ? rgb(0, .5, 0) : rgb(.8, 0, 0), rotate: degrees(vp.rotation) }); }
      }
    });
    for (const n of [...skip].sort((a, b) => b - a)) doc.removePage(n);
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }

  const thin = { style: 'thin', color: { argb: 'FFBFBFBF' } }, border = { top: thin, left: thin, bottom: thin, right: thin }, fill = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
  function sheet(wb, name, title, heads, widths, rows, posCol) {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 2, showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }), last = heads.length;
    ws.mergeCells(1, 1, 1, last); const t = ws.getCell(1, 1); t.value = title; t.font = { name: 'Arial', size: 14, bold: true }; t.alignment = { vertical: 'middle' }; ws.getRow(1).height = 26; for (let c = 1; c <= last; c++) ws.getCell(1, c).fill = fill('92D050');
    heads.forEach((h, i) => { const c = ws.getCell(2, i + 1); c.value = h; c.font = { name: 'Arial', size: 10, bold: true }; c.fill = fill('FFFF00'); c.border = border; ws.getColumn(i + 1).width = widths[i]; });
    rows.forEach((r, n) => { r.forEach((v, i) => { const c = ws.getCell(n + 3, i + 1); c.value = v; c.border = border; c.alignment = { vertical: 'middle' }; c.font = { name: 'Arial', size: 10, ...(i === posCol && /^L[OC]$/.test(v) ? { bold: true, color: { argb: v === 'LO' ? 'FF00B050' : 'FFFF0000' } } : {}) }; }); ws.getRow(n + 3).height = 16; });
    if (!rows.length) { const c = ws.getCell(3, 1); c.value = 'None'; c.font = { name: 'Arial', size: 10 }; } else ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: last } };
    return ws;
  }
  async function excel(name, valves, changes) { // changes is null when there was no earlier revision
    await load('lib/exceljs.min.js'); const wb = new ExcelJS.Workbook();
    sheet(wb, 'Valve list', name + ': valve list', ['Valve tag', 'Drawing', 'Position', 'Sheet', 'Note'], [22, 40, 10, 8, 70], valves, 2);
    if (changes) sheet(wb, 'Changes', name + ': changes from the earlier revision', ['Change', 'Valve tag', 'Position', 'Was', 'Sheet', 'Note'], [22, 22, 10, 10, 8, 90], changes, 2);
    return new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  root.Exporter = { pdf, excel, load };
})(window);

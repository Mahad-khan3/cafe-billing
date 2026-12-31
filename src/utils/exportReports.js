function escapeXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSpreadsheetXml({ sheets = [] }) {
  const cleanSheets = sheets.length ? sheets : [{ name: 'Report', rows: [] }];
  const sheetXml = cleanSheets
    .map((sheet, idx) => {
      const rawName = String(sheet.name || `Sheet${idx + 1}`).replace(/[[\]:*?/\\]/g, ' ').trim();
      const name = escapeXml((rawName || `Sheet${idx + 1}`).slice(0, 31));
      const rows = (sheet.rows || [])
        .map((row, rIdx) => {
          const isHeader = rIdx === 0 && sheet.header !== false;
          const cells = (row || [])
            .map((cell) => {
              const isNum = typeof cell === 'number' && Number.isFinite(cell);
              const type = isNum ? 'Number' : 'String';
              const val = isNum ? String(Math.round(cell * 100) / 100) : escapeXml(cell ?? '');
              const style = isHeader ? ' ss:StyleID="hdr"' : ' ss:StyleID="cell"';
              return `<Cell${style}><Data ss:Type="${type}">${val}</Data></Cell>`;
            })
            .join('');
          return `<Row${isHeader ? ' ss:Height="22"' : ''}>${cells}</Row>`;
        })
        .join('');
      const cols = (sheet.widths || [])
        .map((w) => `<Column ss:AutoFitWidth="0" ss:Width="${Number(w) || 120}"/>`)
        .join('');
      return `<Worksheet ss:Name="${name}"><Table>${cols}${rows}</Table></Worksheet>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Author>Cafe &amp; Bakery POS</Author>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Calibri" x:CharSet="1" ss:Size="11"/></Style>
  <Style ss:ID="hdr"><Font ss:FontName="Calibri" x:CharSet="1" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#78350F" ss:Pattern="Solid"/></Style>
  <Style ss:ID="cell"><Alignment ss:Vertical="Center"/></Style>
 </Styles>
 ${sheetXml}
</Workbook>`;
}

const PUNCT_MAP = {
  '–': '-',
  '—': '-',
  '−': '-',
  '•': '*',
  '·': '*',
  '×': 'x',
  '÷': '/',
  '’': "'",
  '‘': "'",
  '“': '"',
  '”': '"',
  '…': '...',
  ' ': ' ',
};

function toPdfAscii(text) {
  let s = String(text ?? '');
  s = s.replace(/[–—−•·×÷’‘“”… ]/g, (ch) => PUNCT_MAP[ch] || ' ');
  s = s.replace(/[^\x20-\x7E]/g, '');
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(text, maxChars) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    let word = w;
    while (word.length > maxChars) {
      if (cur) {
        lines.push(cur);
        cur = '';
      }
      lines.push(word.slice(0, maxChars));
      word = word.slice(maxChars);
    }
    if (!cur) cur = word;
    else if ((cur + ' ' + word).length <= maxChars) cur += ' ' + word;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function fitCell(text, maxChars) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  if (maxChars <= 3) return clean.slice(0, maxChars);
  return clean.slice(0, maxChars - 3) + '...';
}

export function buildPdfString({ title = 'Report', subtitle = '', blocks = [] }) {
  const W = 595.28;
  const H = 841.89;
  const M = 42;
  const CW = W - M * 2; // 511.28
  const TOP = 44;
  const BOTTOM_LIMIT = H - 56;

  const pages = [];
  let ops = [];
  let y = TOP;

  function newPage(isContinuation = false) {
    if (ops.length) pages.push(ops.join('\n'));
    ops = [];
    y = TOP;
    if (isContinuation) {
      text(title, M, y, 10, true, [0.35, 0.22, 0.12]);
      text('(continued)', M + textWidth(title, 10, true) + 6, y, 9, false, [0.45, 0.45, 0.45]);
      y += 18;
    }
  }

  function text(str, x, topY, size = 10, bold = false, rgb = [0, 0, 0]) {
    const baseline = (H - topY - size).toFixed(2);
    const color = rgb.map((c) => c.toFixed(2)).join(' ');
    ops.push(`BT ${color} rg /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${baseline} Tm (${toPdfAscii(str)}) Tj ET`);
  }

  function textWidth(str, size, bold = false) {
    return toPdfAscii(str).length * size * (bold ? 0.55 : 0.5);
  }

  function rect(x, topY, w, h, fill = null, stroke = null) {
    const by = (H - topY - h).toFixed(2);
    const parts = [];
    if (fill) parts.push(`${fill.map((c) => c.toFixed(3)).join(' ')} rg`);
    if (stroke) parts.push(`${stroke.map((c) => c.toFixed(3)).join(' ')} RG 0.6 w`);
    parts.push(`${x.toFixed(2)} ${by} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    if (fill && stroke) parts.push('B');
    else if (fill) parts.push('f');
    else parts.push('S');
    ops.push(parts.join(' '));
  }

  function rule(topY, color = [0.85, 0.82, 0.78]) {
    rect(M, topY, CW, 0.8, color, null);
  }

  // Document header
  text(title, M, y, 16, true, [0.22, 0.13, 0.07]);
  y += 22;
  if (subtitle) {
    for (const ln of wrapLine(subtitle, 105)) {
      text(ln, M, y, 9.5, false, [0.38, 0.38, 0.38]);
      y += 12;
    }
  }
  text(`Generated: ${new Date().toLocaleString()}  |  Cafe & Bakery POS`, M, y, 8.5, false, [0.5, 0.5, 0.5]);
  y += 14;
  rule(y);
  y += 12;

  function renderTable({ headers = [], rows = [], widths = [], align = [], fontSize = 8.5 }) {
    const weights = widths.length === headers.length ? widths : headers.map(() => 1);
    const totalW = weights.reduce((a, b) => a + (Number(b) || 1), 0) || 1;
    const colW = weights.map((w) => (CW * (Number(w) || 1)) / totalW);
    const rowH = 18;
    const pad = 5;

    function drawHeader() {
      rect(M, y, CW, rowH, [0.36, 0.22, 0.11], null);
      let x = M;
      headers.forEach((h, i) => {
        const al = align[i] || 'l';
        const s = fitCell(h, Math.max(4, Math.floor((colW[i] - pad * 2) / (fontSize * 0.5))));
        const tx = al === 'r' ? x + colW[i] - pad - textWidth(s, fontSize, true) : x + pad;
        text(s, tx, y + 4.5, fontSize, true, [1, 1, 1]);
        x += colW[i];
      });
      y += rowH;
    }

    if (y + rowH * 2 > BOTTOM_LIMIT) newPage(true);
    drawHeader();

    (rows.length ? rows : [['No records found for the selected period.', ...headers.slice(1).map(() => '-')]]).forEach(
      (row, rIdx) => {
        if (y + rowH > BOTTOM_LIMIT) {
          newPage(true);
          drawHeader();
        }
        if (rIdx % 2 === 1) rect(M, y, CW, rowH, [0.97, 0.96, 0.94], null);
        rect(M, y + rowH - 0.5, CW, 0.5, [0.88, 0.86, 0.83], null);
        let x = M;
        headers.forEach((_, i) => {
          const al = align[i] || 'l';
          const raw = row[i] ?? '';
          const s = fitCell(raw, Math.max(4, Math.floor((colW[i] - pad * 2) / (fontSize * 0.48))));
          const tx = al === 'r' ? x + colW[i] - pad - textWidth(s, fontSize, false) : x + pad;
          text(s, tx, y + 4.5, fontSize, false, [0.12, 0.12, 0.12]);
          x += colW[i];
        });
        y += rowH;
      }
    );
    y += 14;
  }

  for (const b of blocks || []) {
    if (!b) continue;
    if (b.type === 'section') {
      if (y + 34 > BOTTOM_LIMIT) newPage(true);
      y += 4;
      text(b.text, M, y, 11.5, true, [0.36, 0.22, 0.11]);
      y += 17;
      rule(y, [0.85, 0.76, 0.65]);
      y += 9;
    } else if (b.type === 'note') {
      const lines = [];
      for (const para of String(b.text || '').split('\n')) {
        lines.push(...wrapLine(para, 112));
      }
      const boxH = lines.length * 12 + 10;
      if (y + boxH > BOTTOM_LIMIT) newPage(true);
      rect(M, y, CW, boxH, [0.99, 0.97, 0.9], [0.88, 0.8, 0.62]);
      let ny = y + 6;
      for (const ln of lines) {
        text(ln, M + 8, ny, 8.8, false, [0.28, 0.2, 0.1]);
        ny += 12;
      }
      y += boxH + 10;
    } else if (b.type === 'kv') {
      const items = b.items || [];
      const rows = [];
      for (let i = 0; i < items.length; i += 2) {
        const a = items[i];
        const c = items[i + 1];
        rows.push([
          a ? a.label : '',
          a ? a.value : '',
          c ? c.label : '',
          c ? c.value : '',
        ]);
      }
      renderTable({
        headers: ['Metric', 'Value', 'Metric', 'Value'],
        rows,
        widths: [30, 20, 30, 20],
        align: ['l', 'r', 'l', 'r'],
        fontSize: 8.8,
      });
    } else if (b.type === 'table') {
      renderTable(b);
    }
  }

  if (ops.length) pages.push(ops.join('\n'));
  if (!pages.length) {
    newPage(false);
    pages.push(ops.join('\n'));
  }

  const objects = [];
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then page & content objects
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

  const pageRefs = [];
  pages.forEach((content, i) => {
    const pageObjNum = 5 + i * 2;
    const contentObjNum = pageObjNum + 1;
    pageRefs.push(`${pageObjNum} 0 R`);
    objects[pageObjNum] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`;
    objects[contentObjNum] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  objects[2] = `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pages.length} >>`;

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objects.length; i++) {
    if (!objects[i]) continue;
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefStart = out.length;
  out += `xref\n0 ${objects.length}\n`;
  out += '0000000000 65535 f \n';
  for (let i = 1; i < objects.length; i++) {
    out += `${String(offsets[i] || 0).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return out;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

export function downloadExcel({ filename = 'report.xls', sheets = [] }) {
  const xml = buildSpreadsheetXml({ sheets });
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  triggerDownload(blob, filename.endsWith('.xls') ? filename : `${filename}.xls`);
}

export function downloadPdf({ filename = 'report.pdf', title, subtitle, blocks }) {
  const pdfStr = buildPdfString({ title, subtitle, blocks });
  const blob = new Blob([pdfStr], { type: 'application/pdf' });
  triggerDownload(blob, filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderPrintTable(headers = [], rows = [], align = []) {
  const th = headers
    .map((h, i) => `<th style="text-align:${align[i] || 'left'}">${escapeHtml(h)}</th>`)
    .join('');
  const bodyRows = (rows.length ? rows : [headers.map((_, i) => (i === 0 ? 'No records for selected period' : '-'))])
    .map(
      (r) =>
        `<tr>${r
          .map((c, i) => `<td style="text-align:${align[i] || 'left'}">${escapeHtml(c)}</td>`)
          .join('')}</tr>`
    )
    .join('');
  return `<table><thead><tr>${th}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

export function renderPrintKpiGrid(items = []) {
  return `<div class="kpis">${items
    .map(
      (k) =>
        `<div class="kpi"><div class="k-label">${escapeHtml(k.label)}</div><div class="k-val">${escapeHtml(k.value)}</div></div>`
    )
    .join('')}</div>`;
}

export function printReport({ title = 'Report', subtitle = '', bodyHtml = '' }) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; color: #1c1917; margin: 0; font-size: 11px; line-height: 1.4; }
h1 { font-size: 20px; margin: 0 0 4px 0; color: #431407; }
.sub { color: #57534e; font-size: 12px; margin-bottom: 4px; }
.meta { color: #78716c; font-size: 10px; margin-bottom: 10px; }
h2 { font-size: 13px; margin: 16px 0 6px 0; color: #78350f; border-bottom: 1.5px solid #d6d3d1; padding-bottom: 3px; page-break-after: avoid; }
table { width: 100%; border-collapse: collapse; margin-bottom: 10px; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th { background: #78350f; color: #fff; font-weight: bold; padding: 5px 6px; border: 1px solid #78350f; font-size: 10px; }
td { padding: 4px 6px; border: 1px solid #e7e5e4; font-size: 10px; }
tr:nth-child(even) td { background: #fafaf9; }
.kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }
.kpi { border: 1px solid #d6d3d1; border-radius: 6px; padding: 8px; background: #fafaf9; page-break-inside: avoid; }
.k-label { font-size: 10px; color: #57534e; font-weight: 600; }
.k-val { font-size: 14px; font-weight: bold; color: #1c1917; margin-top: 3px; }
.note { background: #fffbeb; border: 1px solid #fcd34d; padding: 8px 10px; border-radius: 6px; font-size: 10px; color: #78350f; margin-bottom: 10px; }
</style></head><body>
<h1>${escapeHtml(title)}</h1>
<div class="sub">${escapeHtml(subtitle)}</div>
<div class="meta">Generated: ${escapeHtml(new Date().toLocaleString())} | Cafe &amp; Bakery POS</div>
${bodyHtml}
</body></html>`);
  doc.close();

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch {
      cleanup();
      return;
    }
    setTimeout(cleanup, 60000);
  }, 250);
}

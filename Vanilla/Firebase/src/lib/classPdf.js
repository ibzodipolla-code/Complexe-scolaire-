import { identifierOf } from './types.js';
import { sanitizeDownloadName } from './urlSafety.js';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 48;
const MARGIN_TOP = 50;
const MARGIN_BOTTOM = 52;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const COL_ID_W = 148;
const COL_NAME_W = CONTENT_W - COL_ID_W;
const ROW_H = 26;
const HEADER_ROW_H = 28;

const WINANSI_MAP = {
  0x20ac: 0x80, 0x201a: 0x82, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94,
  0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99,
  0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

function encodePdfText(raw) {
  const normalized = String(raw ?? '').replace(/\s+/g, ' ').trim();
  const out = [];
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    let byte = 0x3f;
    if (code >= 0x20 && code <= 0x7e) byte = code;
    else if (code >= 0xa0 && code <= 0xff) byte = code;
    else if (code in WINANSI_MAP) byte = WINANSI_MAP[code];

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out.push('\\' + String.fromCharCode(byte));
    else if (byte >= 0x20 && byte <= 0x7e) out.push(String.fromCharCode(byte));
    else out.push('\\' + byte.toString(8).padStart(3, '0'));
  }
  return `(${out.join('')})`;
}

function truncateText(text, maxChars) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

export function sortStudentsByOrder(students) {
  return [...students].sort((a, b) => {
    const idA = (a.identifiant ?? identifierOf(a.email)).toUpperCase();
    const idB = (b.identifiant ?? identifierOf(b.email)).toUpperCase();
    const cmp = idA.localeCompare(idB, 'fr', { numeric: true });
    if (cmp !== 0) return cmp;
    return String(a.full_name ?? '').localeCompare(String(b.full_name ?? ''), 'fr');
  });
}

function formatDateFr(date) {
  try {
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function buildClassRosterPdfBytes(className, students, generatedAt = new Date()) {
  const ordered = sortStudentsByOrder(students);
  const cleanClassName = String(className ?? '').trim() || 'Classe';
  const countLabel = `${ordered.length} ${ordered.length > 1 ? 'élèves' : 'élève'}`;
  const dateLabel = `Édité le ${formatDateFr(generatedAt)}`;

  const pages = [];
  let rowIndex = 0;

  while (rowIndex < ordered.length || pages.length === 0) {
    const isFirstPage = pages.length === 0;
    const cmds = [];
    let y = PAGE_H - MARGIN_TOP;

    if (isFirstPage) {
      cmds.push('0.098 0.451 0.341 rg');
      cmds.push(`${MARGIN_X.toFixed(2)} ${(y - 4).toFixed(2)} ${CONTENT_W.toFixed(2)} 4 re f`);
      y -= 24;

      cmds.push('0.35 0.40 0.45 rg');
      cmds.push(`BT /F2 9.5 Tf ${MARGIN_X.toFixed(2)} ${y.toFixed(2)} Td ${encodePdfText('CSSE-SADA TAMIMOU WANE  ·  Lycée scientifique privé, Mbour')} Tj ET`);
      y -= 28;

      cmds.push('0.06 0.09 0.12 rg');
      cmds.push(`BT /F2 22 Tf ${MARGIN_X.toFixed(2)} ${y.toFixed(2)} Td ${encodePdfText(truncateText(cleanClassName, 40))} Tj ET`);
      y -= 19;

      cmds.push('0.35 0.40 0.45 rg');
      cmds.push(`BT /F1 10 Tf ${MARGIN_X.toFixed(2)} ${y.toFixed(2)} Td ${encodePdfText(`Liste des élèves et identifiants  ·  ${countLabel}  ·  ${dateLabel}`)} Tj ET`);
      y -= 22;
    } else {
      cmds.push('0.098 0.451 0.341 rg');
      cmds.push(`${MARGIN_X.toFixed(2)} ${(y - 2).toFixed(2)} ${CONTENT_W.toFixed(2)} 2 re f`);
      y -= 18;
      cmds.push('0.06 0.09 0.12 rg');
      cmds.push(`BT /F2 13 Tf ${MARGIN_X.toFixed(2)} ${y.toFixed(2)} Td ${encodePdfText(truncateText(cleanClassName, 56))} Tj ET`);
      y -= 18;
    }

    const headerBottomY = y - HEADER_ROW_H;
    cmds.push('0.098 0.451 0.341 rg');
    cmds.push(`${MARGIN_X.toFixed(2)} ${headerBottomY.toFixed(2)} ${CONTENT_W.toFixed(2)} ${HEADER_ROW_H.toFixed(2)} re f`);

    cmds.push('1 1 1 rg');
    cmds.push(`BT /F2 10.5 Tf ${(MARGIN_X + 12).toFixed(2)} ${(headerBottomY + 9.5).toFixed(2)} Td ${encodePdfText('Nom complet')} Tj ET`);
    cmds.push(`BT /F2 10.5 Tf ${(MARGIN_X + COL_NAME_W + 12).toFixed(2)} ${(headerBottomY + 9.5).toFixed(2)} Td ${encodePdfText('Identifiant')} Tj ET`);

    cmds.push('0.75 0.88 0.83 RG 0.6 w');
    cmds.push(`${(MARGIN_X + COL_NAME_W).toFixed(2)} ${headerBottomY.toFixed(2)} m ${(MARGIN_X + COL_NAME_W).toFixed(2)} ${y.toFixed(2)} l S`);

    y = headerBottomY;

    if (ordered.length === 0) {
      const emptyBottomY = y - 42;
      cmds.push('0.97 0.98 0.99 rg');
      cmds.push(`${MARGIN_X.toFixed(2)} ${emptyBottomY.toFixed(2)} ${CONTENT_W.toFixed(2)} 42 re f`);
      cmds.push('0.80 0.84 0.88 RG 0.7 w');
      cmds.push(`${MARGIN_X.toFixed(2)} ${emptyBottomY.toFixed(2)} ${CONTENT_W.toFixed(2)} 42 re S`);
      cmds.push('0.35 0.40 0.45 rg');
      cmds.push(`BT /F1 10.5 Tf ${(MARGIN_X + 12).toFixed(2)} ${(emptyBottomY + 17).toFixed(2)} Td ${encodePdfText('Aucun élève inscrit dans cette classe.')} Tj ET`);
      pages.push(cmds.join('\n'));
      break;
    }

    const tableTopY = y;
    const minY = MARGIN_BOTTOM + 20;

    while (rowIndex < ordered.length && y - ROW_H >= minY) {
      const student = ordered[rowIndex];
      const rowBottomY = y - ROW_H;
      if (rowIndex % 2 === 1) {
        cmds.push('0.955 0.968 0.963 rg');
        cmds.push(`${MARGIN_X.toFixed(2)} ${rowBottomY.toFixed(2)} ${CONTENT_W.toFixed(2)} ${ROW_H.toFixed(2)} re f`);
      } else {
        cmds.push('1 1 1 rg');
        cmds.push(`${MARGIN_X.toFixed(2)} ${rowBottomY.toFixed(2)} ${CONTENT_W.toFixed(2)} ${ROW_H.toFixed(2)} re f`);
      }

      cmds.push('0.84 0.87 0.89 RG 0.5 w');
      cmds.push(`${MARGIN_X.toFixed(2)} ${rowBottomY.toFixed(2)} m ${(MARGIN_X + CONTENT_W).toFixed(2)} ${rowBottomY.toFixed(2)} l S`);

      const displayName = truncateText(student.full_name || '—', 52);
      const displayId = truncateText((student.identifiant ?? identifierOf(student.email)).toUpperCase(), 22);

      cmds.push('0.08 0.11 0.15 rg');
      cmds.push(`BT /F1 10.5 Tf ${(MARGIN_X + 12).toFixed(2)} ${(rowBottomY + 8.5).toFixed(2)} Td ${encodePdfText(displayName)} Tj ET`);

      cmds.push('0.098 0.36 0.27 rg');
      cmds.push(`BT /F3 10.5 Tf ${(MARGIN_X + COL_NAME_W + 12).toFixed(2)} ${(rowBottomY + 8.5).toFixed(2)} Td ${encodePdfText(displayId)} Tj ET`);

      y = rowBottomY;
      rowIndex += 1;
    }

    cmds.push('0.76 0.80 0.84 RG 0.7 w');
    cmds.push(`${MARGIN_X.toFixed(2)} ${y.toFixed(2)} ${CONTENT_W.toFixed(2)} ${(tableTopY - y).toFixed(2)} re S`);
    cmds.push(`${(MARGIN_X + COL_NAME_W).toFixed(2)} ${y.toFixed(2)} m ${(MARGIN_X + COL_NAME_W).toFixed(2)} ${tableTopY.toFixed(2)} l S`);

    pages.push(cmds.join('\n'));
  }

  const totalPages = pages.length;
  const pageStreams = pages.map((body, idx) => {
    const footerY = 28;
    const footer = [
      '0.85 0.88 0.90 RG 0.5 w',
      `${MARGIN_X.toFixed(2)} ${(footerY + 12).toFixed(2)} m ${(MARGIN_X + CONTENT_W).toFixed(2)} ${(footerY + 12).toFixed(2)} l S`,
      '0.45 0.50 0.55 rg',
      `BT /F1 8.5 Tf ${MARGIN_X.toFixed(2)} ${footerY.toFixed(2)} Td ${encodePdfText(`CSSE-SADA TAMIMOU WANE  ·  ${truncateText(cleanClassName, 40)}`)} Tj ET`,
      `BT /F1 8.5 Tf ${(PAGE_W - MARGIN_X - 56).toFixed(2)} ${footerY.toFixed(2)} Td ${encodePdfText(`Page ${idx + 1} / ${totalPages}`)} Tj ET`,
    ].join('\n');
    return `${body}\n${footer}`;
  });

  const objects = [];
  const pageObjNums = [];
  objects.push('');
  objects.push('');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');

  for (const stream of pageStreams) {
    const contentObjNum = objects.length + 1;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageObjNum = objects.length + 1;
    pageObjNums.push(pageObjNum);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    );
  }

  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`;

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteOffset = 0;

  const push = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    byteOffset += bytes.length;
  };

  push('%PDF-1.4\n');
  const binComment = new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  chunks.push(binComment);
  byteOffset += binComment.length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = byteOffset;
  push(`xref\n0 ${objects.length + 1}\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}

export function classRosterPdfFilename(className) {
  const slug = String(className ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return sanitizeDownloadName(`liste-${slug || 'classe'}.pdf`, 'liste-classe.pdf');
}

export function downloadClassRosterPdf(className, students) {
  const pdfBytes = buildClassRosterPdfBytes(className, students);
  const buffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength);
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = classRosterPdfFilename(className);
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

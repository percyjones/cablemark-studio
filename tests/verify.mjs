import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Engine from '../src/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 1. Validate EVERY built-in template and extra LabelFlex preset fits strictly inside its sheet
console.log(`Testing ${Engine.BUILTIN_TEMPLATES.length} built-in templates + ${Engine.EXTRA_LABELFLEX_PRESETS.length} extra LabelFlex presets...`);
for (const tpl of [...Engine.BUILTIN_TEMPLATES, ...Engine.EXTRA_LABELFLEX_PRESETS]) {
  const res = Engine.validateTemplate(tpl);
  assert.equal(res.valid, true, `Template ${tpl.partNo} (${tpl.id}) failed validation: ${res.errors.join('; ')}`);
}
const centered = Engine.computeCenteredMargins({
  sheetSize: 'letter',
  cols: 2,
  rows: 10,
  labelWidthMm: 80,
  labelHeightMm: 20,
  gapXMm: 10,
  gapYMm: 5,
});
assert.equal(centered.marginLeftMm, 22.95);
assert.equal(centered.marginTopMm, 17.2);
console.log('  OK: All built-in templates, extra LabelFlex presets, and auto-center math verified.');

// 2. Test sequence generator (numeric + alpha + line2 + qty)
const numSeq = Engine.generateSequence({
  prefix: 'IDF1-P01-',
  mode: 'numeric',
  start: 1,
  count: 24,
  step: 1,
  pad: 3,
  suffix: '-A',
  line2: 'RM-{n}',
  qty: 2,
});
assert.equal(numSeq.length, 24);
assert.equal(numSeq[0].line1, 'IDF1-P01-001-A');
assert.equal(numSeq[0].line2, 'RM-001');
assert.equal(numSeq[0].qty, 2);
assert.equal(numSeq[23].line1, 'IDF1-P01-024-A');

const alphaSeq = Engine.generateSequence({
  prefix: 'TRK-',
  mode: 'alpha',
  alphaStart: 'Y',
  count: 4,
  step: 1,
  qty: 1,
});
assert.deepEqual(alphaSeq.map((x) => x.line1), ['TRK-Y', 'TRK-Z', 'TRK-AA', 'TRK-AB']);
console.log('  OK: Sequence generator (numeric, zero-pad, alpha rollover, Line 2, Qty).');

// 3. Test Excel TSV & CSV paste parser
const tsv = 'Cable ID\tLocation\tQty\nCAB-01\tRM 101\t2\nCAB-02\tRM 102\t4\nCAB-03\n';
const parsedTsv = Engine.parseSpreadsheetPaste(tsv, 1);
assert.equal(parsedTsv.length, 3);
assert.deepEqual(parsedTsv[0], { line1: 'CAB-01', line2: 'RM 101', qty: 2 });
assert.deepEqual(parsedTsv[1], { line1: 'CAB-02', line2: 'RM 102', qty: 4 });
assert.deepEqual(parsedTsv[2], { line1: 'CAB-03', line2: '', qty: 1 });

const csv = '"IDF1, A01","Rack 1",3\nIDF1-A02,Rack 2,1';
const parsedCsv = Engine.parseSpreadsheetPaste(csv, 1);
assert.equal(parsedCsv.length, 2);
assert.deepEqual(parsedCsv[0], { line1: 'IDF1, A01', line2: 'Rack 1', qty: 3 });
console.log('  OK: Excel TSV and quoted CSV parser.');

// 4. Test pagination, multi-port strip packing, duplicates, and start-at-slot
const revPatch = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax107527'); // 64/sheet, 6 ports/strip
const layoutPatch = Engine.buildSheetPages(revPatch, numSeq, 62); // 24 * 2 = 48 items -> 8 strips, starting at slot 62 -> 3 on sheet 1, 5 on sheet 2
assert.equal(layoutPatch.totalItems, 48);
assert.equal(layoutPatch.totalPhysicalLabels, 8);
assert.equal(layoutPatch.totalPages, 2);
assert.equal(layoutPatch.pages[0].slots[60].status, 'skipped');
assert.equal(layoutPatch.pages[0].slots[61].status, 'filled');
assert.equal(layoutPatch.pages[0].slots[63].status, 'filled');
assert.equal(layoutPatch.pages[1].slots[0].status, 'filled');
assert.equal(layoutPatch.pages[1].slots[4].status, 'filled');
assert.equal(layoutPatch.pages[1].slots[5].status, 'empty');

// 4b. Test Start New Strip break on multi-port Patch Panel (4 ports + break + 6 ports -> 2 strips)
const breakPatchRows = [
  ...Engine.generateSequence({ prefix: 'P01-', start: 1, count: 4, pad: 2, qty: 1 }),
  { isBreak: true },
  ...Engine.generateSequence({ prefix: 'P02-', start: 1, count: 6, pad: 2, qty: 1 }),
];
const breakPatchLayout = Engine.buildSheetPages(revPatch, breakPatchRows, 1);
assert.equal(breakPatchLayout.totalPhysicalLabels, 2);
assert.equal(breakPatchLayout.pages[0].slots[0].content.ports.length, 4);
assert.equal(breakPatchLayout.pages[0].slots[1].content.ports.length, 6);
assert.equal(breakPatchLayout.pages[0].slots[1].content.ports[0].line1, 'P02-01');
assert.deepEqual(breakPatchLayout.rowPlacements[0][0], { page: 1, slot: 1, row: 1, col: 1, port: 1 });
assert.deepEqual(breakPatchLayout.rowPlacements[3][0], { page: 1, slot: 1, row: 1, col: 1, port: 4 });
assert.deepEqual(breakPatchLayout.rowPlacements[5][0], { page: 1, slot: 2, row: 1, col: 2, port: 1 });

// 4c. Test Start New Strip / Row break on multi-column Cable Wraps (5 wraps + break + 4 wraps on 8-col sheet)
const wrapForBreak = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax101555'); // 8 cols x 6 rows
const breakWrapRows = [
  ...Engine.generateSequence({ prefix: 'CAB-', start: 1, count: 5, pad: 2, qty: 1 }),
  { isBreak: true },
  ...Engine.generateSequence({ prefix: 'FIB-', start: 1, count: 4, pad: 2, qty: 1 }),
];
const breakWrapLayout = Engine.buildSheetPages(wrapForBreak, breakWrapRows, 1);
assert.equal(breakWrapLayout.pages[0].slots[4].status, 'filled'); // Row 1 Col 5
assert.equal(breakWrapLayout.pages[0].slots[5].status, 'empty');  // Row 1 Col 6 blank
assert.equal(breakWrapLayout.pages[0].slots[7].status, 'empty');  // Row 1 Col 8 blank
assert.equal(breakWrapLayout.pages[0].slots[8].status, 'filled'); // Row 2 Col 1
assert.equal(breakWrapLayout.pages[0].slots[8].content.ports[0].line1, 'FIB-01');
assert.equal(breakWrapLayout.rowPlacements[6][0].slot, 9);

// 4d. Test blank lines pasted from Excel/CSV becoming blank ports (P1, P2, P3, 7 blanks, P11, P12)
const sparsePaste = 'P1\nP2\nP3\n\n\n\n\n\n\n\nP11\nP12\n';
const sparseRows = Engine.parseSpreadsheetPaste(sparsePaste, 1);
assert.equal(sparseRows.length, 12);
assert.equal(sparseRows[0].line1, 'P1');
assert.equal(sparseRows[2].line1, 'P3');
assert.equal(sparseRows[3].isBlank, true);
assert.equal(sparseRows[9].isBlank, true);
assert.equal(sparseRows[10].line1, 'P11');
assert.equal(sparseRows[11].line1, 'P12');

// On a 6-port patch panel strip: Strip 1 = [P1, P2, P3, blank, blank, blank], Strip 2 = [blank, blank, blank, blank, P11, P12]
const sparse6 = Engine.buildSheetPages(revPatch, sparseRows, 1);
assert.equal(sparse6.totalItems, 5);
assert.equal(sparse6.totalPhysicalLabels, 2);
assert.equal(sparse6.pages[0].slots[0].status, 'filled');
assert.equal(sparse6.pages[0].slots[1].status, 'filled');
assert.deepEqual(sparse6.rowPlacements[0][0], { page: 1, slot: 1, row: 1, col: 1, port: 1 });
assert.deepEqual(sparse6.rowPlacements[3][0], { page: 1, slot: 1, row: 1, col: 1, port: 4 });
assert.deepEqual(sparse6.rowPlacements[10][0], { page: 1, slot: 2, row: 1, col: 2, port: 5 });
assert.deepEqual(sparse6.rowPlacements[11][0], { page: 1, slot: 2, row: 1, col: 2, port: 6 });

// On a 12-port patch panel strip: Strip 1 = [P1, P2, P3, 7 blanks, P11, P12]
const patch12 = Object.assign({}, revPatch, { portsPerStrip: 12 });
const sparse12 = Engine.buildSheetPages(patch12, sparseRows, 1);
assert.equal(sparse12.totalItems, 5);
assert.equal(sparse12.totalPhysicalLabels, 1);
assert.deepEqual(sparse12.rowPlacements[10][0], { page: 1, slot: 1, row: 1, col: 1, port: 11 });
assert.deepEqual(sparse12.rowPlacements[11][0], { page: 1, slot: 1, row: 1, col: 1, port: 12 });

// Test keepBlankLines: false skips blank lines, and Excel 2-column blank row ("\t") keeps blank port
const strippedRows = Engine.parseSpreadsheetPaste(sparsePaste, 1, { keepBlankLines: false });
assert.equal(strippedRows.length, 5);
const tsvBlankRow = Engine.parseSpreadsheetPaste('P1\tRM1\n\t\nP3\tRM3\n', 1);
assert.equal(tsvBlankRow.length, 3);
assert.equal(tsvBlankRow[1].isBlank, true);

console.log('  OK: Multi-page slot pagination, partial-sheet start slot, strip breaks, blank ports, and rowPlacements.');

// 5. Verify generated PDF byte-accurate xref table, MediaBox, and calibration offsets
function assertValidPdf(pdfStr, expectedPages, expectedMediaBox) {
  assert.ok(pdfStr.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4');
  assert.ok(pdfStr.trimEnd().endsWith('%%EOF'), 'PDF must end with %%EOF');

  const startxrefMatch = pdfStr.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startxrefMatch, 'Missing startxref');
  const startxref = parseInt(startxrefMatch[1], 10);
  const buf = Buffer.from(pdfStr, 'utf8');
  assert.equal(buf.subarray(startxref, startxref + 4).toString('utf8'), 'xref', 'startxref offset must point exactly to xref');

  const xrefSection = pdfStr.slice(startxref);
  const entryMatches = [...xrefSection.matchAll(/^(\d{10}) 00000 n $/gm)];
  assert.ok(entryMatches.length >= 6, 'Expected at least 6 PDF objects in xref');
  for (let i = 0; i < entryMatches.length; i++) {
    const offset = parseInt(entryMatches[i][1], 10);
    const expectedPrefix = `${i + 1} 0 obj\n`;
    assert.equal(
      buf.subarray(offset, offset + expectedPrefix.length).toString('utf8'),
      expectedPrefix,
      `Object ${i + 1} xref offset ${offset} mismatch`
    );
  }

  const countMatch = pdfStr.match(/\/Count (\d+)/);
  assert.equal(parseInt(countMatch[1], 10), expectedPages, `Expected ${expectedPages} pages in PDF`);
  const mb = expectedMediaBox || '[0 0 612.000 792.000]';
  assert.ok(pdfStr.includes(`/MediaBox ${mb}`), `Expected MediaBox ${mb}`);
}

const pdfPatch = Engine.generateLabelsPdf(revPatch, numSeq, {
  startSlot: 62,
  offsetXMm: 1.5,
  offsetYMm: -0.75,
  showOutlines: true,
});
assertValidPdf(pdfPatch, 2);
assert.ok(pdfPatch.includes('(IDF1-P01-001-A)'), 'PDF stream must contain first label ID');
assert.ok(pdfPatch.includes('(IDF1-P01-024-A)'), 'PDF stream must contain last label ID');

const wrapTpl = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax101555');
const pdfWrap = Engine.generateLabelsPdf(wrapTpl, numSeq.slice(0, 6), {
  wrapRepeat: 'auto',
  fontFamily: 'mono',
  bold: true,
});
assertValidPdf(pdfWrap, 1);

const pdfCal = Engine.generateCalibrationPdf(revPatch, { offsetXMm: 0.5, offsetYMm: -0.5 });
assertValidPdf(pdfCal, 1);
assert.ok(pdfCal.includes('CABLEMARK 1:1 PRINTER CALIBRATION SHEET'));

// 6. Verify BIX pair tick geometry (Dual-Row 12-cable & Single-Row 6-cable) & BIX vector PDF output
const bix12Tpl = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax101533-12port');
assert.ok(bix12Tpl, 'BIX Dual-Row 12-cable preset must exist');
assert.equal(bix12Tpl.labelHeightMm, 15.8, 'BIX strip height should match Belden PD534329 (15.8 mm)');
assert.equal(bix12Tpl.gapYMm, 0, 'BIX perforated strips should be 0 mm butt-cut pitch');
const geo12 = Engine.computeBixGeometry(bix12Tpl, {
  rowsPerStrip: 2,
  totalPairs: 24,
  groupPairs: 4,
  tickPosition: 'both',
  showPairTicks: true,
  showPairNumbers: false,
  showGroupDividers: false,
  insetMm: 7.8,
});
assert.equal(geo12.rowsPerStrip, 2);
assert.equal(geo12.colsPerRow, 6);
assert.equal(geo12.cellCount, 12);
assert.equal(geo12.sparePairs, 0);
assert.equal(geo12.ticks.length, 25);
assert.ok(Math.abs(geo12.pairPitchMm - 6.35) < 0.01, `Expected 6.35 mm pitch, got ${geo12.pairPitchMm}`);
assert.equal(geo12.cells[0].rowIndex, 0);
assert.equal(geo12.cells[5].rowIndex, 0);
assert.equal(geo12.cells[6].rowIndex, 1);
assert.equal(geo12.cells[11].rowIndex, 1);
assert.ok(geo12.cells[0].yMm + geo12.cells[0].hMm < geo12.centerLineYMm, 'Top row must sit strictly above center divider');
assert.ok(geo12.cells[6].yMm > geo12.centerLineYMm, 'Bottom row must sit strictly below center divider');

const bix4Tpl = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax101533-4pair');
assert.ok(bix4Tpl, 'BIX Single-Row 4-pair preset must exist');
const geo4 = Engine.computeBixGeometry(bix4Tpl, {
  rowsPerStrip: 1,
  totalPairs: 25,
  groupPairs: 4,
  tickPosition: 'both',
  showPairTicks: true,
  showPairNumbers: true,
  showGroupDividers: true,
  insetMm: 4.6,
});
assert.equal(geo4.cellCount, 6);
assert.equal(geo4.sparePairs, 1);
assert.equal(geo4.ticks.length, 26);
assert.equal(geo4.pairCenters.length, 25);
assert.ok(Math.abs(geo4.pairPitchMm - 6.352) < 0.01, `Expected ~6.35 mm pair pitch, got ${geo4.pairPitchMm}`);
assert.equal(geo4.cells[0].startPair, 1);
assert.equal(geo4.cells[0].endPair, 4);
assert.equal(geo4.cells[5].startPair, 21);
assert.equal(geo4.cells[5].endPair, 24);
assert.ok(geo4.textArea.yOffsetMm >= 3.5 && geo4.textArea.hMm >= 7.0);

const geo1Pr = Engine.computeBixGeometry(bix4Tpl, { rowsPerStrip: 1, totalPairs: 25, groupPairs: 1 });
assert.equal(geo1Pr.cellCount, 25);
assert.equal(geo1Pr.majorStep, 5);

const bix12Rows = Engine.generateSequence({ prefix: 'J15.30-', start: 1, count: 12, pad: 2, qty: 1 });
const pdfBix = Engine.generateLabelsPdf(bix12Tpl, bix12Rows, {
  bixColorId: 'white',
  printBixFill: false,
  fontFamily: 'roboto_cond',
  bold: true,
  bix: {
    rowsPerStrip: 2,
    totalPairs: 24,
    groupPairs: 4,
    tickPosition: 'both',
    showPairTicks: true,
    showPairNumbers: true,
    showGroupDividers: false,
    insetMm: 7.8,
  },
});
assertValidPdf(pdfBix, 1);
assert.ok(pdfBix.includes('(J15.30-01)'), 'BIX Dual-Row PDF must include first top-row cable ID');
assert.ok(pdfBix.includes('(J15.30-06)'), 'BIX Dual-Row PDF must include last top-row cable ID');
assert.ok(pdfBix.includes('(J15.30-07)'), 'BIX Dual-Row PDF must include first bottom-row cable ID');
assert.ok(pdfBix.includes('(J15.30-12)'), 'BIX Dual-Row PDF must include 12th cable ID');
assert.ok(pdfBix.includes('(24) Tj'), 'BIX PDF with pair numbers enabled must include pair 24');
assert.ok(pdfBix.includes('/Subtype /TrueType'), 'Embedded open-source font PDF must embed TrueType font');
assert.ok(pdfBix.includes('CBLMRK+RobotoCondensed-Bold'), 'BIX PDF must embed RobotoCondensed-Bold');
const expectedRightEndX = ((bix12Tpl.marginLeftMm + geo12.insetLeftMm + geo12.pairSpanMm) * Engine.MM_TO_PT).toFixed(3);
const expectedRightEdgeX = ((bix12Tpl.marginLeftMm + bix12Tpl.labelWidthMm) * Engine.MM_TO_PT).toFixed(3);
assert.ok(pdfBix.includes(`${expectedRightEndX} `) && !pdfBix.includes(` ${expectedRightEdgeX} `), 'BIX dual-row center line must stop at last pair and frame right end symmetrically');

// Test independent asymmetric Left & Right BIX gaps (e.g. Left 12.0 mm, Right 3.6 mm -> exact 152.4 mm / 6.35 mm pitch shifted right)
const geoAsym = Engine.computeBixGeometry(bix12Tpl, {
  rowsPerStrip: 2,
  totalPairs: 24,
  groupPairs: 4,
  insetLeftMm: 12.0,
  insetRightMm: 3.6,
});
assert.equal(geoAsym.insetLeftMm, 12.0);
assert.equal(geoAsym.insetRightMm, 3.6);
assert.ok(Math.abs(geoAsym.pairSpanMm - 152.4) < 0.01, `Expected 152.4 mm span, got ${geoAsym.pairSpanMm}`);
assert.ok(Math.abs(geoAsym.pairPitchMm - 6.35) < 0.01);
assert.equal(geoAsym.ticks[0].xMm, 12.0);
assert.ok(Math.abs(geoAsym.ticks[24].xMm - 164.4) < 0.01);
const pdfBixAsym = Engine.generateLabelsPdf(bix12Tpl, bix12Rows, {
  bix: { rowsPerStrip: 2, totalPairs: 24, groupPairs: 4, insetLeftMm: 12.0, insetRightMm: 3.6 },
});
assertValidPdf(pdfBixAsym, 1);
const asymLeftPt = ((bix12Tpl.marginLeftMm + 12.0) * Engine.MM_TO_PT).toFixed(3);
const asymRightPt = ((bix12Tpl.marginLeftMm + 164.4) * Engine.MM_TO_PT).toFixed(3);
assert.ok(pdfBixAsym.includes(`${asymLeftPt} `) && pdfBixAsym.includes(`${asymRightPt} `), 'Asymmetric BIX PDF must use independent left and right gap coordinates');

// Test BIX right-side gap logo: built-in CableMark Pro vector emblem + custom uploaded JPEG (/XObject /Im1) + 90° rotation
const pdfBixBrandLogo = Engine.generateLabelsPdf(bix12Tpl, bix12Rows, {
  fontFamily: 'roboto_cond',
  bold: true,
  bix: {
    rowsPerStrip: 2,
    totalPairs: 24,
    groupPairs: 4,
    insetLeftMm: 3.5,
    insetRightMm: 14.5,
    rightLogoMode: 'brand',
    rightLogoRotate: 0,
  },
});
assertValidPdf(pdfBixBrandLogo, 1);

const sampleLogoJpegB64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAA8AHgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5l0DSNR17VodK0q3+0Xk+7y496pu2qWPLEAcAnrXWf8Kj+If/AEL/AP5OQf8AxdHwE/5Kzov/AG3/APREldX8XPiL4y0H4h6npWlax9ns4PK8uP7NC+3dCjHlkJPJJ615OY5jmX9pLA4FQ+DnbnzfzNdH6dO+p34XC4T6o8RiHL4uX3bdr9TlP+FR/EP/AKF//wAnIP8A4uj/AIVH8Q/+hf8A/JyD/wCLo/4W58Q/+hg/8k4P/iKP+FufEP8A6GD/AMk4P/iKP+Ml/wCnH/lQP+Ej/p5/5KH/AAqP4h/9C/8A+TkH/wAXR/wqP4h/9C//AOTkH/xdH/C3PiH/ANDB/wCScH/xFH/C3PiH/wBDB/5Jwf8AxFH/ABkv/Tj/AMqB/wAJH/Tz/wAlD/hUfxD/AOhf/wDJyD/4uj/hUfxD/wChf/8AJyD/AOLo/wCFufEP/oYP/JOD/wCIo/4W58Q/+hg/8k4P/iKP+Ml/6cf+VA/4SP8Ap5/5KH/Co/iH/wBC/wD+TkH/AMXR/wAKj+If/Qv/APk5B/8AF0f8Lc+If/Qwf+ScH/xFH/C3PiH/ANDB/wCScH/xFH/GS/8ATj/yoH/CR/08/wDJQ/4VH8Q/+hf/APJyD/4uj/hUfxD/AOhf/wDJyD/4uj/hbnxD/wChg/8AJOD/AOIo/wCFufEP/oYP/JOD/wCIo/4yX/px/wCVA/4SP+nn/kof8Kj+If8A0L//AJOQf/F0f8Kj+If/AEL/AP5OQf8AxdH/AAtz4h/9DB/5Jwf/ABFdX8I/iL4y174h6ZpWq6x9os5/N8yP7NCm7bC7DlUBHIB61hisRxHhaE68/Y2im3bnvZK5pRpZVWqRpx9peTS+z1PKNf0jUdB1abStVt/s95Bt8yPer7dyhhypIPBB60V1nx7/AOSs61/2w/8AREdFfRZdiJYrB0q895Ri3ba7SZ5WLpKjXnTjtFtfcw+An/JWdF/7b/8AoiSj49/8lZ1r/th/6Ijo+An/ACVnRf8Atv8A+iJKPj3/AMlZ1r/th/6IjrxP+al/7gf+5D0f+ZR/3E/9tNzwD8Hf+Eq8J2Wvf8JF9j+1eZ+5+xeZt2yMn3vMGc7c9O9bv/DPn/U3f+U3/wC213XwE/5JNov/AG3/APR8ldzX5/mvFmb0MdWpU61oxlJL3Y7JtLofT4LJMDVw1OcoauKb1fVep4Z/wz5/1N3/AJTf/tteb/FDwd/whGvwaV/aP2/zbVbjzPI8rGXdduNzf3M5z3r67r5v/ah/5H+x/wCwVH/6Nlr1uE+I8yzDMVRxFTmjZu1or8kjizvKcJhcK6lKFnddX+rM/wAG/A/4oeMPDdr4i8O+GPtul3e/yJ/t9tHv2OyN8ryBhhlYcjtWv/wzV8a/+hL/APKpZ/8Ax2vUfgH+0l4G8A/CbRfCWsaV4jnvrDz/ADZLS3haI755JBtLSqejjOQOc13X/DYXwz/6Afi7/wABLf8A+P1+ludS+iPkEo9z50/4Zq+Nf/Ql/wDlUs//AI7R/wAM1fGv/oS//KpZ/wDx2vov/hsL4Z/9APxd/wCAlv8A/H6P+Gwvhn/0A/F3/gJb/wDx+lz1ew+WPc+dP+GavjX/ANCX/wCVSz/+O0f8M1fGv/oS/wDyqWf/AMdr6L/4bC+Gf/QD8Xf+Alv/APH6P+Gwvhn/ANAPxd/4CW//AMfo56vYOWPc+aNb/Z9+L2i6NfaxqfhHyLGwt5Lm5l/tG1bZGilmbCyknABOACayPgJ/yVnRf+2//oiSvpH4h/tVfD3xF4A8ReH7LRvFMd1qelXNnC81tAEV5ImRSxExIGWGcAnHY183fAT/AJKzov8A23/9ESV5+cOTyzE8y+xP/wBJZ04BJYylb+aP5oPj3/yVnWv+2H/oiOij49/8lZ1r/th/6IjorTJP+Rbh/wDBD/0lCzH/AHur/il+bD4Cf8lZ0X/tv/6Iko+Pf/JWda/7Yf8AoiOj4Cf8lZ0X/tv/AOiJKPj3/wAlZ1r/ALYf+iI68v8A5qX/ALgf+5Ds/wCZR/3E/wDbT3P4Cf8AJJtF/wC2/wD6Pkrua+L7DxL4j0+0SzsPEGrWltHnZDBeSIi5JJwoOBySfxqf/hMvF/8A0NWu/wDgwl/+Kr5nH8B4jFYqrXVVJTk3s+ruevheJaVGjCm4P3Ul9yPsmvm/9qH/AJH+x/7BUf8A6Nlrhv8AhMvF/wD0NWu/+DCX/wCKrN1TU9S1W4W41TULu+mVNiyXMzSMFyTgFiTjJPHua9Dh7hCtlWNWInUUlZqyT6nLmme08bh3SjBrVH098B/hL8PvE/wo0bXNc8P/AGvULnz/ADpvtk6bts8iL8quAPlUDgdq7n/hQ/wo/wChV/8AKhdf/HK+HaK+8sfMn3F/wof4Uf8AQq/+VC6/+OUf8KH+FH/Qq/8AlQuv/jlfDtFFn3A+4v8AhQ/wo/6FX/yoXX/xyvjn4g2FppXj3xDpdhF5NpZ6pc28Ee4tsjSVlUZJJOAByTmsOimkAV3XwE/5Kzov/bf/ANESVwtd18BP+Ss6L/23/wDREleZnf8AyLcR/gn/AOks7cu/3ul/ij+aD49/8lZ1r/th/wCiI6KPj3/yVnWv+2H/AKIjooyT/kW4f/BD/wBJQZj/AL3V/wAUvzZQ+Eer6doPxD0zVdVuPs9nB5vmSbGfbuhdRwoJPJA6V6vr+r/AvXtWm1XVbj7ReT7fMk2XqbtqhRwoAHAA6V8+0Vy5jkFLHYlYr2s4SUeX3Jcul2+ze779jbC5nPD0XR5Iyje/vK+trdz3P/jHr/P2+j/jHr/P2+vDKK5f9WP+oyv/AODP+Abf2x/04p/+A/8ABPc/+Mev8/b6P+Mev8/b68Moo/1Y/wCoyv8A+DP+AH9sf9OKf/gP/BPc/wDjHr/P2+j/AIx6/wA/b68Moo/1Y/6jK/8A4M/4Af2x/wBOKf8A4D/wT3P/AIx6/wA/b6P+Mev8/b68Moo/1Y/6jK//AIM/4Af2x/04p/8AgP8AwT3P/jHr/P2+j/jHr/P2+vDKKP8AVj/qMr/+DP8AgB/bH/Tin/4D/wAE9z/4x6/z9vq/oGr/AAL0HVodV0q4+z3kG7y5Nl6+3cpU8MCDwSOlfPtFTPhWNSLhPF1mno056NfcOOdOLUo0Kaa/u/8ABOr+Lmr6dr3xD1PVdKuPtFnP5XlybGTdthRTwwBHII6UVylFfRYXDxwtCFCG0Ukr72SseVWqutUlUlvJt/ef/9k=';
const bixCustomCfg = {
  rowsPerStrip: 2,
  totalPairs: 24,
  groupPairs: 4,
  insetLeftMm: 3.5,
  insetRightMm: 14.5,
  rightLogoMode: 'custom',
  rightLogoRotate: 90,
  rightLogoDataUrl: 'data:image/jpeg;base64,' + sampleLogoJpegB64,
  rightLogoJpegBase64: sampleLogoJpegB64,
  rightLogoWidth: 120,
  rightLogoHeight: 60,
};
const geoCustomLogo = Engine.computeBixGeometry(bix12Tpl, bixCustomCfg);
const logoSvg = Engine.buildBixRightLogoSvg(geoCustomLogo, 0, 0, 1, 'color');
assert.ok(logoSvg.includes('<image ') && logoSvg.includes('rotate(90 '), 'SVG right-gap custom logo must render rotated <image>');
const pdfBixCustomLogo = Engine.generateLabelsPdf(bix12Tpl, bix12Rows, {
  fontFamily: 'roboto_cond',
  bold: true,
  bix: bixCustomCfg,
});
assertValidPdf(pdfBixCustomLogo, 1);
assert.ok(pdfBixCustomLogo.includes('/Subtype /Image'), 'Custom right-gap logo PDF must embed Image XObject');
assert.ok(pdfBixCustomLogo.includes('/Filter [/ASCII85Decode /DCTDecode]'), 'Custom right-gap logo PDF must use ASCII85+DCTDecode');
assert.ok(pdfBixCustomLogo.includes('/Im1 Do'), 'Custom right-gap logo PDF must draw /Im1 Do');
console.log('  OK: BIX Dual-Row 12-cable, independent Left/Right end gaps, right-gap logos (vector & custom JPEG), and PDF verified!');

// 7. Verify all FONT_CATALOG fonts, embedded TrueType PDF generation, font size cap/manual mode, and updated Belden layouts
assert.ok(Engine.FONT_CATALOG.length >= 9, 'Expected at least 9 fonts in FONT_CATALOG');
const faceCss = Engine.buildFontFaceCss();
for (const cssName of ['CMRoboto', 'CMRobotoCond', 'CMOpenSans', 'CMDejaVuSans', 'CMJetBrainsMono', 'CMDejaVuSerif']) {
  assert.ok(faceCss.includes(`'${cssName}'`), `buildFontFaceCss missing @font-face for ${cssName}`);
}
for (const f of Engine.FONT_CATALOG) {
  for (const bold of [false, true]) {
    const spec = Engine.getFontSpec(f.id, bold);
    const w = Engine.measureTextWidthPt('IDF1-P01-01', spec.pdfFontKey, 10);
    assert.ok(w > 20 && w < 120, `Unexpected measured width ${w} for ${f.id} bold=${bold}`);
  }
}

const pdfRoboto = Engine.generateLabelsPdf(revPatch, numSeq.slice(0, 12), {
  fontFamily: 'roboto',
  bold: true,
  autoFit: false,
  fontSizePt: 7.5,
  showOutlines: true,
});
assertValidPdf(pdfRoboto, 1);
assert.ok(pdfRoboto.includes('/Subtype /TrueType'), 'Roboto PDF must include /Subtype /TrueType');
assert.ok(pdfRoboto.includes('/FontFile2'), 'Roboto PDF must include /FontFile2');
assert.ok(pdfRoboto.includes('/Filter /ASCII85Decode'), 'Roboto PDF must include ASCII85Decode stream');
assert.ok(pdfRoboto.includes('CBLMRK+Roboto-Bold'), 'Roboto PDF must name embedded font CBLMRK+Roboto-Bold');
assert.ok(pdfRoboto.includes('/F7 7.50 Tf'), 'Manual fontSizePt 7.5 must emit /F7 7.50 Tf');

const pdfJetBrains = Engine.generateLabelsPdf(revPatch, [{ line1: 'P1', line2: '', qty: 1 }], {
  fontFamily: 'jetbrains',
  bold: false,
  autoFit: true,
  maxFontSizePt: 6.0,
});
assertValidPdf(pdfJetBrains, 1);
assert.ok(pdfJetBrains.includes('CBLMRK+JetBrainsMono'), 'JetBrains PDF must embed JetBrainsMono');
assert.ok(pdfJetBrains.includes('/F7 6.00 Tf'), 'maxFontSizePt 6.0 must cap auto-fit size to 6.00 pt');

const pdfSerif = Engine.generateLabelsPdf(revPatch, numSeq.slice(0, 6), {
  fontFamily: 'serif',
  bold: true,
});
assertValidPdf(pdfSerif, 1);
assert.ok(pdfSerif.includes('/F6 '), 'Standard serif bold must use /F6 (Times-Bold)');

const ax107712 = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax107712');
assert.equal(ax107712.cols * ax107712.rows, 144, 'AX107712 must be 144/sheet per Belden PB00175');
const ax107713 = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax107713');
assert.equal(ax107713.labelWidthMm, 55.0);
assert.equal(ax107713.labelHeightMm, 22.0);
const ax103275 = Engine.BUILTIN_TEMPLATES.find((t) => t.id === 'ax103275');
assert.equal(ax103275.sheetSize, 'letter_landscape', 'AX103275 (216.6 mm wide) must use US Letter Landscape');
const pdfLandscape = Engine.generateLabelsPdf(ax103275, numSeq.slice(0, 12), { fontFamily: 'opensans', bold: true });
assertValidPdf(pdfLandscape, 1, '[0 0 792.000 612.000]');
console.log('  OK: Open-source TrueType PDF embedding, font size controls, landscape sheet, and Belden datasheet updates verified!');

// 8. Verify CableMark Studio Pro top-of-sheet vector logo header fits cleanly above Row 1 on EVERY template
for (const tpl of [...Engine.BUILTIN_TEMPLATES, ...Engine.EXTRA_LABELFLEX_PRESETS]) {
  const sheet = Engine.SHEET_SIZES[tpl.sheetSize];
  const m = Engine.computeSheetHeaderMetrics(tpl, sheet);
  assert.ok(m, `Header metrics must be computed for ${tpl.partNo}`);
  assert.ok(m.ruleY < tpl.marginTopMm - 1.0, `Header ruleY (${m.ruleY}) must stay cleanly above Row 1 marginTop (${tpl.marginTopMm}) on ${tpl.partNo}`);
  assert.ok(m.leftX >= 8.0 && m.rightX <= sheet.widthMm - 8.0, `Header must stay within 8 mm horizontal safe margin on ${tpl.partNo}`);
}
assert.ok(pdfRoboto.includes('(Cable) Tj') && pdfRoboto.includes('(Mark) Tj') && pdfRoboto.includes('(PRO) Tj'), 'Label PDF must include CableMark Studio Pro header by default');
assert.ok(!pdfRoboto.includes('1:1 VECTOR'), 'Sheet header logo tagline should not include 1:1 VECTOR');
assert.ok(pdfCal.includes('(Cable) Tj') && pdfCal.includes('(PRO) Tj'), 'Calibration PDF must include CableMark Studio Pro header');

const pdfNoHeader = Engine.generateLabelsPdf(revPatch, numSeq.slice(0, 6), { showSheetHeader: false });
assertValidPdf(pdfNoHeader, 1);
assert.ok(!pdfNoHeader.includes('(STRUCTURED CABLING LABEL SYSTEM'), 'showSheetHeader: false must omit sheet header');

const pdfWrapTitled = Engine.generateLabelsPdf(wrapTpl, numSeq.slice(0, 8), {
  fontFamily: 'roboto',
  bold: true,
  showOutlines: true,
  showSheetHeader: true,
  headerColorMode: 'mono',
  sheetTitle: 'BLDG A - IDF-1 TRUNK WRAPS',
});
assertValidPdf(pdfWrapTitled, 1);
assert.ok(pdfWrapTitled.includes('BLDG A - IDF-1 TRUNK WRAPS'), 'Custom sheet title must appear in header');
const hdrSvg = Engine.buildSheetHeaderSvg(revPatch, Engine.SHEET_SIZES.letter, 1, 2, { showSheetHeader: true, sheetTitle: 'CORE-1' });
assert.ok(hdrSvg.includes('>PRO<') && hdrSvg.includes('CORE-1') && !hdrSvg.includes('VECTOR'), 'SVG sheet header must render PRO lockup and title without VECTOR');
console.log('  OK: CableMark Studio Pro vector logo & top-of-sheet header verified across all 32 layouts!');

// Save test PDFs to scratch for optional inspection
const outDir = path.join(__dirname, 'out');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'sample-patch.pdf'), pdfPatch, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-calibration.pdf'), pdfCal, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-bix.pdf'), pdfBix, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-bix-brand-logo.pdf'), pdfBixBrandLogo, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-bix-custom-logo.pdf'), pdfBixCustomLogo, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-roboto.pdf'), pdfRoboto, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-landscape.pdf'), pdfLandscape, 'utf8');
fs.writeFileSync(path.join(outDir, 'sample-wrap-mono.pdf'), pdfWrapTitled, 'utf8');

console.log('  OK: 1:1 Vector PDF 1.4 byte-offset xref, MediaBox, wrap & calibration PDFs verified!');
console.log('ALL TESTS PASSED.');

(function () {
  'use strict';

  const Engine = window.CableMarkEngine;
  const STORAGE_KEY = 'cablemark_studio_state_v1';

  // --- Default Starter Dataset (realistic 24-port IDF patch panel run) ---
  function getDefaultRows() {
    return Engine.generateSequence({
      prefix: 'IDF1-P01-',
      mode: 'numeric',
      start: 1,
      count: 24,
      step: 1,
      pad: 2,
      suffix: '',
      line2: '',
      qty: 1,
    });
  }

  // --- Application State ---
  const state = {
    activeLeftTab: 'data',        // 'templates' | 'data' | 'format'
    mobilePane: 'editor',         // 'editor' | 'preview'
    categoryFilter: 'all',
    templateSearch: '',
    selectedTemplateId: 'ax107527',
    customTemplates: [],
    templateMarginOverrides: {},  // { [tplId]: { marginLeftMm, marginTopMm, gapXMm, gapYMm } }
    marginUnit: 'mm',             // 'mm' | 'in'
    rows: getDefaultRows(),
    style: {
      fontFamily: 'roboto',       // 'roboto' | 'roboto_cond' | 'opensans' | 'dejavu' | 'jetbrains' | 'dejavu_serif' | 'sans' | 'mono' | 'serif'
      bold: true,
      autoFit: true,
      fontSizePt: 8,
      maxFontSizePt: 18,
      align: 'center',            // 'center' | 'left'
      wrapRepeat: 'auto',         // 'auto' | '1' | '2' | '3'
      textColorId: 'black',
      bixColorId: 'blue',
      printBixFill: false,
      showPortDividers: true,
      portsPerStripOverride: null, // null = use template default
      bix: Object.assign({}, Engine.DEFAULT_BIX_CONFIG),
    },
    print: {
      startSlot: 1,
      offsetXMm: 0,
      offsetYMm: 0,
      showOutlinesInPdf: false,
      showPreviewGuides: true,
      showSheetHeader: true,
      headerColorMode: 'color',   // 'color' | 'mono'
      sheetTitle: '',
    },
    previewPage: 1,
    previewZoom: 'fit',           // 'fit' | '100' | '140'
    inspectedSlotNumber: 1,
    seqOpen: false,
    seq: {
      prefix: 'IDF1-P02-',
      mode: 'numeric',
      start: 1,
      alphaStart: 'A',
      count: 24,
      step: 1,
      pad: 2,
      suffix: '',
      line2: '',
      qty: 2,
      startNewStrip: true,
    },
    pasteModalOpen: false,
    templateModalOpen: false,
    templateUnit: 'in',           // 'in' | 'mm'
    editingTemplate: null,
    toast: null,
  };

  let toastTimer = null;

  function ensureFontFacesInjected() {
    if (typeof document === 'undefined' || !Engine.buildFontFaceCss) return;
    if (document.getElementById('cm-font-faces')) return;
    const css = Engine.buildFontFaceCss();
    if (!css) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'cm-font-faces';
    styleEl.textContent = css;
    document.head.appendChild(styleEl);
  }

  function normalizeBixConfig(savedBix) {
    const merged = Object.assign({}, Engine.DEFAULT_BIX_CONFIG, savedBix || {});
    if (savedBix && savedBix.insetMm != null) {
      if (savedBix.insetLeftMm == null) merged.insetLeftMm = Number(savedBix.insetMm);
      if (savedBix.insetRightMm == null) merged.insetRightMm = Number(savedBix.insetMm);
    }
    delete merged.insetMm;
    return merged;
  }

  function loadPersistedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.customTemplates)) state.customTemplates = saved.customTemplates;
      if (saved.templateMarginOverrides && typeof saved.templateMarginOverrides === 'object') {
        state.templateMarginOverrides = saved.templateMarginOverrides;
      }
      if (saved.marginUnit === 'in' || saved.marginUnit === 'mm') state.marginUnit = saved.marginUnit;
      if (saved.selectedTemplateId) state.selectedTemplateId = saved.selectedTemplateId;
      if (Array.isArray(saved.rows) && saved.rows.length > 0) state.rows = saved.rows;
      if (saved.style) {
        const savedBix = saved.style.bix;
        Object.assign(state.style, saved.style);
        state.style.bix = normalizeBixConfig(savedBix);
        if (!state.style.maxFontSizePt) state.style.maxFontSizePt = 18;
      }
      if (saved.print) {
        Object.assign(state.print, saved.print);
        if (typeof state.print.showSheetHeader !== 'boolean') state.print.showSheetHeader = true;
        if (state.print.headerColorMode !== 'mono') state.print.headerColorMode = 'color';
        if (typeof state.print.sheetTitle !== 'string') state.print.sheetTitle = '';
      }
    } catch (_) {
      // Ignore storage errors inside restricted sandboxes
    }
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        selectedTemplateId: state.selectedTemplateId,
        customTemplates: state.customTemplates,
        templateMarginOverrides: state.templateMarginOverrides,
        marginUnit: state.marginUnit,
        rows: state.rows,
        style: state.style,
        print: state.print,
      }));
    } catch (_) {
      // Ignore storage quota / sandbox restrictions
    }
  }

  function showToast(msg, kind) {
    state.toast = { msg, kind: kind || 'info' };
    renderToast();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.toast = null;
      renderToast();
    }, 3200);
  }

  function getAllTemplates() {
    return [...Engine.BUILTIN_TEMPLATES, ...state.customTemplates];
  }

  function getBaseTemplateById(id) {
    const all = getAllTemplates();
    return all.find((t) => t.id === id) || Engine.BUILTIN_TEMPLATES[0];
  }

  function getActiveTemplate() {
    const base = getBaseTemplateById(state.selectedTemplateId);
    const marginOv = state.templateMarginOverrides && state.templateMarginOverrides[base.id];
    const merged = marginOv ? Object.assign({}, base, marginOv) : base;
    if (merged.category === 'bix') {
      const bixGeo = Engine.computeBixGeometry(merged, state.style.bix);
      return Object.assign({}, merged, { portsPerStrip: bixGeo ? bixGeo.cellCount : merged.portsPerStrip });
    }
    if (state.style.portsPerStripOverride && (merged.category === 'patch' || merged.category === 'custom')) {
      return Object.assign({}, merged, { portsPerStrip: state.style.portsPerStripOverride });
    }
    return merged;
  }

  function setTemplateMarginField(tplId, field, mmVal) {
    const base = getBaseTemplateById(tplId);
    const current = Object.assign({
      marginLeftMm: base.marginLeftMm,
      marginTopMm: base.marginTopMm,
      gapXMm: base.gapXMm,
      gapYMm: base.gapYMm,
    }, state.templateMarginOverrides[tplId] || {});
    current[field] = Math.max(0, Math.round(Number(mmVal) * 100) / 100);
    state.templateMarginOverrides[tplId] = current;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mmToIn(mm) {
    return (mm / 25.4).toFixed(2);
  }

  // --- PDF Download Helper ---
  function triggerDownload(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function exportLabelsPdf() {
    const tpl = getActiveTemplate();
    const pdfStr = Engine.generateLabelsPdf(tpl, state.rows, {
      startSlot: state.print.startSlot,
      offsetXMm: state.print.offsetXMm,
      offsetYMm: state.print.offsetYMm,
      showOutlines: state.print.showOutlinesInPdf,
      showPortDividers: state.style.showPortDividers,
      showSheetHeader: state.print.showSheetHeader !== false,
      headerColorMode: state.print.headerColorMode || 'color',
      sheetTitle: state.print.sheetTitle || '',
      fontFamily: state.style.fontFamily,
      bold: state.style.bold,
      autoFit: state.style.autoFit,
      fontSizePt: state.style.fontSizePt,
      maxFontSizePt: state.style.maxFontSizePt,
      align: state.style.align,
      wrapRepeat: state.style.wrapRepeat,
      textColorId: state.style.textColorId,
      bixColorId: state.style.bixColorId,
      printBixFill: state.style.printBixFill,
      bix: state.style.bix,
    });
    const safePart = (tpl.partNo || tpl.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const suffix = state.print.showOutlinesInPdf ? '_TEST_OUTLINES' : '_1to1';
    triggerDownload(pdfStr, `CableMarkPro_${safePart}${suffix}.pdf`, 'application/pdf');
    showToast(`Exported 1:1 PDF (${tpl.partNo}) — print at Actual Size / 100%`, 'success');
  }

  function exportCalibrationPdf() {
    const tpl = getActiveTemplate();
    const pdfStr = Engine.generateCalibrationPdf(tpl, {
      offsetXMm: state.print.offsetXMm,
      offsetYMm: state.print.offsetYMm,
      headerColorMode: state.print.headerColorMode || 'color',
      sheetTitle: state.print.sheetTitle || '',
    });
    const safePart = (tpl.partNo || tpl.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerDownload(pdfStr, `CableMarkPro_Calibration_${safePart}.pdf`, 'application/pdf');
    showToast('Calibration sheet downloaded — verify 100 × 100 mm box with a ruler', 'success');
  }

  function exportJobJson() {
    const payload = {
      app: 'CableMark Studio Pro',
      version: 1,
      exportedAt: new Date().toISOString(),
      selectedTemplateId: state.selectedTemplateId,
      customTemplates: state.customTemplates,
      templateMarginOverrides: state.templateMarginOverrides,
      rows: state.rows,
      style: state.style,
      print: state.print,
    };
    triggerDownload(JSON.stringify(payload, null, 2), 'cablemark-pro-job.json', 'application/json');
    showToast('Job saved as cablemark-pro-job.json', 'success');
  }

  function importJobJson(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (Array.isArray(data.customTemplates)) state.customTemplates = data.customTemplates;
        if (data.templateMarginOverrides && typeof data.templateMarginOverrides === 'object') {
          state.templateMarginOverrides = data.templateMarginOverrides;
        }
        if (data.selectedTemplateId) state.selectedTemplateId = data.selectedTemplateId;
        if (Array.isArray(data.rows)) state.rows = data.rows;
        if (data.style) {
          const savedBix = data.style.bix;
          Object.assign(state.style, data.style);
          state.style.bix = normalizeBixConfig(savedBix);
        }
        if (data.print) Object.assign(state.print, data.print);
        state.previewPage = 1;
        persistState();
        renderAll();
        showToast(`Loaded job (${state.rows.length} rows)`, 'success');
      } catch (err) {
        showToast('Could not parse JSON job file', 'error');
      }
    };
    reader.readAsText(file);
  }

  function fmtDim(mm, unit) {
    const val = Number(mm) || 0;
    if (unit === 'in') return Number((val / 25.4).toFixed(3));
    return Number(val.toFixed(2));
  }

  function parseDimToMm(val, unit) {
    const num = parseFloat(val);
    if (isNaN(num)) return 0;
    return unit === 'in' ? Math.round(num * 25.4 * 1000) / 1000 : num;
  }

  function exportCustomTemplatesJson() {
    if (state.customTemplates.length === 0) {
      showToast('No custom LabelFlex sheets saved yet', 'info');
      return;
    }
    triggerDownload(
      JSON.stringify({ app: 'CableMark Studio', type: 'templates', version: 1, templates: state.customTemplates }, null, 2),
      'cablemark-labelflex-sheets.json',
      'application/json'
    );
    showToast(`Exported ${state.customTemplates.length} custom sheet(s)`, 'success');
  }

  function importCustomTemplatesJson(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        const list = Array.isArray(data) ? data : (Array.isArray(data.templates) ? data.templates : (Array.isArray(data.customTemplates) ? data.customTemplates : []));
        if (list.length === 0) {
          showToast('No LabelFlex sheet definitions found in JSON', 'error');
          return;
        }
        let added = 0;
        for (const raw of list) {
          if (!raw || !raw.partNo || !raw.labelWidthMm || !raw.labelHeightMm) continue;
          const tpl = Object.assign({
            id: raw.id || ('custom_' + Date.now() + '_' + added),
            category: 'equipment',
            sheetSize: 'letter',
            cols: 1,
            rows: 1,
            printHeightMm: raw.labelHeightMm,
            marginLeftMm: 10,
            marginTopMm: 10,
            gapXMm: 0,
            gapYMm: 0,
            portsPerStrip: 1,
            stockColor: '#FFFFFF',
          }, raw, { isCustom: true });
          const idx = state.customTemplates.findIndex((x) => x.id === tpl.id);
          if (idx >= 0) state.customTemplates[idx] = tpl;
          else state.customTemplates.push(tpl);
          added++;
        }
        if (added === 0) {
          showToast('File did not contain valid sheet templates', 'error');
          return;
        }
        state.selectedTemplateId = state.customTemplates[state.customTemplates.length - 1].id;
        persistState();
        renderAll();
        showToast(`Imported ${added} LabelFlex sheet(s)`, 'success');
      } catch (_) {
        showToast('Could not parse sheet JSON file', 'error');
      }
    };
    reader.readAsText(file);
  }

  function getActiveBixPdfBgHex() {
    if (!state.style.printBixFill) return '#FFFFFF';
    const c = Engine.TIA_COLORS.find((x) => x.id === state.style.bixColorId);
    return c && c.id !== 'white' ? c.hex : '#FFFFFF';
  }

  function rasterizeLogoImgForPdf(img, bgHex, includePngDataUrl) {
    const maxDim = 420;
    const natW = img.naturalWidth || img.width || 300;
    const natH = img.naturalHeight || img.height || 300;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(16, Math.round(natW * scale));
    const h = Math.max(16, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    let pngDataUrl = null;
    if (includePngDataUrl) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      pngDataUrl = canvas.toDataURL('image/png');
    }

    ctx.fillStyle = bgHex || '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.94);
    const jpegBase64 = jpegUrl.replace(/^data:image\/jpeg;base64,/, '');
    return { w, h, pngDataUrl, jpegBase64 };
  }

  function refreshBixLogoJpegForBg() {
    const dataUrl = state.style.bix && state.style.bix.rightLogoDataUrl;
    if (!dataUrl || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      try {
        const res = rasterizeLogoImgForPdf(img, getActiveBixPdfBgHex(), false);
        state.style.bix.rightLogoJpegBase64 = res.jpegBase64;
        state.style.bix.rightLogoWidth = res.w;
        state.style.bix.rightLogoHeight = res.h;
        persistState();
      } catch (_) {
        // Ignore canvas errors in restricted environments
      }
    };
    img.src = dataUrl;
  }

  function handleBixLogoUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const srcUrl = String(e.target.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const res = rasterizeLogoImgForPdf(img, getActiveBixPdfBgHex(), true);
          state.style.bix.rightLogoMode = 'custom';
          state.style.bix.rightLogoDataUrl = res.pngDataUrl || srcUrl;
          state.style.bix.rightLogoJpegBase64 = res.jpegBase64;
          state.style.bix.rightLogoWidth = res.w;
          state.style.bix.rightLogoHeight = res.h;
          state.style.bix.rightLogoName = file.name || 'logo';
          let msg = `Loaded "${file.name}" into BIX right-side gap`;
          if ((Number(state.style.bix.insetRightMm) || 0) < 5) {
            state.style.bix.insetRightMm = 14;
            delete state.style.bix.insetMm;
            msg += ' (expanded Right Gap to 14 mm)';
          }
          persistState();
          renderAll();
          showToast(msg, 'success');
        } catch (_) {
          showToast('Could not process uploaded logo image', 'error');
        }
      };
      img.onerror = () => {
        showToast('Unsupported image file — please upload PNG, JPG, SVG, or WebP', 'error');
      };
      img.src = srcUrl;
    };
    reader.readAsDataURL(file);
  }

  function renderModalMiniSheetSvg(t) {
    const sheet = Engine.SHEET_SIZES[t.sheetSize] || Engine.SHEET_SIZES.letter;
    const v = Engine.validateTemplate(t);
    const cols = Math.max(1, Math.min(40, parseInt(t.cols, 10) || 1));
    const rows = Math.max(1, Math.min(80, parseInt(t.rows, 10) || 1));
    const w = Math.max(1, Number(t.labelWidthMm) || 10);
    const h = Math.max(1, Number(t.labelHeightMm) || 10);
    const ph = Math.max(1, Math.min(h, Number(t.printHeightMm) || h));
    const gx = Math.max(0, Number(t.gapXMm) || 0);
    const gy = Math.max(0, Number(t.gapYMm) || 0);
    const ml = Math.max(0, Number(t.marginLeftMm) || 0);
    const mt = Math.max(0, Number(t.marginTopMm) || 0);
    const ports = Math.max(1, parseInt(t.portsPerStrip, 10) || 1);

    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ml + c * (w + gx);
        const y = mt + r * (h + gy);
        const overflow = (x + w > sheet.widthMm + 0.5) || (y + h > sheet.heightMm + 0.5);
        const stroke = overflow ? '#EF4444' : '#475569';
        const fill = overflow ? '#FEE2E2' : (t.category === 'bix' ? '#DBEAFE' : '#FFFFFF');
        cells.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="0.6" />`);
        if (t.category === 'wrap' && ph < h && !overflow) {
          cells.push(`<rect x="${x.toFixed(2)}" y="${(y + ph).toFixed(2)}" width="${w.toFixed(2)}" height="${(h - ph).toFixed(2)}" fill="#BAE6FD" fill-opacity="0.55" />`);
        }
        if (ports > 1 && (t.category === 'patch' || t.category === 'bix') && rows * cols <= 120) {
          const cw = w / ports;
          for (let p = 1; p < ports; p++) {
            cells.push(`<line x1="${(x + p * cw).toFixed(2)}" y1="${y.toFixed(2)}" x2="${(x + p * cw).toFixed(2)}" y2="${(y + h).toFixed(2)}" stroke="#94A3B8" stroke-width="0.4" />`);
          }
        }
      }
    }
    return `<svg viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}" class="w-full max-w-[170px] mx-auto h-auto block rounded shadow border ${v.valid ? 'border-black/20' : 'border-red-500'}" style="background:#FFFFFF;" xmlns="http://www.w3.org/2000/svg">${cells.join('')}</svg>`;
  }

  // --- SVG Live Preview Rendering (uses the exact same geometry & fit math as the PDF engine) ---
  function renderSheetSvg(tpl, layout, pageIndex) {
    const sheet = Engine.SHEET_SIZES[tpl.sheetSize] || Engine.SHEET_SIZES.letter;
    const page = layout.pages[pageIndex] || layout.pages[0];
    const fontSpec = Engine.getFontSpec(state.style.fontFamily, state.style.bold);
    const fontKey = fontSpec.pdfFontKey;
    const cssFont = fontSpec.cssFamily;
    const capRatio = fontSpec.capRatio || 0.72;
    const fontWeight = state.style.bold ? '700' : '400';

    const textColorObj = Engine.TEXT_COLORS.find((c) => c.id === state.style.textColorId) || Engine.TEXT_COLORS[0];
    const bixColorObj = Engine.TIA_COLORS.find((c) => c.id === state.style.bixColorId) || Engine.TIA_COLORS[0];

    const ox = Number(state.print.offsetXMm || 0);
    const oy = Number(state.print.offsetYMm || 0);

    const parts = [];
    parts.push(`<svg id="sheet-svg" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}" class="w-full h-auto block select-none rounded-sm shadow-lg border border-black/15" style="background:#FFFFFF;" xmlns="http://www.w3.org/2000/svg">`);

    // Subtle hatch pattern for skipped slots & clear laminate tail
    parts.push(`
      <defs>
        <pattern id="skip-hatch" width="3" height="3" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="3" stroke="#94A3B8" stroke-width="0.6" stroke-opacity="0.45" />
        </pattern>
        <pattern id="laminate-tail" width="4" height="4" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="4" stroke="#38BDF8" stroke-width="0.45" stroke-opacity="0.28" />
        </pattern>
      </defs>
    `);

    // Sheet margin visual indicator (subtle)
    if (ox !== 0 || oy !== 0) {
      parts.push(`<rect x="${ox}" y="${oy}" width="${sheet.widthMm}" height="${sheet.heightMm}" fill="none" stroke="#F59E0B" stroke-width="0.35" stroke-dasharray="2 2" />`);
    }

    // Top-of-sheet CableMark Studio Pro vector brand header
    if (state.print.showSheetHeader !== false && Engine.buildSheetHeaderSvg) {
      parts.push(Engine.buildSheetHeaderSvg(tpl, sheet, page.pageNumber, layout.totalPages, {
        showSheetHeader: true,
        headerColorMode: state.print.headerColorMode || 'color',
        sheetTitle: state.print.sheetTitle || '',
        offsetXMm: ox,
        offsetYMm: oy,
      }));
    }

    for (const slot of page.slots) {
      const sx = slot.xMm + ox;
      const sy = slot.yMm + oy;
      const sw = slot.wMm;
      const sh = slot.hMm;
      const ph = slot.printHMm;
      const isInspected = page.pageNumber === state.previewPage && slot.slotNumber === state.inspectedSlotNumber;

      // Determine label fill color
      let fill = '#FFFFFF';
      if (slot.status === 'skipped') {
        fill = 'url(#skip-hatch)';
      } else if (tpl.category === 'bix') {
        fill = bixColorObj.hex;
      } else if (tpl.stockColor && tpl.stockColor !== '#FFFFFF') {
        fill = tpl.stockColor;
      } else if (slot.status === 'empty') {
        fill = '#F8FAFC';
      }

      const stroke = isInspected
        ? '#D97706'
        : slot.status === 'filled'
          ? (state.print.showPreviewGuides ? '#64748B' : '#CBD5E1')
          : '#CBD5E1';
      const strokeW = isInspected ? 0.85 : (slot.status === 'filled' ? 0.3 : 0.25);
      const dash = slot.status === 'empty' ? 'stroke-dasharray="1.2 1.2"' : '';

      parts.push(`<g data-slot="${slot.slotNumber}" class="cursor-pointer" style="cursor:pointer;">`);

      // Full label die-cut background
      parts.push(`<rect x="${sx.toFixed(2)}" y="${sy.toFixed(2)}" width="${sw.toFixed(2)}" height="${sh.toFixed(2)}" rx="0.4" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" ${dash} />`);

      // Self-laminating wrap clear tail visual
      if (tpl.category === 'wrap' && ph < sh && slot.status !== 'skipped') {
        const tailY = sy + ph;
        const tailH = sh - ph;
        parts.push(`<rect x="${sx.toFixed(2)}" y="${tailY.toFixed(2)}" width="${sw.toFixed(2)}" height="${tailH.toFixed(2)}" fill="#E0F2FE" fill-opacity="0.35" />`);
        parts.push(`<rect x="${sx.toFixed(2)}" y="${tailY.toFixed(2)}" width="${sw.toFixed(2)}" height="${tailH.toFixed(2)}" fill="url(#laminate-tail)" />`);
        parts.push(`<line x1="${sx.toFixed(2)}" y1="${tailY.toFixed(2)}" x2="${(sx + sw).toFixed(2)}" y2="${tailY.toFixed(2)}" stroke="#0284C7" stroke-width="0.25" stroke-dasharray="1 1" />`);
      }

      // Skipped slot badge
      if (slot.status === 'skipped' && sw >= 14 && sh >= 5) {
        const fs = Math.min(sh * 0.42, 3.0);
        parts.push(`<text x="${(sx + sw / 2).toFixed(2)}" y="${(sy + sh / 2 + fs * 0.35).toFixed(2)}" text-anchor="middle" font-family="${cssFont}" font-size="${fs.toFixed(2)}" fill="#64748B" font-weight="600">USED</text>`);
      }

      // Empty slot subtle index number (only when room permits)
      if (slot.status === 'empty' && state.print.showPreviewGuides && sw >= 14 && sh >= 6) {
        const fs = Math.min(sh * 0.38, 2.6);
        parts.push(`<text x="${(sx + sw / 2).toFixed(2)}" y="${(sy + sh / 2 + fs * 0.35).toFixed(2)}" text-anchor="middle" font-family="${cssFont}" font-size="${fs.toFixed(2)}" fill="#94A3B8">#${slot.slotNumber}</text>`);
      }

      // Filled slot text rendering
      if (slot.status === 'filled' && slot.content) {
        const innerX = sx;
        const innerW = Math.max(sw, 2);
        const isDarkBix = tpl.category === 'bix' && bixColorObj.id === 'brown';
        const textFill = isDarkBix ? '#FFFFFF' : textColorObj.hex;
        const bixGeo = tpl.category === 'bix' ? Engine.computeBixGeometry(tpl, state.style.bix) : null;

        if (bixGeo) {
          parts.push(renderBixTicksSvg(bixGeo, sx, sy, sw, ph, 1, isDarkBix, cssFont));

          for (let pIdx = 0; pIdx < slot.content.ports.length && pIdx < bixGeo.cells.length; pIdx++) {
            const item = slot.content.ports[pIdx];
            const lines = Engine.getLinesForItem(item, tpl, state.style);
            if (lines.length === 0) continue;

            const cell = bixGeo.cells[pIdx];
            const cx = sx + cell.xMm;
            const cw = cell.wMm;
            const textTopMm = sy + cell.yMm;
            const textHMm = cell.hMm;
            const fontSizePt = Engine.computeFitFontSizePt(lines, fontKey, cw * Engine.MM_TO_PT, textHMm * Engine.MM_TO_PT, state.style);
            const fontSizeMm = fontSizePt / Engine.MM_TO_PT;
            const lineStepMm = fontSizeMm * 1.18;
            const capHeightMm = fontSizeMm * capRatio;
            const totalTextHMm = (lines.length - 1) * lineStepMm + capHeightMm;
            const topY = textTopMm + (textHMm - totalTextHMm) / 2 + capHeightMm;

            const clipId = `c_${page.pageNumber}_${slot.slotNumber}_${pIdx}`;
            parts.push(`<clipPath id="${clipId}"><rect x="${cx.toFixed(2)}" y="${textTopMm.toFixed(2)}" width="${cw.toFixed(2)}" height="${textHMm.toFixed(2)}" /></clipPath>`);
            parts.push(`<g clip-path="url(#${clipId})">`);

            const padXMm = Math.min(cw * 0.08, 1.0);
            const anchor = state.style.align === 'left' ? 'start' : 'middle';
            const textX = state.style.align === 'left' ? cx + padXMm : cx + cw / 2;

            for (let lIdx = 0; lIdx < lines.length; lIdx++) {
              const ly = topY + lIdx * lineStepMm;
              parts.push(`<text x="${textX.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="${anchor}" font-family="${cssFont}" font-weight="${fontWeight}" font-size="${fontSizeMm.toFixed(2)}" fill="${textFill}">${escapeHtml(lines[lIdx])}</text>`);
            }
            parts.push('</g>');
          }
        } else {
          const ports = layout.portsPerStrip;
          const cellW = innerW / ports;

          // Vertical port dividers
          if (ports > 1 && state.style.showPortDividers) {
            for (let pIdx = 1; pIdx < ports; pIdx++) {
              const dx = innerX + pIdx * cellW;
              parts.push(`<line x1="${dx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${dx.toFixed(2)}" y2="${(sy + ph).toFixed(2)}" stroke="#94A3B8" stroke-width="0.22" />`);
            }
          }

          for (let pIdx = 0; pIdx < slot.content.ports.length; pIdx++) {
            const item = slot.content.ports[pIdx];
            const lines = Engine.getLinesForItem(item, tpl, state.style);
            if (lines.length === 0) continue;

            const cx = innerX + pIdx * cellW;
            const cellWPt = cellW * Engine.MM_TO_PT;
            const printHPt = ph * Engine.MM_TO_PT;
            const fontSizePt = Engine.computeFitFontSizePt(lines, fontKey, cellWPt, printHPt, state.style);
            const fontSizeMm = fontSizePt / Engine.MM_TO_PT;
            const lineStepMm = fontSizeMm * 1.18;
            const capHeightMm = fontSizeMm * capRatio;
            const totalTextHMm = (lines.length - 1) * lineStepMm + capHeightMm;
            const topY = sy + (ph - totalTextHMm) / 2 + capHeightMm;

            const clipId = `c_${page.pageNumber}_${slot.slotNumber}_${pIdx}`;
            parts.push(`<clipPath id="${clipId}"><rect x="${cx.toFixed(2)}" y="${sy.toFixed(2)}" width="${cellW.toFixed(2)}" height="${ph.toFixed(2)}" /></clipPath>`);
            parts.push(`<g clip-path="url(#${clipId})">`);

            const padXMm = Math.min(cellW * 0.08, 1.0);
            const anchor = state.style.align === 'left' ? 'start' : 'middle';
            const textX = state.style.align === 'left' ? cx + padXMm : cx + cellW / 2;

            for (let lIdx = 0; lIdx < lines.length; lIdx++) {
              const ly = topY + lIdx * lineStepMm;
              parts.push(`<text x="${textX.toFixed(2)}" y="${ly.toFixed(2)}" text-anchor="${anchor}" font-family="${cssFont}" font-weight="${fontWeight}" font-size="${fontSizeMm.toFixed(2)}" fill="${textFill}">${escapeHtml(lines[lIdx])}</text>`);
            }
            parts.push('</g>');
          }
        }
      }

      parts.push('</g>');
    }

    parts.push('</svg>');
    return parts.join('');
  }

  function renderBixTicksSvg(bixGeo, x0, y0, w, h, scale, isDarkBg, cssFont) {
    if (!bixGeo) return '';
    const out = [];
    const majorStroke = isDarkBg ? '#F8FAFC' : '#1E293B';
    const minorStroke = isDarkBg ? '#CBD5E1' : '#475569';
    const divStroke = isDarkBg ? '#CBD5E1' : '#94A3B8';
    const majorW = Math.max(0.24, 0.28 * scale);
    const minorW = Math.max(0.16, 0.20 * scale);
    const divW = Math.max(0.16, 0.16 * scale);

    // Dual-row horizontal center divider + independent left/right vertical framing lines at first & last pair
    const hasLeftInset = bixGeo.insetLeftMm >= 0.3;
    const hasRightInset = bixGeo.insetRightMm >= 0.3;
    if (bixGeo.rowsPerStrip === 2) {
      const leftX = hasLeftInset ? x0 + bixGeo.insetLeftMm * scale : x0;
      const rightX = hasRightInset ? x0 + (bixGeo.insetLeftMm + bixGeo.pairSpanMm) * scale : x0 + w;
      const midY = y0 + h / 2;
      const centerW = Math.max(0.20, 0.22 * scale);
      out.push(`<line x1="${leftX.toFixed(2)}" y1="${midY.toFixed(2)}" x2="${rightX.toFixed(2)}" y2="${midY.toFixed(2)}" stroke="${majorStroke}" stroke-width="${centerW.toFixed(2)}" />`);
      if (hasLeftInset) {
        out.push(`<line x1="${leftX.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${leftX.toFixed(2)}" y2="${(y0 + h).toFixed(2)}" stroke="${majorStroke}" stroke-width="${centerW.toFixed(2)}" />`);
      }
      if (hasRightInset) {
        out.push(`<line x1="${rightX.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${rightX.toFixed(2)}" y2="${(y0 + h).toFixed(2)}" stroke="${majorStroke}" stroke-width="${centerW.toFixed(2)}" />`);
      }
    }

    if (bixGeo.showGroupDividers && bixGeo.colsPerRow > 1) {
      for (let i = 1; i < bixGeo.colsPerRow; i++) {
        const dx = x0 + bixGeo.cells[i].xMm * scale;
        out.push(`<line x1="${dx.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${dx.toFixed(2)}" y2="${(y0 + h).toFixed(2)}" stroke="${divStroke}" stroke-width="${divW.toFixed(2)}" />`);
      }
      if (bixGeo.sparePairs > 0) {
        const lastCol = bixGeo.cells[bixGeo.colsPerRow - 1];
        const dx = x0 + (lastCol.xMm + lastCol.wMm) * scale;
        out.push(`<line x1="${dx.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${dx.toFixed(2)}" y2="${(y0 + h).toFixed(2)}" stroke="${divStroke}" stroke-width="${divW.toFixed(2)}" />`);
      }
    }

    if (bixGeo.tickPosition !== 'off') {
      const minorLen = bixGeo.minorTickMm * scale;
      const majorLen = bixGeo.majorTickMm * scale;
      const drawTop = bixGeo.tickPosition === 'top' || bixGeo.tickPosition === 'both' || bixGeo.tickPosition === 'full';
      const drawBot = bixGeo.tickPosition === 'bottom' || bixGeo.tickPosition === 'both' || bixGeo.tickPosition === 'full';

      for (const tk of bixGeo.ticks) {
        if (tk.boundary === 0 && (!hasLeftInset || bixGeo.rowsPerStrip === 2)) continue;
        if (tk.boundary === bixGeo.totalPairs && (!hasRightInset || bixGeo.rowsPerStrip === 2)) continue;
        if (!tk.isMajor && !bixGeo.showPairTicks) continue;
        const tx = x0 + tk.xMm * scale;
        if (bixGeo.tickPosition === 'full' && tk.isMajor) {
          out.push(`<line x1="${tx.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${(y0 + h).toFixed(2)}" stroke="${majorStroke}" stroke-width="${majorW.toFixed(2)}" />`);
        } else {
          const len = tk.isMajor ? majorLen : minorLen;
          const sw = tk.isMajor ? majorW : minorW;
          const col = tk.isMajor ? majorStroke : minorStroke;
          if (drawTop) out.push(`<line x1="${tx.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${(y0 + len).toFixed(2)}" stroke="${col}" stroke-width="${sw.toFixed(2)}" />`);
          if (drawBot) out.push(`<line x1="${tx.toFixed(2)}" y1="${(y0 + h).toFixed(2)}" x2="${tx.toFixed(2)}" y2="${(y0 + h - len).toFixed(2)}" stroke="${col}" stroke-width="${sw.toFixed(2)}" />`);
        }
      }

      if (bixGeo.showPairNumbers) {
        const numPt = bixGeo.rowsPerStrip === 2
          ? Math.min(3.5, Math.max(2.7, bixGeo.pairPitchMm * 0.5))
          : Math.min(4.6, Math.max(3.1, bixGeo.pairPitchMm * 0.6));
        const numSize = (numPt / Engine.MM_TO_PT) * scale;
        const topBaseY = y0 + (bixGeo.minorTickMm + (bixGeo.rowsPerStrip === 2 ? 1.15 : 1.55)) * scale;
        const botBaseY = y0 + h - (bixGeo.minorTickMm + (bixGeo.rowsPerStrip === 2 ? 0.35 : 0.45)) * scale;
        for (const pc of bixGeo.pairCenters) {
          const nx = x0 + pc.xMm * scale;
          if (drawTop) out.push(`<text x="${nx.toFixed(2)}" y="${topBaseY.toFixed(2)}" text-anchor="middle" font-family="${cssFont}" font-size="${numSize.toFixed(2)}" fill="${majorStroke}">${pc.pairNumber}</text>`);
          if (drawBot) out.push(`<text x="${nx.toFixed(2)}" y="${botBaseY.toFixed(2)}" text-anchor="middle" font-family="${cssFont}" font-size="${numSize.toFixed(2)}" fill="${majorStroke}">${pc.pairNumber}</text>`);
        }
      }
    }

    if (bixGeo.rightLogoMode !== 'off' && bixGeo.rightGapBox && Engine.buildBixRightLogoSvg) {
      out.push(Engine.buildBixRightLogoSvg(bixGeo, x0, y0, scale, state.print.headerColorMode || 'color'));
    }

    return out.join('');
  }

  // --- Magnified Single-Label Inspector SVG ---
  function renderInspectorHtml(tpl, layout) {
    const page = layout.pages[state.previewPage - 1] || layout.pages[0];
    const slot = page.slots.find((s) => s.slotNumber === state.inspectedSlotNumber) || page.slots[0];
    if (!slot) return '';

    const aspect = slot.wMm / slot.hMm;
    const isBix = tpl.category === 'bix';
    const vw = isBix ? 420 : 260;
    const vh = isBix ? Math.max(66, Math.round(vw / Math.max(aspect, 1.5)) + 18) : Math.max(46, Math.min(130, Math.round(vw / Math.max(aspect, 0.7))));
    const scale = Math.min((vw - 20) / slot.wMm, (vh - 14) / slot.hMm);
    const drawW = slot.wMm * scale;
    const drawH = slot.hMm * scale;
    const drawPrintH = slot.printHMm * scale;
    const ox = (vw - drawW) / 2;
    const oy = (vh - drawH) / 2;

    const bixColorObj = Engine.TIA_COLORS.find((c) => c.id === state.style.bixColorId) || Engine.TIA_COLORS[0];
    const textColorObj = Engine.TEXT_COLORS.find((c) => c.id === state.style.textColorId) || Engine.TEXT_COLORS[0];
    const fontSpec = Engine.getFontSpec(state.style.fontFamily, state.style.bold);
    const fontKey = fontSpec.pdfFontKey;
    const cssFont = fontSpec.cssFamily;
    const capRatio = fontSpec.capRatio || 0.72;

    const fill = isBix
      ? bixColorObj.hex
      : (tpl.stockColor || '#FFFFFF');

    let svg = `<svg viewBox="0 0 ${vw} ${vh}" class="w-full ${isBix ? 'max-w-[440px]' : 'max-w-[300px]'} h-auto block rounded border border-[var(--border)]" style="background:#F1F5F9;">`;
    svg += `<rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" rx="2" fill="${fill}" stroke="#475569" stroke-width="1" />`;

    if (tpl.category === 'wrap' && slot.printHMm < slot.hMm) {
      const ty = oy + drawPrintH;
      const th = drawH - drawPrintH;
      svg += `<rect x="${ox.toFixed(1)}" y="${ty.toFixed(1)}" width="${drawW.toFixed(1)}" height="${th.toFixed(1)}" fill="#BAE6FD" fill-opacity="0.45" />`;
      svg += `<line x1="${ox.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(ox + drawW).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#0284C7" stroke-width="1" stroke-dasharray="3 2" />`;
      if (th >= 14) {
        svg += `<text x="${(ox + drawW / 2).toFixed(1)}" y="${(ty + th / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-size="9" font-family="${cssFont}" fill="#0369A1" font-weight="600">CLEAR SELF-LAMINATING TAIL</text>`;
      }
    }

    let computedPtLabel = '—';
    const bixGeo = isBix ? Engine.computeBixGeometry(tpl, state.style.bix) : null;
    if (slot.status === 'filled' && slot.content) {
      const isDarkBix = isBix && bixColorObj.id === 'brown';
      const tFill = isDarkBix ? '#FFFFFF' : textColorObj.hex;

      if (bixGeo) {
        svg += renderBixTicksSvg(bixGeo, ox, oy, drawW, drawPrintH, scale, isDarkBix, cssFont);

        for (let p = 0; p < slot.content.ports.length && p < bixGeo.cells.length; p++) {
          const item = slot.content.ports[p];
          const lines = Engine.getLinesForItem(item, tpl, state.style);
          if (lines.length === 0) continue;
          const cell = bixGeo.cells[p];
          const pt = Engine.computeFitFontSizePt(lines, fontKey, cell.wMm * Engine.MM_TO_PT, cell.hMm * Engine.MM_TO_PT, state.style);
          if (computedPtLabel === '—') computedPtLabel = `${pt.toFixed(1)} pt`;
          const pxSize = (pt / Engine.MM_TO_PT) * scale;
          const step = pxSize * 1.18;
          const cap = pxSize * capRatio;
          const totalH = (lines.length - 1) * step + cap;
          const textTopPx = oy + cell.yMm * scale;
          const textHPx = cell.hMm * scale;
          const startY = textTopPx + (textHPx - totalH) / 2 + cap;
          const cx = ox + cell.xMm * scale;
          const cw = cell.wMm * scale;
          const tx = state.style.align === 'left' ? cx + 3 : cx + cw / 2;
          const anc = state.style.align === 'left' ? 'start' : 'middle';
          for (let l = 0; l < lines.length; l++) {
            svg += `<text x="${tx.toFixed(1)}" y="${(startY + l * step).toFixed(1)}" text-anchor="${anc}" font-family="${cssFont}" font-weight="${state.style.bold ? '700' : '400'}" font-size="${pxSize.toFixed(1)}" fill="${tFill}">${escapeHtml(lines[l])}</text>`;
          }
        }
      } else {
        const innerX = ox;
        const innerW = Math.max(drawW, 10);
        const ports = layout.portsPerStrip;
        const cellW = innerW / ports;
        const cellWMm = slot.wMm / ports;

        if (ports > 1 && state.style.showPortDividers) {
          for (let p = 1; p < ports; p++) {
            const dx = innerX + p * cellW;
            svg += `<line x1="${dx.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${dx.toFixed(1)}" y2="${(oy + drawPrintH).toFixed(1)}" stroke="#94A3B8" stroke-width="0.8" />`;
          }
        }

        for (let p = 0; p < slot.content.ports.length; p++) {
          const item = slot.content.ports[p];
          const lines = Engine.getLinesForItem(item, tpl, state.style);
          if (lines.length === 0) continue;
          const pt = Engine.computeFitFontSizePt(lines, fontKey, cellWMm * Engine.MM_TO_PT, slot.printHMm * Engine.MM_TO_PT, state.style);
          if (computedPtLabel === '—') computedPtLabel = `${pt.toFixed(1)} pt`;
          const pxSize = (pt / Engine.MM_TO_PT) * scale;
          const step = pxSize * 1.18;
          const cap = pxSize * capRatio;
          const totalH = (lines.length - 1) * step + cap;
          const startY = oy + (drawPrintH - totalH) / 2 + cap;
          const cx = innerX + p * cellW;
          const tx = state.style.align === 'left' ? cx + 3 : cx + cellW / 2;
          const anc = state.style.align === 'left' ? 'start' : 'middle';
          for (let l = 0; l < lines.length; l++) {
            svg += `<text x="${tx.toFixed(1)}" y="${(startY + l * step).toFixed(1)}" text-anchor="${anc}" font-family="${cssFont}" font-weight="${state.style.bold ? '700' : '400'}" font-size="${pxSize.toFixed(1)}" fill="${tFill}">${escapeHtml(lines[l])}</text>`;
          }
        }
      }
    } else if (slot.status === 'skipped') {
      svg += `<text x="${(ox + drawW / 2).toFixed(1)}" y="${(oy + drawH / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-family="${cssFont}" fill="#64748B" font-weight="600">SKIPPED (USED SLOT)</text>`;
    } else {
      if (bixGeo) {
        svg += `<g opacity="0.32">${renderBixTicksSvg(bixGeo, ox, oy, drawW, drawPrintH, scale, isBix && bixColorObj.id === 'brown', cssFont)}</g>`;
      }
      svg += `<text x="${(ox + drawW / 2).toFixed(1)}" y="${(oy + drawH / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-family="${cssFont}" fill="#94A3B8">EMPTY SLOT #${slot.slotNumber}</text>`;
    }

    svg += '</svg>';

    const canSetStart = state.previewPage === 1 && state.print.startSlot !== slot.slotNumber;
    const idsText = slot.status === 'filled' && slot.content
      ? slot.content.ports.map((p) => (p.line1 && p.line1.trim() ? p.line1 : (p.line2 && p.line2.trim() ? p.line2 : '(blank)'))).join(', ')
      : slot.status === 'skipped' ? 'Skipped on Sheet 1' : 'Empty';

    return `
      <div class="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-lg bg-[var(--card)] border border-[var(--border)]">
        <div class="shrink-0">${svg}</div>
        <div class="flex-1 min-w-0 space-y-1 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-[var(--foreground)]">Slot #${slot.slotNumber} <span class="text-[var(--muted-foreground)] font-normal">(Row ${slot.row + 1}, Col ${slot.col + 1})</span></span>
            ${canSetStart ? `<button data-action="set-start-slot" data-slot="${slot.slotNumber}" class="px-2 py-1 rounded text-xs font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">Start Sheet 1 Here</button>` : ''}
            ${state.previewPage === 1 && state.print.startSlot === slot.slotNumber && slot.slotNumber > 1 ? `<button data-action="set-start-slot" data-slot="1" class="px-2 py-1 rounded text-xs font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">Reset Start to #1</button>` : ''}
          </div>
          <div class="text-[var(--muted-foreground)] font-mono tabular-nums">
            Size: ${slot.wMm} × ${slot.hMm} mm (${mmToIn(slot.wMm)}" × ${mmToIn(slot.hMm)}")
            ${slot.printHMm < slot.hMm ? ` · Print zone: ${slot.wMm} × ${slot.printHMm} mm` : ''}
            · Font: ${computedPtLabel}
          </div>
          <div class="text-[var(--muted-foreground)] truncate" title="${escapeHtml(idsText)}">
            Content: <span class="text-[var(--foreground)] font-mono">${escapeHtml(idsText)}</span>
          </div>
        </div>
      </div>
    `;
  }

  // --- Mini Category Graphic for Template Cards ---
  function templateThumbSvg(tpl) {
    if (tpl.category === 'patch') {
      const p = Math.min(tpl.portsPerStrip || 6, 8);
      let dividers = '';
      for (let i = 1; i < p; i++) {
        const x = 4 + (32 / p) * i;
        dividers += `<line x1="${x.toFixed(1)}" y1="11" x2="${x.toFixed(1)}" y2="21" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.5"/>`;
      }
      return `<svg viewBox="0 0 40 32" class="w-9 h-7 shrink-0 text-[var(--muted-foreground)]"><rect x="4" y="11" width="32" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/>${dividers}</svg>`;
    }
    if (tpl.category === 'wrap') {
      return `<svg viewBox="0 0 40 32" class="w-9 h-7 shrink-0 text-[var(--muted-foreground)]"><rect x="11" y="3" width="18" height="26" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="11" y="3" width="18" height="10" rx="1" fill="currentColor" fill-opacity="0.16"/><line x1="11" y1="13" x2="29" y2="13" stroke="currentColor" stroke-width="1" stroke-dasharray="2 1.5"/></svg>`;
    }
    if (tpl.category === 'bix') {
      return `<svg viewBox="0 0 40 32" class="w-9 h-7 shrink-0 text-[var(--muted-foreground)]"><rect x="3" y="8" width="34" height="16" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="3" y="8" width="34" height="4.5" fill="#3B82F6" fill-opacity="0.55"/><line x1="14" y1="12.5" x2="14" y2="24" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.45"/><line x1="26" y1="12.5" x2="26" y2="24" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.45"/></svg>`;
    }
    return `<svg viewBox="0 0 40 32" class="w-9 h-7 shrink-0 text-[var(--muted-foreground)]"><rect x="6" y="6" width="12" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="22" y="6" width="12" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="6" y="18" width="12" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="22" y="18" width="12" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`;
  }

  // --- Left Pane Renderers ---
  function renderTemplatesTab() {
    const activeTpl = getActiveTemplate();
    const q = state.templateSearch.trim().toLowerCase();
    const all = getAllTemplates();
    const filtered = all.filter((t) => {
      const catOk = state.categoryFilter === 'all'
        || (state.categoryFilter === 'custom' ? !!t.isCustom : t.category === state.categoryFilter);
      if (!catOk) return false;
      if (!q) return true;
      return (t.partNo || '').toLowerCase().includes(q)
        || (t.name || '').toLowerCase().includes(q)
        || (t.description || '').toLowerCase().includes(q);
    });

    const catPills = Engine.CATEGORIES.map((c) => {
      const active = state.categoryFilter === c.id;
      return `<button data-action="filter-cat" data-cat="${c.id}" class="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${active ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--accent)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}">${c.label}</button>`;
    }).join('');

    const cards = filtered.map((t) => {
      const isSelected = t.id === activeTpl.id;
      const perSheet = t.cols * t.rows;
      const hasMarginOverride = Boolean(state.templateMarginOverrides && state.templateMarginOverrides[t.id]);
      return `
        <div data-action="select-template" data-id="${t.id}" class="p-2.5 rounded-lg border cursor-pointer transition-colors flex items-start gap-2.5 ${isSelected ? 'border-[var(--primary)] bg-[var(--accent)]' : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--accent)]'}">
          ${templateThumbSvg(t)}
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="font-mono text-xs font-semibold text-[var(--foreground)]">${escapeHtml(t.partNo)}</span>
                ${hasMarginOverride ? '<span class="px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--primary)] text-xs font-medium text-[var(--foreground)]">Tuned</span>' : ''}
              </div>
              <span class="text-xs font-mono tabular-nums text-[var(--muted-foreground)] shrink-0">${perSheet}/sheet</span>
            </div>
            <div class="text-xs font-medium text-[var(--foreground)] truncate">${escapeHtml(t.name)}</div>
            <div class="text-xs text-[var(--muted-foreground)] font-mono tabular-nums mt-0.5">
              ${t.labelWidthMm} × ${t.labelHeightMm} mm (${mmToIn(t.labelWidthMm)}" × ${mmToIn(t.labelHeightMm)}")${t.category === 'wrap' ? ` · Print ${t.printHeightMm} mm` : ''}
            </div>
            ${t.marginNote ? `<div class="text-xs text-[var(--muted-foreground)] truncate mt-0.5">${escapeHtml(t.marginNote)}</div>` : ''}
          </div>
          ${t.isCustom ? `
            <div class="flex items-center gap-0.5 shrink-0">
              <button data-action="edit-custom-tpl" data-id="${t.id}" title="Edit sheet dimensions" class="p-1 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer">✎</button>
              <button data-action="delete-custom-tpl" data-id="${t.id}" title="Delete custom sheet" class="p-1 text-xs text-[var(--muted-foreground)] hover:text-[var(--error)] cursor-pointer">✕</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="space-y-3">
        <div class="flex items-center gap-2">
          <input id="tpl-search-input" type="text" value="${escapeHtml(state.templateSearch)}" placeholder="Search part # (e.g. AX107527, wrap, BIX)..." class="flex-1 min-w-0 px-2.5 py-1.5 rounded-md text-xs bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]" />
          <button data-action="open-new-template" class="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 whitespace-nowrap cursor-pointer">+ Add Sheet</button>
        </div>
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">${catPills}</div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
          <button data-action="clone-active-template" class="text-[var(--link)] hover:underline cursor-pointer">Tune Active Sheet</button>
          <div class="flex items-center gap-2">
            <label class="text-[var(--link)] hover:underline cursor-pointer">
              Import Sheets
              <input id="inp-import-tpls" type="file" accept=".json,application/json" class="hidden" />
            </label>
            ${state.customTemplates.length > 0 ? `<button data-action="export-custom-tpls" class="text-[var(--link)] hover:underline cursor-pointer">Export (${state.customTemplates.length})</button>` : ''}
          </div>
        </div>
        <div class="space-y-2 max-h-[540px] overflow-y-auto pr-1">
          ${cards || '<div class="p-6 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-lg">No matching sheets. Click <strong>+ Add Sheet</strong> to add a specific LabelFlex part number.</div>'}
        </div>
      </div>
    `;
  }

  function formatRowPlacement(entries, layout) {
    if (!entries || entries.length === 0) {
      return { text: '—', title: 'Empty row (not printed)', page: null, slot: null };
    }
    const first = entries[0];
    const last = entries[entries.length - 1];
    const sameSlot = first.page === last.page && first.slot === last.slot;
    const pfx = layout.totalPages > 1 ? `${first.page}:` : '';
    if (sameSlot) {
      if (layout.portsPerStrip > 1) {
        const portPart = first.port === last.port ? `P${first.port}` : `P${first.port}-${last.port}`;
        return {
          text: `${pfx}S${first.slot}·${portPart}`,
          title: `Sheet ${first.page}, Strip #${first.slot} (Row ${first.row}, Col ${first.col}), ${first.port === last.port ? 'Port ' + first.port : 'Ports ' + first.port + '–' + last.port} — Click to inspect`,
          page: first.page,
          slot: first.slot,
        };
      }
      return {
        text: `${pfx}#${first.slot}`,
        title: `Sheet ${first.page}, Slot #${first.slot} (Row ${first.row}, Col ${first.col}) — Click to inspect`,
        page: first.page,
        slot: first.slot,
      };
    }
    const endPfx = layout.totalPages > 1 && last.page !== first.page ? `${last.page}:` : '';
    const sym = layout.portsPerStrip > 1 ? 'S' : '#';
    return {
      text: `${pfx}${sym}${first.slot}–${endPfx}${sym}${last.slot}`,
      title: `Sheet ${first.page} ${layout.portsPerStrip > 1 ? 'Strip' : 'Slot'} #${first.slot} to Sheet ${last.page} #${last.slot} — Click to inspect`,
      page: first.page,
      slot: first.slot,
    };
  }

  function renderDataTab(tpl, layout) {
    const previewSeq = Engine.generateSequence(state.seq);
    const seqSample = previewSeq.length > 0
      ? `${previewSeq[0].line1} … ${previewSeq[previewSeq.length - 1].line1} (${previewSeq.length} rows × ${state.seq.qty} = ${previewSeq.length * state.seq.qty} IDs)`
      : '—';

    const seqPanel = state.seqOpen ? `
      <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2.5 text-xs">
        <div class="flex items-center justify-between">
          <span class="font-semibold text-[var(--foreground)]">Sequential Cable ID Generator</span>
          <button data-action="toggle-seq" class="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer">Close ✕</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Prefix</span>
            <input data-seq="prefix" type="text" value="${escapeHtml(state.seq.prefix)}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
          </label>
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Suffix</span>
            <input data-seq="suffix" type="text" value="${escapeHtml(state.seq.suffix)}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
          </label>
        </div>
        <div class="grid grid-cols-4 gap-2">
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Mode</span>
            <select data-seq="mode" class="w-full px-1.5 py-1 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)]">
              <option value="numeric" ${state.seq.mode === 'numeric' ? 'selected' : ''}>001 Num</option>
              <option value="alpha" ${state.seq.mode === 'alpha' ? 'selected' : ''}>A–Z Alpha</option>
            </select>
          </label>
          ${state.seq.mode === 'numeric' ? `
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Start</span>
              <input data-seq="start" type="number" value="${state.seq.start}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
            </label>
          ` : `
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Start</span>
              <input data-seq="alphaStart" type="text" value="${escapeHtml(state.seq.alphaStart)}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
            </label>
          `}
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Count</span>
            <input data-seq="count" type="number" min="1" max="2000" value="${state.seq.count}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
          </label>
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Step</span>
            <input data-seq="step" type="number" min="1" max="100" value="${state.seq.step}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
          </label>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Zero-Pad</span>
            <input data-seq="pad" type="number" min="0" max="6" value="${state.seq.pad}" ${state.seq.mode === 'alpha' ? 'disabled' : ''} class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)] disabled:opacity-40" />
          </label>
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Qty / ID</span>
            <input data-seq="qty" type="number" min="1" max="99" value="${state.seq.qty}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
          </label>
          <label class="space-y-1">
            <span class="text-[var(--muted-foreground)]">Line 2 (opt)</span>
            <input data-seq="line2" type="text" placeholder="e.g. RM-{n}" value="${escapeHtml(state.seq.line2)}" class="w-full px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
          </label>
        </div>
        <div class="p-2 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--muted-foreground)] truncate" id="seq-live-preview">
          ${escapeHtml(seqSample)}
        </div>
        <label class="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
          <input id="chk-seq-new-strip" type="checkbox" ${state.seq.startNewStrip ? 'checked' : ''} class="accent-[var(--primary)]" />
          Start appended sequence on a new strip / row
        </label>
        <div class="flex items-center gap-2">
          <button data-action="apply-seq-replace" class="flex-1 px-2.5 py-1.5 rounded font-medium bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 cursor-pointer">Replace List</button>
          <button data-action="apply-seq-append" class="flex-1 px-2.5 py-1.5 rounded font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">Append to List</button>
        </div>
      </div>
    ` : '';

    let itemNum = 0;
    const tableRows = state.rows.map((r, idx) => {
      if (r && r.isBreak) {
        return `
          <tr class="border-b border-[var(--border)] last:border-b-0 bg-[var(--accent)]">
            <td colspan="5" class="px-2.5 py-1 text-center text-xs font-medium text-[var(--muted-foreground)] tracking-wide">
              ✂ Start New ${layout.portsPerStrip > 1 ? 'Strip' : 'Sheet Row'}
            </td>
            <td class="px-1 py-1 text-center w-6">
              <button data-action="delete-row" data-idx="${idx}" title="Remove strip break" class="text-xs text-[var(--muted-foreground)] hover:text-[var(--error)] cursor-pointer">✕</button>
            </td>
          </tr>
        `;
      }
      itemNum++;
      const place = formatRowPlacement(layout.rowPlacements && layout.rowPlacements[idx], layout);
      const isInspectedRow = place.slot != null && place.page === state.previewPage && place.slot === state.inspectedSlotNumber;
      const isBlankRow = Boolean(r.isBlank && !r.line1 && !r.line2);
      const blankLabel = layout.portsPerStrip > 1 ? '(blank port)' : '(blank slot)';
      return `
        <tr class="border-b border-[var(--border)] last:border-b-0 ${isBlankRow ? 'bg-[var(--background)]/60' : ''}">
          <td class="px-1 py-1 text-center font-mono text-xs text-[var(--muted-foreground)] tabular-nums w-7">${itemNum}</td>
          <td class="p-0.5">
            <input data-row-idx="${idx}" data-field="line1" type="text" value="${escapeHtml(r.line1)}" placeholder="${isBlankRow ? blankLabel : 'Cable / Port ID'}" class="w-full px-1.5 py-1 rounded text-xs font-mono bg-transparent text-[var(--foreground)] ${isBlankRow ? 'placeholder:italic placeholder:text-[var(--muted-foreground)]' : ''} focus:bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]" />
          </td>
          <td class="p-0.5 w-24">
            <input data-row-idx="${idx}" data-field="line2" type="text" value="${escapeHtml(r.line2)}" placeholder="${isBlankRow ? '' : 'Line 2'}" class="w-full px-1.5 py-1 rounded text-xs font-mono bg-transparent text-[var(--foreground)] focus:bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]" />
          </td>
          <td class="p-0.5 w-12">
            <input data-row-idx="${idx}" data-field="qty" type="number" min="1" max="999" value="${r.qty || 1}" class="w-full px-1 py-1 rounded text-xs font-mono tabular-nums text-center bg-transparent text-[var(--foreground)] focus:bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]" />
          </td>
          <td class="px-1 py-1 text-center w-[68px] whitespace-nowrap">
            <button data-action="inspect-row-slot" data-placement-idx="${idx}" data-page="${place.page || ''}" data-slot="${place.slot || ''}" title="${escapeHtml(place.title)}" ${place.slot == null ? 'disabled' : ''} class="px-1.5 py-0.5 rounded font-mono text-xs tabular-nums transition-colors ${place.slot == null ? 'text-[var(--muted-foreground)] cursor-default' : isInspectedRow ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold cursor-pointer' : 'bg-[var(--accent)] text-[var(--foreground)] hover:opacity-85 cursor-pointer'}">${escapeHtml(place.text)}</button>
          </td>
          <td class="px-1 py-1 text-center w-6">
            <button data-action="delete-row" data-idx="${idx}" title="Remove row" class="text-xs text-[var(--muted-foreground)] hover:text-[var(--error)] cursor-pointer">✕</button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center gap-1.5">
          <button data-action="toggle-seq" class="px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer border ${state.seqOpen ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90'}">1-2-3 Sequence</button>
          <button data-action="open-paste" class="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">Paste Excel / CSV</button>
          <button data-action="set-all-qty" data-qty="2" title="Set every row Qty to 2 (both ends of cable)" class="px-2 py-1.5 rounded-md text-xs font-mono bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--accent)] cursor-pointer">×2 Ends</button>
          <button data-action="set-all-qty" data-qty="1" title="Set every row Qty to 1" class="px-2 py-1.5 rounded-md text-xs font-mono bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--accent)] cursor-pointer">×1</button>
          <button data-action="clear-rows" class="ml-auto px-2 py-1.5 rounded-md text-xs text-[var(--muted-foreground)] hover:text-[var(--error)] cursor-pointer">Clear</button>
        </div>

        ${seqPanel}

        <div class="rounded-lg border border-[var(--border)] bg-[var(--card)] overflow-hidden">
          <div class="max-h-[420px] overflow-y-auto">
            <table class="w-full border-collapse text-left">
              <thead class="sticky top-0 bg-[var(--accent)] border-b border-[var(--border)] text-xs text-[var(--muted-foreground)]">
                <tr>
                  <th class="px-1 py-1.5 text-center font-medium w-7">#</th>
                  <th class="px-2 py-1.5 font-medium">Primary ID</th>
                  <th class="px-2 py-1.5 font-medium w-24">Line 2</th>
                  <th class="px-1 py-1.5 text-center font-medium w-12">Qty</th>
                  <th class="px-1 py-1.5 text-center font-medium w-[68px]">${layout.portsPerStrip > 1 ? 'Strip' : 'Slot'}</th>
                  <th class="w-6"></th>
                </tr>
              </thead>
              <tbody id="data-table-body">
                ${tableRows}
              </tbody>
            </table>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 border-t border-[var(--border)] bg-[var(--background)] text-xs">
            <div class="flex items-center gap-3">
              <button data-action="add-row" class="font-medium text-[var(--link)] hover:underline cursor-pointer">+ Add Row</button>
              <button data-action="add-blank-port" class="font-medium text-[var(--link)] hover:underline cursor-pointer" title="Insert an empty port/slot placeholder that prints blank">+ Blank ${layout.portsPerStrip > 1 ? 'Port' : 'Slot'}</button>
              <button data-action="add-strip-break" class="font-medium text-[var(--link)] hover:underline cursor-pointer" title="Finish current strip/row and start next IDs on a new strip">+ New Strip</button>
            </div>
            <span id="data-summary-text" class="font-mono tabular-nums text-[var(--muted-foreground)]">
              ${layout.totalItems} IDs → ${layout.totalPhysicalLabels} ${layout.portsPerStrip > 1 ? 'strips' : 'labels'} (${layout.totalPages} ${layout.totalPages === 1 ? 'sheet' : 'sheets'})
            </span>
          </div>
        </div>
        <div class="text-xs text-[var(--muted-foreground)]">
          Tip: Click <strong>+ New Strip</strong> (or use <strong>Append to List</strong> in Sequence) to start a new sequence on a fresh strip/row.
        </div>
      </div>
    `;
  }

  function renderFormatTab(tpl, layout) {
    const textSwatches = Engine.TEXT_COLORS.map((c) => {
      const sel = state.style.textColorId === c.id;
      return `<button data-action="set-text-color" data-color="${c.id}" title="${c.name}" class="w-6 h-6 rounded-full cursor-pointer border-2 ${sel ? 'border-[var(--primary)] scale-110' : 'border-[var(--border)]'}" style="background:${c.hex};"></button>`;
    }).join('');

    const bixGeo = tpl.category === 'bix' ? Engine.computeBixGeometry(tpl, state.style.bix) : null;
    const bixSection = tpl.category === 'bix' && bixGeo ? `
      <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-[var(--foreground)]">BIX Pair Tick Lines &amp; Cable Layout</span>
          <span class="font-mono text-[var(--muted-foreground)] tabular-nums">${bixGeo.cellCount} ${bixGeo.cellCount === 1 ? 'label' : 'ports'}/strip${bixGeo.sparePairs > 0 ? ` · ${bixGeo.sparePairs} spare pr` : ''}</span>
        </div>

        <div class="space-y-1">
          <span class="text-[var(--muted-foreground)]">Strip Rows (Upper &amp; Lower BIX Wafers)</span>
          <div class="grid grid-cols-2 gap-1.5">
            ${[
              { val: 2, label: `Dual Row (${bixGeo.colsPerRow}×2 = ${bixGeo.colsPerRow * 2})` },
              { val: 1, label: `Single Row (${bixGeo.colsPerRow})` },
            ].map((rm) => `
              <button data-action="set-bix-rows" data-val="${rm.val}" class="px-2 py-1.5 rounded font-medium border cursor-pointer ${bixGeo.rowsPerStrip === rm.val ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]'}">${rm.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          ${[
            { val: 24, label: '24-Pair (6×4 Centered)' },
            { val: 25, label: '25-Pair BIX (1A / 1A4)' },
          ].map((m) => `
            <button data-action="set-bix-total-pairs" data-val="${m.val}" class="px-2 py-1.5 rounded font-medium border cursor-pointer ${bixGeo.totalPairs === m.val ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]'}">${m.label}</button>
          `).join('')}
        </div>

        <div class="space-y-1">
          <span class="text-[var(--muted-foreground)]">Cable Pair Grouping</span>
          <div class="grid grid-cols-3 gap-1.5">
            ${[
              { g: 4, label: `4-Pair (${Math.floor(bixGeo.totalPairs / 4) * bixGeo.rowsPerStrip})` },
              { g: 5, label: `5-Pair (${Math.floor(bixGeo.totalPairs / 5) * bixGeo.rowsPerStrip})` },
              { g: 2, label: `2-Pair (${Math.floor(bixGeo.totalPairs / 2) * bixGeo.rowsPerStrip})` },
              { g: 3, label: `3-Pair (${Math.floor(bixGeo.totalPairs / 3) * bixGeo.rowsPerStrip})` },
              { g: 1, label: `1-Pair (${bixGeo.totalPairs * bixGeo.rowsPerStrip})` },
              { g: bixGeo.totalPairs, label: `Full (${bixGeo.rowsPerStrip})` },
            ].map((p) => `
              <button data-action="set-bix-group" data-val="${p.g}" class="px-2 py-1.5 rounded font-medium border cursor-pointer ${bixGeo.groupPairs === p.g ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]'}">${p.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="space-y-1">
          <span class="text-[var(--muted-foreground)]">Pair Tick Marks Position</span>
          <div class="grid grid-cols-5 gap-1">
            ${[
              { id: 'off', label: 'Off' },
              { id: 'top', label: 'Top' },
              { id: 'bottom', label: 'Bottom' },
              { id: 'both', label: 'Both' },
              { id: 'full', label: 'Full' },
            ].map((pos) => `
              <button data-action="set-bix-tick-pos" data-val="${pos.id}" class="px-1.5 py-1.5 rounded font-medium border cursor-pointer ${bixGeo.tickPosition === pos.id ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]'}">${pos.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="space-y-1.5 pt-0.5">
          <label class="flex items-center gap-2 text-[var(--foreground)] cursor-pointer">
            <input id="chk-bix-pair-ticks" type="checkbox" ${bixGeo.showPairTicks ? 'checked' : ''} ${bixGeo.tickPosition === 'off' ? 'disabled' : ''} class="accent-[var(--primary)]" />
            Show tick line at every individual cable pair (1-pair ticks)
          </label>
          <label class="flex items-center gap-2 text-[var(--foreground)] cursor-pointer">
            <input id="chk-bix-pair-nums" type="checkbox" ${bixGeo.showPairNumbers ? 'checked' : ''} ${bixGeo.tickPosition === 'off' ? 'disabled' : ''} class="accent-[var(--primary)]" />
            Print pair numbers (1–${bixGeo.totalPairs}) along ticked edge
          </label>
          <label class="flex items-center gap-2 text-[var(--foreground)] cursor-pointer">
            <input id="chk-bix-group-dividers" type="checkbox" ${bixGeo.showGroupDividers ? 'checked' : ''} class="accent-[var(--primary)]" />
            Print full vertical divider lines between cables
          </label>
        </div>

        <div class="space-y-2 pt-1.5 border-t border-[var(--border)]">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[var(--muted-foreground)] font-medium">End Gaps (Left / Right Independent)</span>
            <div class="flex items-center gap-1.5">
              <button data-action="set-bix-inset" data-val="${bixGeo.stdInsetMm}" title="Reset both sides to standard Belden BIX 0.25&quot; (6.35 mm) pair pitch" class="px-2 py-0.5 rounded bg-[var(--accent)] border border-[var(--border)] text-[var(--foreground)] cursor-pointer">Std 0.25"</button>
              <button data-action="set-bix-inset" data-val="0" title="Set both sides to 0 mm (edge-to-edge)" class="px-2 py-0.5 rounded bg-[var(--accent)] border border-[var(--border)] text-[var(--foreground)] cursor-pointer">Full Edge</button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Left Gap (mm)</span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-bix-inset" data-side="left" data-delta="-0.2" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-bix-inset-left" type="number" step="0.2" min="0" max="40" value="${bixGeo.insetLeftMm}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-bix-inset" data-side="left" data-delta="0.2" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Right Gap (mm)</span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-bix-inset" data-side="right" data-delta="-0.2" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-bix-inset-right" type="number" step="0.2" min="0" max="40" value="${bixGeo.insetRightMm}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-bix-inset" data-side="right" data-delta="0.2" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
          </div>
        </div>
        <div class="text-[var(--muted-foreground)] font-mono tabular-nums">
          Pair pitch: <span class="text-[var(--foreground)]">${bixGeo.pairPitchMm.toFixed(2)} mm (${(bixGeo.pairPitchMm / 25.4).toFixed(3)}")</span> · Active span: ${bixGeo.pairSpanMm.toFixed(1)} mm
        </div>

        <div class="space-y-2 pt-2 border-t border-[var(--border)]">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[var(--muted-foreground)] font-medium">Right-Side Gap Logo</span>
            <span class="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">${bixGeo.insetRightMm} × ${tpl.labelHeightMm} mm</span>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            ${[
              { id: 'off', label: 'Off' },
              { id: 'brand', label: 'CableMark Pro' },
              { id: 'custom', label: 'Custom Logo' },
            ].map((m) => `
              <button data-action="set-bix-right-logo-mode" data-mode="${m.id}" class="px-2 py-1.5 rounded font-medium border cursor-pointer ${bixGeo.rightLogoMode === m.id ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]'}">${m.label}</button>
            `).join('')}
          </div>

          ${bixGeo.rightLogoMode !== 'off' ? `
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-[var(--muted-foreground)]">Orientation</span>
              <div class="flex items-center rounded border border-[var(--border)] overflow-hidden">
                ${[
                  { deg: 0, label: '0°' },
                  { deg: 90, label: '90° CW' },
                  { deg: -90, label: '90° CCW' },
                ].map((r) => `
                  <button data-action="set-bix-logo-rotate" data-deg="${r.deg}" class="px-2 py-1 text-xs font-medium cursor-pointer ${bixGeo.rightLogoRotate === r.deg ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">${r.label}</button>
                `).join('')}
              </div>
            </div>

            ${bixGeo.rightLogoMode === 'custom' ? `
              <div class="flex items-center justify-between gap-2 p-2 rounded bg-[var(--background)] border border-[var(--border)]">
                ${bixGeo.rightLogoDataUrl ? `
                  <div class="flex items-center gap-2 min-w-0">
                    <img src="${escapeHtml(bixGeo.rightLogoDataUrl)}" alt="Uploaded logo preview" class="w-8 h-8 object-contain rounded border border-[var(--border)] bg-white p-0.5 shrink-0" />
                    <div class="min-w-0">
                      <div class="text-xs font-medium text-[var(--foreground)] truncate">${escapeHtml(bixGeo.rightLogoName || 'Custom Logo')}</div>
                      <div class="text-xs font-mono text-[var(--muted-foreground)]">${bixGeo.rightLogoWidth} × ${bixGeo.rightLogoHeight} px</div>
                    </div>
                  </div>
                ` : `
                  <span class="text-xs text-[var(--muted-foreground)]">No image uploaded yet</span>
                `}
                <div class="flex items-center gap-1.5 shrink-0">
                  <label class="px-2.5 py-1 rounded font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">
                    ${bixGeo.rightLogoDataUrl ? 'Replace' : 'Upload Logo'}
                    <input id="inp-bix-right-logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp,.png,.jpg,.jpeg,.svg,.webp" class="hidden" />
                  </label>
                  ${bixGeo.rightLogoDataUrl ? `<button data-action="clear-bix-right-logo" title="Remove uploaded logo" class="px-2 py-1 rounded text-xs text-[var(--muted-foreground)] hover:text-[var(--error)] cursor-pointer">✕</button>` : ''}
                </div>
              </div>
            ` : ''}

            ${bixGeo.insetRightMm < 4 ? `
              <div class="p-2 rounded bg-[var(--background)] border border-[var(--primary)] text-xs text-[var(--foreground)]">
                Right Gap is currently ${bixGeo.insetRightMm} mm — widen <strong>Right Gap</strong> above (e.g. 10–18 mm) to give the logo more room.
              </div>
            ` : ''}
          ` : ''}
        </div>
      </div>

      <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2.5">
        <div class="text-xs font-semibold text-[var(--foreground)]">ANSI/TIA-606 BIX Block Color</div>
        <div class="grid grid-cols-3 gap-1.5">
          ${Engine.TIA_COLORS.map((c) => {
            const active = state.style.bixColorId === c.id;
            return `
              <button data-action="set-bix-color" data-color="${c.id}" class="flex items-center gap-1.5 px-2 py-1.5 rounded border text-xs cursor-pointer ${active ? 'border-[var(--primary)] bg-[var(--accent)] font-semibold' : 'border-[var(--border)] bg-[var(--background)]'}">
                <span class="w-3.5 h-3.5 rounded-sm border border-black/20 shrink-0" style="background:${c.hex};"></span>
                <span class="truncate text-[var(--foreground)]">${c.name}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="text-xs text-[var(--muted-foreground)]">
          ${(() => {
            const c = Engine.TIA_COLORS.find((x) => x.id === state.style.bixColorId) || Engine.TIA_COLORS[0];
            return `<span class="font-mono font-semibold text-[var(--foreground)]">${c.partNo}</span> — ${c.usage}`;
          })()}
        </div>
        <label class="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
          <input id="chk-bix-fill" type="checkbox" ${state.style.printBixFill ? 'checked' : ''} class="accent-[var(--primary)]" />
          Print color background in PDF (for color laser printing on white stock)
        </label>
      </div>
    ` : '';

    const patchOrBixSection = (tpl.category === 'patch' || tpl.category === 'custom') ? `
      <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2.5">
        <div class="text-xs font-semibold text-[var(--foreground)]">Strip Port Divisions</div>
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="text-[var(--muted-foreground)]">Ports / cells per strip</span>
          <select id="sel-ports-strip" class="px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]">
            ${[1, 2, 4, 5, 6, 8, 12, 24].map((n) => `<option value="${n}" ${layout.portsPerStrip === n ? 'selected' : ''}>${n} ${n === 1 ? '(Full strip)' : 'ports/strip'}</option>`).join('')}
          </select>
        </div>
        <label class="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
          <input id="chk-port-dividers" type="checkbox" ${state.style.showPortDividers ? 'checked' : ''} class="accent-[var(--primary)]" />
          Print subtle vertical port divider lines
        </label>
      </div>
    ` : '';

    const wrapSection = tpl.category === 'wrap' ? `
      <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2">
        <div class="text-xs font-semibold text-[var(--foreground)]">Self-Laminating Wrap Text Repeat</div>
        <div class="grid grid-cols-4 gap-1.5">
          ${[
            { id: 'auto', label: 'Auto' },
            { id: '1', label: '1× Line' },
            { id: '2', label: '2× Lines' },
            { id: '3', label: '3× Lines' },
          ].map((m) => `
            <button data-action="set-wrap-repeat" data-val="${m.id}" class="px-2 py-1.5 rounded text-xs font-medium border cursor-pointer ${state.style.wrapRepeat === m.id ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]'}">${m.label}</button>
          `).join('')}
        </div>
        <div class="text-xs text-[var(--muted-foreground)]">Repeats the ID vertically inside the white print window so it stays readable around the cable circumference.</div>
      </div>
    ` : '';

    const openSourceFonts = Engine.FONT_CATALOG.filter((f) => f.embedded);
    const stdPdfFonts = Engine.FONT_CATALOG.filter((f) => !f.embedded);
    const activeFontSpec = Engine.getFontSpec(state.style.fontFamily, state.style.bold);

    const mUnit = state.marginUnit === 'in' ? 'in' : 'mm';
    const mStep = mUnit === 'in' ? '0.01' : '0.25';
    const mDeltaMm = mUnit === 'in' ? 0.254 : 0.25;
    const hasMarginOverride = Boolean(state.templateMarginOverrides && state.templateMarginOverrides[tpl.id]);
    const marginValidation = Engine.validateTemplate(tpl);

    return `
      <div class="space-y-3">
        <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-[var(--foreground)]">Typography &amp; Font Size</span>
            <span class="text-xs text-[var(--muted-foreground)]">${activeFontSpec.isEmbedded ? 'Embedded in PDF' : 'Standard PDF'}</span>
          </div>

          <label class="block space-y-1">
            <span class="text-[var(--muted-foreground)]">Font Family</span>
            <select id="sel-font-family" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]">
              <optgroup label="Open-Source Fonts (Embedded in PDF)">
                ${openSourceFonts.map((f) => `<option value="${f.id}" ${state.style.fontFamily === f.id ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('')}
              </optgroup>
              <optgroup label="Standard PDF Base Fonts">
                ${stdPdfFonts.map((f) => `<option value="${f.id}" ${state.style.fontFamily === f.id ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('')}
              </optgroup>
            </select>
          </label>

          <div class="grid grid-cols-2 gap-2 items-end">
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Alignment</span>
              <select id="sel-align" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]">
                <option value="center" ${state.style.align === 'center' ? 'selected' : ''}>Centered</option>
                <option value="left" ${state.style.align === 'left' ? 'selected' : ''}>Left Aligned</option>
              </select>
            </label>
            <label class="flex items-center gap-2 px-2.5 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] cursor-pointer text-[var(--foreground)]">
              <input id="chk-bold" type="checkbox" ${state.style.bold ? 'checked' : ''} class="accent-[var(--primary)]" />
              Bold weight
            </label>
          </div>

          <!-- Always-Visible Font Size Controls -->
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-[var(--foreground)]">Font Size</span>
              <div class="flex items-center rounded border border-[var(--border)] overflow-hidden">
                <button data-action="set-font-mode" data-mode="auto" class="px-2 py-1 text-xs font-medium cursor-pointer ${state.style.autoFit ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--card)] text-[var(--muted-foreground)]'}">Auto Fit</button>
                <button data-action="set-font-mode" data-mode="manual" class="px-2 py-1 text-xs font-medium cursor-pointer ${!state.style.autoFit ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--card)] text-[var(--muted-foreground)]'}">Manual Size</button>
              </div>
            </div>

            ${!state.style.autoFit ? `
              <div class="flex items-center gap-1.5">
                <button data-action="nudge-font-size" data-delta="-0.5" title="Decrease font size by 0.5 pt" class="px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)] hover:bg-[var(--accent)] cursor-pointer">−</button>
                <input id="rng-font-size" type="range" min="3.5" max="28" step="0.5" value="${state.style.fontSizePt}" class="flex-1 accent-[var(--primary)]" />
                <button data-action="nudge-font-size" data-delta="0.5" title="Increase font size by 0.5 pt" class="px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)] hover:bg-[var(--accent)] cursor-pointer">+</button>
                <input id="inp-font-size" type="number" min="3.5" max="28" step="0.5" value="${state.style.fontSizePt}" class="w-16 px-1.5 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <span class="font-mono text-[var(--muted-foreground)]">pt</span>
              </div>
              <div class="text-xs text-[var(--muted-foreground)]">Fixed manual size applied to every label cell (clipped at cell borders).</div>
            ` : `
              <div class="flex items-center gap-1.5">
                <span class="text-[var(--muted-foreground)] whitespace-nowrap">Max cap</span>
                <button data-action="nudge-max-font" data-delta="-0.5" title="Decrease Auto-Fit max cap" class="px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)] hover:bg-[var(--accent)] cursor-pointer">−</button>
                <input id="rng-max-font" type="range" min="4" max="28" step="0.5" value="${state.style.maxFontSizePt || 18}" class="flex-1 accent-[var(--primary)]" />
                <button data-action="nudge-max-font" data-delta="0.5" title="Increase Auto-Fit max cap" class="px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[var(--foreground)] hover:bg-[var(--accent)] cursor-pointer">+</button>
                <input id="inp-max-font" type="number" min="4" max="28" step="0.5" value="${state.style.maxFontSizePt || 18}" class="w-16 px-1.5 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <span class="font-mono text-[var(--muted-foreground)]">pt</span>
              </div>
              <div class="text-xs text-[var(--muted-foreground)]">Auto-scales each label to fit cleanly up to this max cap. Switch to <strong>Manual Size</strong> for an exact pt size.</div>
            `}
          </div>

          <div class="flex items-center justify-between gap-2 pt-0.5">
            <span class="text-[var(--muted-foreground)]">Ink Color</span>
            <div class="flex items-center gap-2">${textSwatches}</div>
          </div>
        </div>

        ${patchOrBixSection}
        ${bixSection}
        ${wrapSection}

        <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2.5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-[var(--foreground)]">Sheet Margins &amp; Gaps (${escapeHtml(tpl.partNo)})</span>
            <div class="flex items-center gap-1.5">
              <div class="flex items-center rounded border border-[var(--border)] overflow-hidden">
                <button data-action="set-margin-unit" data-unit="mm" class="px-2 py-0.5 text-xs font-medium cursor-pointer ${mUnit === 'mm' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">mm</button>
                <button data-action="set-margin-unit" data-unit="in" class="px-2 py-0.5 text-xs font-medium cursor-pointer ${mUnit === 'in' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">in</button>
              </div>
              ${hasMarginOverride ? `<button data-action="reset-template-margins" class="text-[var(--link)] hover:underline cursor-pointer">Reset</button>` : ''}
            </div>
          </div>

          ${tpl.marginNote ? `
            <div class="px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)]">
              <span class="font-medium text-[var(--foreground)]">${hasMarginOverride ? 'Custom margins active' : 'Layout basis'}:</span> ${escapeHtml(tpl.marginNote)}
            </div>
          ` : ''}

          <div class="grid grid-cols-2 gap-2">
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Left Margin (${mUnit})</span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-margin" data-field="marginLeftMm" data-delta="${-mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-margin-left" type="number" step="${mStep}" min="0" value="${fmtDim(tpl.marginLeftMm, mUnit)}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-margin" data-field="marginLeftMm" data-delta="${mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Top Margin (${mUnit})</span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-margin" data-field="marginTopMm" data-delta="${-mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-margin-top" type="number" step="${mStep}" min="0" value="${fmtDim(tpl.marginTopMm, mUnit)}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-margin" data-field="marginTopMm" data-delta="${mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Gap Across / X (${mUnit})</span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-margin" data-field="gapXMm" data-delta="${-mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-gap-x" type="number" step="${mStep}" min="0" value="${fmtDim(tpl.gapXMm, mUnit)}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-margin" data-field="gapXMm" data-delta="${mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Gap Down / Y (${mUnit})</span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-margin" data-field="gapYMm" data-delta="${-mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-gap-y" type="number" step="${mStep}" min="0" value="${fmtDim(tpl.gapYMm, mUnit)}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-margin" data-field="gapYMm" data-delta="${mDeltaMm}" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button data-action="autocenter-active-margins" class="px-2.5 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-medium text-[var(--foreground)] hover:opacity-90 cursor-pointer">Auto-Center on Sheet</button>
            <span class="font-mono tabular-nums ${marginValidation.valid ? 'text-[var(--muted-foreground)]' : 'text-[var(--error)] font-semibold'}">
              ${marginValidation.valid
                ? `${marginValidation.totalW.toFixed(1)} × ${marginValidation.totalH.toFixed(1)} mm`
                : 'Exceeds sheet bounds!'}
            </span>
          </div>

          ${!marginValidation.valid ? `
            <div class="p-2 rounded bg-[var(--background)] border border-[var(--error)] text-xs text-[var(--error)]">
              ${escapeHtml(marginValidation.errors.join(' '))}
            </div>
          ` : ''}

          <div class="text-xs text-[var(--muted-foreground)] leading-relaxed">
            Belden publishes label sizes and counts per sheet, not die-cut sheet margins. Print with outlines on plain paper, hold behind your real sheet, and tune Left/Top/Gaps here (saved per part #).
          </div>
        </div>

        <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-[var(--foreground)]">Sheet Header Logo</span>
            <div class="flex items-center rounded border border-[var(--border)] overflow-hidden">
              <button data-action="set-header-color-mode" data-mode="color" class="px-2 py-0.5 text-xs font-medium cursor-pointer ${(state.print.headerColorMode || 'color') === 'color' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">Color</button>
              <button data-action="set-header-color-mode" data-mode="mono" class="px-2 py-0.5 text-xs font-medium cursor-pointer ${state.print.headerColorMode === 'mono' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">B&amp;W Laser</button>
            </div>
          </div>

          <label class="flex items-center gap-2 cursor-pointer text-[var(--foreground)]">
            <input id="chk-sheet-header" type="checkbox" ${state.print.showSheetHeader !== false ? 'checked' : ''} class="accent-[var(--primary)]" />
            Print <strong>CableMark Studio Pro</strong> logo banner in top sheet margin
          </label>

          <label class="block space-y-1">
            <span class="text-[var(--muted-foreground)]">Sheet Title / Closet Ref (optional)</span>
            <input id="inp-sheet-title" type="text" maxlength="48" placeholder="e.g. BLDG A — IDF-1 Patch Panels" value="${escapeHtml(state.print.sheetTitle || '')}" ${state.print.showSheetHeader === false ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] disabled:opacity-45" />
          </label>
          <div class="text-xs text-[var(--muted-foreground)]">
            Auto-fits inside the top margin above Row 1 without touching labels. Uncheck when printing on pre-printed Belden header stock.
          </div>
        </div>

        <div class="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-semibold text-[var(--foreground)]">Partial Sheet &amp; Printer Calibration</span>
            <button data-action="reset-calibration" class="text-[var(--link)] hover:underline cursor-pointer">Reset 0,0</button>
          </div>

          <div class="flex items-center justify-between gap-2">
            <span class="text-[var(--muted-foreground)]">Start printing on Sheet 1 at Slot #</span>
            <div class="flex items-center gap-1.5">
              <input id="inp-start-slot" type="number" min="1" max="${layout.labelsPerSheet}" value="${state.print.startSlot}" class="w-16 px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
              <span class="text-[var(--muted-foreground)] font-mono">/ ${layout.labelsPerSheet}</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">X Offset (mm) <span class="opacity-70">+Right</span></span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-offset" data-axis="x" data-delta="-0.25" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-offset-x" type="number" step="0.25" min="-15" max="15" value="${state.print.offsetXMm}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-offset" data-axis="x" data-delta="0.25" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
            <label class="space-y-1">
              <span class="text-[var(--muted-foreground)]">Y Offset (mm) <span class="opacity-70">+Down</span></span>
              <div class="flex items-center gap-1">
                <button data-action="nudge-offset" data-axis="y" data-delta="-0.25" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">−</button>
                <input id="inp-offset-y" type="number" step="0.25" min="-15" max="15" value="${state.print.offsetYMm}" class="w-full px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]" />
                <button data-action="nudge-offset" data-axis="y" data-delta="0.25" class="px-2 py-1 rounded bg-[var(--accent)] border border-[var(--border)] font-mono cursor-pointer">+</button>
              </div>
            </label>
          </div>

          <label class="flex items-center gap-2 cursor-pointer text-[var(--foreground)] pt-1">
            <input id="chk-pdf-outlines" type="checkbox" ${state.print.showOutlinesInPdf ? 'checked' : ''} class="accent-[var(--primary)]" />
            Include faint die-cut outlines in PDF (for plain-paper test prints)
          </label>

          <div class="p-2.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--muted-foreground)] leading-relaxed">
            <strong>Alignment tip:</strong> Always print at <strong>Actual Size (100%)</strong> — disable "Fit to Page". Test on plain paper with outlines enabled, hold behind your real label sheet against a light, and dial in X/Y mm offsets once for your laser printer.
          </div>
        </div>
      </div>
    `;
  }

  // --- Modals ---
  function renderPasteModal() {
    if (!state.pasteModalOpen) return '';
    return `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
        <div class="w-full max-w-lg rounded-xl bg-[var(--card)] border border-[var(--border)] shadow-xl p-4 space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-[var(--foreground)]">Paste from Excel, Google Sheets, or CSV</h2>
            <button data-action="close-modals" class="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer text-sm">✕</button>
          </div>
          <p class="text-[var(--muted-foreground)]">
            Paste 1 column (<span class="font-mono">Cable ID</span>), 2 columns (<span class="font-mono">Line 1, Line 2</span>), or 3 columns (<span class="font-mono">Line 1, Line 2, Qty</span>). Blank lines stay as empty ports/slots so patch panel numbering stays aligned.
          </p>
          <textarea id="paste-textarea" rows="8" placeholder="P1&#10;P2&#10;P3&#10;&#10;&#10;P6" class="w-full p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"></textarea>
          <label class="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
            <input id="chk-paste-keep-blanks" type="checkbox" checked class="accent-[var(--primary)]" />
            Keep blank lines as empty ports / slots (e.g. P1–P3, blank lines, P11–P12)
          </label>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <label class="flex items-center gap-2 text-[var(--muted-foreground)]">
                Default Qty:
                <input id="paste-default-qty" type="number" min="1" max="99" value="1" class="w-14 px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-center text-[var(--foreground)]" />
              </label>
              <label class="px-2.5 py-1 rounded-md bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--accent)] cursor-pointer">
                Load .csv/.txt
                <input id="inp-paste-csv" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" class="hidden" />
              </label>
            </div>
            <div class="flex items-center gap-2">
              <button data-action="confirm-paste" data-mode="append" class="px-3 py-1.5 rounded-md font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">Append</button>
              <button data-action="confirm-paste" data-mode="replace" class="px-3 py-1.5 rounded-md font-medium bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 cursor-pointer">Replace List</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTemplateModal() {
    if (!state.templateModalOpen || !state.editingTemplate) return '';
    const t = state.editingTemplate;
    const unit = state.templateUnit || 'in';
    const unitLabel = unit === 'in' ? 'in' : 'mm';
    const stepVal = unit === 'in' ? '0.01' : '0.1';
    const validation = Engine.validateTemplate(t);
    const totalLabels = (parseInt(t.cols, 10) || 1) * (parseInt(t.rows, 10) || 1);

    const presetGroups = `
      <option value="">— Start from blank or pick a Belden LabelFlex sheet to pre-fill —</option>
      <optgroup label="Belden In-Box (PX) & Additional Cable Wrap Sheets">
        ${Engine.EXTRA_LABELFLEX_PRESETS.map((p) => `<option value="extra:${p.id}">${escapeHtml(p.partNo)} — ${escapeHtml(p.name)} (${p.cols * p.rows}/sheet)</option>`).join('')}
      </optgroup>
      <optgroup label="Clone Any Built-In LabelFlex Sheet">
        ${Engine.BUILTIN_TEMPLATES.map((p) => `<option value="builtin:${p.id}">${escapeHtml(p.partNo)} — ${escapeHtml(p.name)} (${p.cols * p.rows}/sheet)</option>`).join('')}
      </optgroup>
    `;

    return `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50">
        <div class="w-full max-w-3xl rounded-xl bg-[var(--card)] border border-[var(--border)] shadow-xl p-4 space-y-3 text-xs max-h-[92vh] overflow-y-auto">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
            <div>
              <h2 class="text-sm font-semibold text-[var(--foreground)]">Add Specific LabelFlex Sheet</h2>
              <p class="text-xs text-[var(--muted-foreground)]">Enter a Belden part number &amp; datasheet dimensions in inches or mm, or pre-fill from a starter sheet.</p>
            </div>
            <div class="flex items-center gap-2">
              <div class="flex items-center rounded-md border border-[var(--border)] overflow-hidden text-xs">
                <button data-action="set-tpl-unit" data-unit="in" class="px-2.5 py-1 font-medium cursor-pointer ${unit === 'in' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">Inches (in)</button>
                <button data-action="set-tpl-unit" data-unit="mm" class="px-2.5 py-1 font-medium cursor-pointer ${unit === 'mm' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">Millimeters (mm)</button>
              </div>
              <button data-action="close-modals" class="p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer text-sm">✕</button>
            </div>
          </div>

          <!-- Quick-Fill Starter Selector -->
          <div class="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <span class="font-medium text-[var(--foreground)] whitespace-nowrap">Quick-Fill Preset:</span>
            <select id="sel-tpl-prefill" class="flex-1 min-w-0 px-2 py-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)]">
              ${presetGroups}
            </select>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-[1fr_195px] gap-4 items-start">
            <!-- Dimension Form -->
            <div class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Belden Part # / Code</span>
                  <input data-tpl="partNo" type="text" placeholder="e.g. AX107697 or PX104677" value="${escapeHtml(t.partNo)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Sheet Name / Description</span>
                  <input data-tpl="name" type="text" placeholder="e.g. Belden 24-Port Strip" value="${escapeHtml(t.name)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Label Category</span>
                  <select data-tpl="category" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]">
                    <option value="patch" ${t.category === 'patch' ? 'selected' : ''}>Patch Panel Strip</option>
                    <option value="wrap" ${t.category === 'wrap' ? 'selected' : ''}>Self-Laminating Cable Wrap</option>
                    <option value="bix" ${t.category === 'bix' ? 'selected' : ''}>BIX Block Label</option>
                    <option value="equipment" ${t.category === 'equipment' ? 'selected' : ''}>Equipment / Faceplate</option>
                  </select>
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Sheet Paper Size</span>
                  <select data-tpl="sheetSize" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]">
                    <option value="letter" ${t.sheetSize === 'letter' ? 'selected' : ''}>US Letter Portrait (8.5" × 11")</option>
                    <option value="letter_landscape" ${t.sheetSize === 'letter_landscape' ? 'selected' : ''}>US Letter Landscape (11" × 8.5")</option>
                    <option value="a4" ${t.sheetSize === 'a4' ? 'selected' : ''}>A4 Portrait (210 × 297 mm)</option>
                    <option value="a4_landscape" ${t.sheetSize === 'a4_landscape' ? 'selected' : ''}>A4 Landscape (297 × 210 mm)</option>
                  </select>
                </label>
              </div>

              <div class="grid grid-cols-3 gap-2.5 pt-1">
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Columns (Across)</span>
                  <input data-tpl="cols" type="number" min="1" max="30" value="${t.cols}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Rows (Down)</span>
                  <input data-tpl="rows" type="number" min="1" max="60" value="${t.rows}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Ports / Strip</span>
                  <input data-tpl="portsPerStrip" type="number" min="1" max="48" value="${t.portsPerStrip || 1}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Label Width (${unitLabel})</span>
                  <input data-tpl="labelWidthMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.labelWidthMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Label Height (${unitLabel})</span>
                  <input data-tpl="labelHeightMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.labelHeightMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Print Height (${unitLabel})</span>
                  <input data-tpl="printHeightMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.printHeightMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Gap Across (${unitLabel})</span>
                  <input data-tpl="gapXMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.gapXMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Gap Down (${unitLabel})</span>
                  <input data-tpl="gapYMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.gapYMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <div class="flex items-end">
                  <button data-action="autocenter-tpl" class="w-full px-2 py-1.5 rounded font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer" title="Calculate centered Left and Top margins from sheet size, label dimensions, and gaps">Auto-Center</button>
                </div>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Left Margin (${unitLabel})</span>
                  <input data-tpl="marginLeftMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.marginLeftMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <label class="space-y-1">
                  <span class="text-[var(--muted-foreground)]">Top Margin (${unitLabel})</span>
                  <input data-tpl="marginTopMm" data-dim="1" type="number" step="${stepVal}" value="${fmtDim(t.marginTopMm, unit)}" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[var(--foreground)]" />
                </label>
                <div class="flex items-end">
                  <div id="tpl-count-badge" class="w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono tabular-nums text-center text-[var(--foreground)]">${totalLabels} / sheet</div>
                </div>
              </div>
            </div>

            <!-- Live Mini Sheet Preview -->
            <div class="flex flex-col items-center gap-2 p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              <span class="text-xs font-medium text-[var(--muted-foreground)]">Live Sheet Preview</span>
              <div id="tpl-mini-preview" class="w-full">${renderModalMiniSheetSvg(t)}</div>
              <div id="tpl-dim-readout" class="text-center font-mono tabular-nums text-xs text-[var(--muted-foreground)]">
                ${Number(t.labelWidthMm).toFixed(1)} × ${Number(t.labelHeightMm).toFixed(1)} mm<br/>
                (${mmToIn(t.labelWidthMm)}" × ${mmToIn(t.labelHeightMm)}")
              </div>
            </div>
          </div>

          <div id="tpl-validation-box" class="p-2.5 rounded-lg border text-xs ${validation.valid ? 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)]' : 'border-[var(--error)] bg-[var(--background)] text-[var(--error)]'}">
            ${validation.valid
              ? `Layout fits cleanly: <span class="font-mono text-[var(--foreground)]">${validation.totalW.toFixed(1)} × ${validation.totalH.toFixed(1)} mm</span> inside ${validation.sheet.name} (${totalLabels} labels/sheet).`
              : validation.errors.join(' ')}
          </div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button data-action="close-modals" class="px-3 py-1.5 rounded-md bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer">Cancel</button>
            <button data-action="save-custom-template" class="px-3 py-1.5 rounded-md font-medium bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 cursor-pointer">Save &amp; Use Sheet</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderToast() {
    const el = document.getElementById('toast-container');
    if (!el) return;
    if (!state.toast) {
      el.innerHTML = '';
      return;
    }
    const accent = state.toast.kind === 'error'
      ? 'border-[var(--error)]'
      : state.toast.kind === 'success'
        ? 'border-[var(--success)]'
        : 'border-[var(--primary)]';
    el.innerHTML = `
      <div class="px-3.5 py-2 rounded-lg bg-[var(--card)] border ${accent} shadow-lg text-xs text-[var(--foreground)] font-medium">
        ${escapeHtml(state.toast.msg)}
      </div>
    `;
  }

  // --- Full App Render ---
  function renderAll() {
    const tpl = getActiveTemplate();
    const labelsPerSheet = tpl.cols * tpl.rows;
    if (state.print.startSlot > labelsPerSheet) state.print.startSlot = 1;
    const layout = Engine.buildSheetPages(tpl, state.rows, state.print.startSlot);
    if (state.previewPage > layout.totalPages) state.previewPage = layout.totalPages;
    if (state.previewPage < 1) state.previewPage = 1;
    if (state.inspectedSlotNumber > labelsPerSheet) state.inspectedSlotNumber = 1;

    const sheet = Engine.SHEET_SIZES[tpl.sheetSize] || Engine.SHEET_SIZES.letter;
    const zoomWidthClass = state.previewZoom === '140'
      ? 'w-[760px]'
      : state.previewZoom === '100'
        ? 'w-[580px]'
        : 'w-full max-w-[540px]';

    const root = document.getElementById('app-root');
    root.innerHTML = `
      <div class="min-h-screen bg-[var(--background)] text-[var(--foreground)] flex flex-col">
        <!-- Top Header Bar -->
        <header class="sticky top-0 z-30 bg-[var(--card)] border-b border-[var(--border)] px-3 sm:px-4 py-2.5">
          <div class="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              ${Engine.buildBrandEmblemSvg ? Engine.buildBrandEmblemSvg(34, 'color') : '<div class="w-8 h-8 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center font-mono font-bold text-xs shrink-0">CM</div>'}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h1 class="text-sm font-bold tracking-tight leading-tight text-[var(--foreground)] truncate">
                    Cable<span class="text-[var(--primary)]">Mark</span> <span class="font-normal text-[var(--muted-foreground)] text-xs tracking-wider uppercase">Studio</span>
                  </h1>
                  <span class="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#FBBF24] text-xs font-bold leading-none tracking-wide border border-[var(--border)]">PRO</span>
                </div>
                <div class="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] truncate">
                  <button data-action="switch-tab" data-tab="templates" class="font-mono text-[var(--foreground)] hover:underline cursor-pointer">${escapeHtml(tpl.partNo)}</button>
                  <span>·</span>
                  <span class="truncate">${escapeHtml(tpl.name)}</span>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <button data-action="open-new-template" class="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--accent)] cursor-pointer">+ Add Sheet</button>
              <button data-action="save-job" class="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--accent)] cursor-pointer">Save Job</button>
              <label class="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--accent)] cursor-pointer">
                Open Job
                <input id="inp-load-job" type="file" accept=".json,application/json" class="hidden" />
              </label>
              <button data-action="export-calibration" class="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer">Calibration PDF</button>
              <button data-action="export-pdf" class="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 cursor-pointer">
                Export 1:1 PDF (${layout.totalPages} ${layout.totalPages === 1 ? 'sheet' : 'sheets'})
              </button>
            </div>
          </div>
        </header>

        <!-- Mobile Pane Toggle (< lg) -->
        <div class="lg:hidden flex border-b border-[var(--border)] bg-[var(--card)] text-xs font-medium">
          <button data-action="mobile-pane" data-pane="editor" class="flex-1 py-2 text-center cursor-pointer border-b-2 ${state.mobilePane === 'editor' ? 'border-[var(--primary)] text-[var(--foreground)]' : 'border-transparent text-[var(--muted-foreground)]'}">1. Template & Data</button>
          <button data-action="mobile-pane" data-pane="preview" class="flex-1 py-2 text-center cursor-pointer border-b-2 ${state.mobilePane === 'preview' ? 'border-[var(--primary)] text-[var(--foreground)]' : 'border-transparent text-[var(--muted-foreground)]'}">2. Sheet Preview (${layout.totalPages})</button>
        </div>

        <!-- Main Workspace -->
        <main class="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-4 items-start">
          <!-- Left Control Pane -->
          <section class="${state.mobilePane === 'preview' ? 'hidden lg:block' : 'block'} bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 space-y-3 min-w-0">
            <div class="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs font-medium">
              <button data-action="switch-tab" data-tab="templates" class="py-1.5 rounded-md cursor-pointer transition-colors ${state.activeLeftTab === 'templates' ? 'bg-[var(--card)] text-[var(--foreground)] shadow-sm border border-[var(--border)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}">Templates</button>
              <button data-action="switch-tab" data-tab="data" class="py-1.5 rounded-md cursor-pointer transition-colors ${state.activeLeftTab === 'data' ? 'bg-[var(--card)] text-[var(--foreground)] shadow-sm border border-[var(--border)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}">Label Data</button>
              <button data-action="switch-tab" data-tab="format" class="py-1.5 rounded-md cursor-pointer transition-colors ${state.activeLeftTab === 'format' ? 'bg-[var(--card)] text-[var(--foreground)] shadow-sm border border-[var(--border)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}">Format & Cal</button>
            </div>

            <div id="left-tab-content">
              ${state.activeLeftTab === 'templates'
                ? renderTemplatesTab()
                : state.activeLeftTab === 'format'
                  ? renderFormatTab(tpl, layout)
                  : renderDataTab(tpl, layout)}
            </div>
          </section>

          <!-- Right Live Sheet Preview Pane -->
          <section class="${state.mobilePane === 'editor' ? 'hidden lg:flex' : 'flex'} flex-col gap-3 min-w-0">
            <!-- Preview Controls Strip -->
            <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs">
              <div class="flex items-center gap-2">
                <button data-action="prev-page" ${state.previewPage <= 1 ? 'disabled' : ''} class="px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] disabled:opacity-40 cursor-pointer">◀</button>
                <span class="font-mono tabular-nums text-[var(--foreground)]">Sheet ${state.previewPage} / ${layout.totalPages}</span>
                <button data-action="next-page" ${state.previewPage >= layout.totalPages ? 'disabled' : ''} class="px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] disabled:opacity-40 cursor-pointer">▶</button>
                <span class="hidden sm:inline text-[var(--muted-foreground)] ml-1">${sheet.name}</span>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                ${state.print.startSlot > 1 ? `<span class="px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)] font-mono">Starts @ #${state.print.startSlot}</span>` : ''}
                ${(state.print.offsetXMm !== 0 || state.print.offsetYMm !== 0) ? `<span class="px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--foreground)] font-mono">Offset ${state.print.offsetXMm > 0 ? '+' : ''}${state.print.offsetXMm}, ${state.print.offsetYMm > 0 ? '+' : ''}${state.print.offsetYMm} mm</span>` : ''}
                <label class="flex items-center gap-1.5 text-[var(--muted-foreground)] cursor-pointer" title="Toggle CableMark Studio Pro logo header at top of sheet">
                  <input id="chk-preview-header" type="checkbox" ${state.print.showSheetHeader !== false ? 'checked' : ''} class="accent-[var(--primary)]" />
                  Logo
                </label>
                <label class="flex items-center gap-1.5 text-[var(--muted-foreground)] cursor-pointer">
                  <input id="chk-preview-guides" type="checkbox" ${state.print.showPreviewGuides ? 'checked' : ''} class="accent-[var(--primary)]" />
                  Slot #s
                </label>
                <div class="flex items-center rounded border border-[var(--border)] overflow-hidden">
                  ${['fit', '100', '140'].map((z) => `<button data-action="set-zoom" data-zoom="${z}" class="px-2 py-1 cursor-pointer ${state.previewZoom === z ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}">${z === 'fit' ? 'Fit' : z + '%'}</button>`).join('')}
                </div>
              </div>
            </div>

            <!-- Interactive 1:1 Proportional Sheet Canvas -->
            <div class="rounded-xl bg-[var(--card)] border border-[var(--border)] p-3 sm:p-5 overflow-x-auto flex justify-center">
              <div class="${zoomWidthClass} shrink-0">
                ${renderSheetSvg(tpl, layout, state.previewPage - 1)}
              </div>
            </div>

            <!-- Magnified Single-Label Inspector -->
            <div id="inspector-host">${renderInspectorHtml(tpl, layout)}</div>
          </section>
        </main>

        ${renderPasteModal()}
        ${renderTemplateModal()}
        <div id="toast-container" class="fixed bottom-4 right-4 z-50"></div>
      </div>
    `;

    renderToast();
    bindDynamicInputs();
  }

  // Only update preview + inspector + summary without tearing down active text inputs while typing
  function renderPreviewOnly() {
    const tpl = getActiveTemplate();
    const layout = Engine.buildSheetPages(tpl, state.rows, state.print.startSlot);
    if (state.previewPage > layout.totalPages) state.previewPage = layout.totalPages;
    const svgHost = document.getElementById('sheet-svg');
    if (svgHost && svgHost.parentElement) {
      svgHost.parentElement.innerHTML = renderSheetSvg(tpl, layout, state.previewPage - 1);
    }
    const inspectorHost = document.getElementById('inspector-host');
    if (inspectorHost) {
      inspectorHost.innerHTML = renderInspectorHtml(tpl, layout);
    }
    const summaryEl = document.getElementById('data-summary-text');
    if (summaryEl) {
      summaryEl.textContent = `${layout.totalItems} IDs → ${layout.totalPhysicalLabels} ${layout.portsPerStrip > 1 ? 'strips' : 'labels'} (${layout.totalPages} ${layout.totalPages === 1 ? 'sheet' : 'sheets'})`;
    }
    const exportBtn = document.querySelector('[data-action="export-pdf"]');
    if (exportBtn) {
      exportBtn.textContent = `Export 1:1 PDF (${layout.totalPages} ${layout.totalPages === 1 ? 'sheet' : 'sheets'})`;
    }
    document.querySelectorAll('button[data-placement-idx]').forEach((badge) => {
      const idx = parseInt(badge.dataset.placementIdx, 10);
      if (isNaN(idx)) return;
      const place = formatRowPlacement(layout.rowPlacements && layout.rowPlacements[idx], layout);
      const isInspectedRow = place.slot != null && place.page === state.previewPage && place.slot === state.inspectedSlotNumber;
      badge.textContent = place.text;
      badge.title = place.title;
      badge.dataset.page = place.page || '';
      badge.dataset.slot = place.slot || '';
      badge.disabled = place.slot == null;
      badge.className = `px-1.5 py-0.5 rounded font-mono text-xs tabular-nums transition-colors ${place.slot == null ? 'text-[var(--muted-foreground)] cursor-default' : isInspectedRow ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold cursor-pointer' : 'bg-[var(--accent)] text-[var(--foreground)] hover:opacity-85 cursor-pointer'}`;
    });
  }

  function bindDynamicInputs() {
    // Template search
    const searchEl = document.getElementById('tpl-search-input');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        state.templateSearch = e.target.value;
        renderAll();
        const next = document.getElementById('tpl-search-input');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    // Load Job JSON file
    const loadJobEl = document.getElementById('inp-load-job');
    if (loadJobEl) {
      loadJobEl.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) importJobJson(e.target.files[0]);
      });
    }

    // Load CSV/TXT into Paste Modal textarea
    const pasteCsvEl = document.getElementById('inp-paste-csv');
    if (pasteCsvEl) {
      pasteCsvEl.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const ta = document.getElementById('paste-textarea');
          if (ta) ta.value = String(ev.target.result || '');
          showToast(`Loaded ${file.name} — click Append or Replace List`, 'info');
        };
        reader.readAsText(file);
      });
    }

    // Data table inline edits & direct Excel paste
    const tbody = document.getElementById('data-table-body');
    if (tbody) {
      tbody.addEventListener('input', (e) => {
        const idx = parseInt(e.target.dataset.rowIdx, 10);
        const field = e.target.dataset.field;
        if (isNaN(idx) || !field || !state.rows[idx]) return;
        state.rows[idx][field] = field === 'qty' ? Math.max(1, parseInt(e.target.value, 10) || 1) : e.target.value;
        persistState();
        renderPreviewOnly();
      });

      tbody.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.dataset.rowIdx != null) {
          e.preventDefault();
          const idx = parseInt(e.target.dataset.rowIdx, 10);
          if (idx === state.rows.length - 1) {
            state.rows.push({ line1: '', line2: '', qty: 1 });
            persistState();
            renderAll();
            const nextInp = document.querySelector(`input[data-row-idx="${idx + 1}"][data-field="line1"]`);
            if (nextInp) nextInp.focus();
          } else {
            const nextInp = document.querySelector(`input[data-row-idx="${idx + 1}"][data-field="${e.target.dataset.field}"]`);
            if (nextInp) nextInp.focus();
          }
        }
      });

      tbody.addEventListener('paste', (e) => {
        if (e.target.dataset.field !== 'line1') return;
        const text = (e.clipboardData || window.clipboardData).getData('text');
        if (!text || (!text.includes('\n') && !text.includes('\t'))) return;
        e.preventDefault();
        const startIdx = parseInt(e.target.dataset.rowIdx, 10) || 0;
        const parsed = Engine.parseSpreadsheetPaste(text, 1);
        if (parsed.length === 0) return;
        state.rows.splice(startIdx, 1, ...parsed);
        persistState();
        renderAll();
        showToast(`Pasted ${parsed.length} rows from spreadsheet`, 'success');
      });
    }

    // Sequence generator live controls
    document.querySelectorAll('[data-seq]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const key = e.target.dataset.seq;
        const numKeys = ['start', 'count', 'step', 'pad', 'qty'];
        state.seq[key] = numKeys.includes(key) ? (parseInt(e.target.value, 10) || 0) : e.target.value;
        if (key === 'mode') {
          renderAll();
          return;
        }
        const sample = Engine.generateSequence(state.seq);
        const pv = document.getElementById('seq-live-preview');
        if (pv && sample.length > 0) {
          pv.textContent = `${sample[0].line1} … ${sample[sample.length - 1].line1} (${sample.length} rows × ${state.seq.qty} = ${sample.length * state.seq.qty} IDs)`;
        }
      });
    });

    // Format & Calibration inputs
    const bindChange = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', fn);
    };
    const bindInput = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', fn);
    };

    bindChange('sel-font-family', (e) => { state.style.fontFamily = e.target.value; persistState(); renderAll(); });
    bindChange('sel-align', (e) => { state.style.align = e.target.value; persistState(); renderAll(); });
    bindChange('chk-bold', (e) => { state.style.bold = e.target.checked; persistState(); renderAll(); });

    const clampFontPt = (v, minPt) => Math.max(minPt, Math.min(28, Math.round((parseFloat(v) || 8) * 2) / 2));
    bindInput('rng-font-size', (e) => {
      const val = clampFontPt(e.target.value, 3.5);
      state.style.autoFit = false;
      state.style.fontSizePt = val;
      const numEl = document.getElementById('inp-font-size');
      if (numEl) numEl.value = val;
      persistState();
      renderPreviewOnly();
    });
    bindChange('inp-font-size', (e) => {
      const val = clampFontPt(e.target.value, 3.5);
      state.style.autoFit = false;
      state.style.fontSizePt = val;
      persistState();
      renderAll();
    });
    bindInput('rng-max-font', (e) => {
      const val = clampFontPt(e.target.value, 4);
      state.style.maxFontSizePt = val;
      const numEl = document.getElementById('inp-max-font');
      if (numEl) numEl.value = val;
      persistState();
      renderPreviewOnly();
    });
    bindChange('inp-max-font', (e) => {
      const val = clampFontPt(e.target.value, 4);
      state.style.maxFontSizePt = val;
      persistState();
      renderAll();
    });

    const bindMarginField = (elId, field) => {
      bindChange(elId, (e) => {
        const tpl = getActiveTemplate();
        const mmVal = parseDimToMm(e.target.value, state.marginUnit);
        setTemplateMarginField(tpl.id, field, mmVal);
        persistState();
        renderAll();
      });
    };
    bindMarginField('inp-margin-left', 'marginLeftMm');
    bindMarginField('inp-margin-top', 'marginTopMm');
    bindMarginField('inp-gap-x', 'gapXMm');
    bindMarginField('inp-gap-y', 'gapYMm');

    bindChange('sel-ports-strip', (e) => { state.style.portsPerStripOverride = parseInt(e.target.value, 10) || 1; state.previewPage = 1; persistState(); renderAll(); });
    bindChange('chk-port-dividers', (e) => { state.style.showPortDividers = e.target.checked; persistState(); renderAll(); });
    bindChange('chk-bix-fill', (e) => { state.style.printBixFill = e.target.checked; refreshBixLogoJpegForBg(); persistState(); renderAll(); });
    bindChange('chk-bix-pair-ticks', (e) => { state.style.bix.showPairTicks = e.target.checked; persistState(); renderAll(); });
    bindChange('chk-bix-pair-nums', (e) => { state.style.bix.showPairNumbers = e.target.checked; persistState(); renderAll(); });
    bindChange('chk-bix-group-dividers', (e) => { state.style.bix.showGroupDividers = e.target.checked; persistState(); renderAll(); });
    const clampBixGap = (rawVal) => {
      const val = parseFloat(rawVal);
      return isNaN(val) ? 0 : Math.max(0, Math.min(40, Math.round(val * 100) / 100));
    };
    bindChange('inp-bix-inset-left', (e) => {
      state.style.bix.insetLeftMm = clampBixGap(e.target.value);
      delete state.style.bix.insetMm;
      persistState();
      renderAll();
    });
    bindChange('inp-bix-inset-right', (e) => {
      state.style.bix.insetRightMm = clampBixGap(e.target.value);
      delete state.style.bix.insetMm;
      persistState();
      renderAll();
    });
    bindChange('inp-bix-right-logo', (e) => {
      if (e.target.files && e.target.files[0]) handleBixLogoUpload(e.target.files[0]);
    });
    bindChange('chk-seq-new-strip', (e) => { state.seq.startNewStrip = e.target.checked; });
    bindChange('chk-pdf-outlines', (e) => { state.print.showOutlinesInPdf = e.target.checked; persistState(); renderAll(); });
    bindChange('chk-preview-guides', (e) => { state.print.showPreviewGuides = e.target.checked; persistState(); renderAll(); });
    bindChange('chk-sheet-header', (e) => { state.print.showSheetHeader = e.target.checked; persistState(); renderAll(); });
    bindChange('chk-preview-header', (e) => { state.print.showSheetHeader = e.target.checked; persistState(); renderAll(); });
    bindInput('inp-sheet-title', (e) => { state.print.sheetTitle = e.target.value; persistState(); renderPreviewOnly(); });

    bindChange('inp-start-slot', (e) => {
      const tpl = getActiveTemplate();
      const maxSlot = tpl.cols * tpl.rows;
      state.print.startSlot = Math.max(1, Math.min(maxSlot, parseInt(e.target.value, 10) || 1));
      state.inspectedSlotNumber = state.print.startSlot;
      state.previewPage = 1;
      persistState();
      renderAll();
    });

    bindChange('inp-offset-x', (e) => { state.print.offsetXMm = parseFloat(e.target.value) || 0; persistState(); renderAll(); });
    bindChange('inp-offset-y', (e) => { state.print.offsetYMm = parseFloat(e.target.value) || 0; persistState(); renderAll(); });

    // Import custom LabelFlex sheets JSON
    const impTplsEl = document.getElementById('inp-import-tpls');
    if (impTplsEl) {
      impTplsEl.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) importCustomTemplatesJson(e.target.files[0]);
      });
    }

    // Quick-fill starter preset selector inside Add Specific LabelFlex Sheet modal
    const prefillEl = document.getElementById('sel-tpl-prefill');
    if (prefillEl) {
      prefillEl.addEventListener('change', (e) => {
        const val = e.target.value;
        if (!val || !state.editingTemplate) return;
        const [source, id] = val.split(':');
        const list = source === 'extra' ? Engine.EXTRA_LABELFLEX_PRESETS : Engine.BUILTIN_TEMPLATES;
        const found = list.find((x) => x.id === id);
        if (!found) return;
        const keepId = state.editingTemplate.id;
        state.editingTemplate = Object.assign({}, found, {
          id: keepId,
          partNo: source === 'extra' ? found.partNo : found.partNo + '-CUSTOM',
          isCustom: true,
        });
        renderAll();
        showToast(`Pre-filled ${found.partNo} — edit any dimension or click Save & Use Sheet`, 'info');
      });
    }

    // Add Specific LabelFlex Sheet modal inputs (with live mm/in conversion + live mini sheet preview)
    document.querySelectorAll('[data-tpl]').forEach((el) => {
      el.addEventListener('input', (e) => {
        if (!state.editingTemplate) return;
        const key = e.target.dataset.tpl;
        const isDim = e.target.dataset.dim === '1';
        const strKeys = ['partNo', 'name', 'category', 'sheetSize'];
        if (strKeys.includes(key)) {
          state.editingTemplate[key] = e.target.value;
        } else if (isDim) {
          state.editingTemplate[key] = parseDimToMm(e.target.value, state.templateUnit);
        } else {
          state.editingTemplate[key] = parseInt(e.target.value, 10) || 1;
        }
        if (key === 'labelHeightMm' && state.editingTemplate.category !== 'wrap') {
          state.editingTemplate.printHeightMm = state.editingTemplate.labelHeightMm;
          const phInp = document.querySelector('[data-tpl="printHeightMm"]');
          if (phInp) phInp.value = fmtDim(state.editingTemplate.printHeightMm, state.templateUnit);
        }
        const t = state.editingTemplate;
        const v = Engine.validateTemplate(t);
        const totalLabels = (parseInt(t.cols, 10) || 1) * (parseInt(t.rows, 10) || 1);
        const box = document.getElementById('tpl-validation-box');
        if (box) {
          box.className = `p-2.5 rounded-lg border text-xs ${v.valid ? 'border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)]' : 'border-[var(--error)] bg-[var(--background)] text-[var(--error)]'}`;
          box.innerHTML = v.valid
            ? `Layout fits cleanly: <span class="font-mono text-[var(--foreground)]">${v.totalW.toFixed(1)} × ${v.totalH.toFixed(1)} mm</span> inside ${v.sheet.name} (${totalLabels} labels/sheet).`
            : v.errors.join(' ');
        }
        const mini = document.getElementById('tpl-mini-preview');
        if (mini) mini.innerHTML = renderModalMiniSheetSvg(t);
        const badge = document.getElementById('tpl-count-badge');
        if (badge) badge.textContent = `${totalLabels} / sheet`;
        const readout = document.getElementById('tpl-dim-readout');
        if (readout) {
          readout.innerHTML = `${Number(t.labelWidthMm).toFixed(1)} × ${Number(t.labelHeightMm).toFixed(1)} mm<br/>(${mmToIn(t.labelWidthMm)}" × ${mmToIn(t.labelHeightMm)}")`;
        }
      });
    });
  }

  // --- Global Delegated Click Handler ---
  document.addEventListener('click', (e) => {
    // Check SVG slot clicks first
    const slotGroup = e.target.closest('g[data-slot]');
    if (slotGroup) {
      const slotNum = parseInt(slotGroup.dataset.slot, 10);
      if (!isNaN(slotNum)) {
        state.inspectedSlotNumber = slotNum;
        renderAll();
      }
      return;
    }

    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    switch (action) {
      case 'switch-tab':
        state.activeLeftTab = btn.dataset.tab;
        state.mobilePane = 'editor';
        renderAll();
        break;
      case 'mobile-pane':
        state.mobilePane = btn.dataset.pane;
        renderAll();
        break;
      case 'filter-cat':
        state.categoryFilter = btn.dataset.cat;
        renderAll();
        break;
      case 'select-template': {
        if (e.target.closest('[data-action="delete-custom-tpl"]') || e.target.closest('[data-action="edit-custom-tpl"]')) return;
        state.selectedTemplateId = btn.dataset.id;
        state.style.portsPerStripOverride = null;
        const picked = getAllTemplates().find((t) => t.id === btn.dataset.id);
        if (picked && picked.category === 'bix') {
          if (picked.bixDefaultRows) state.style.bix.rowsPerStrip = picked.bixDefaultRows;
          if (picked.bixDefaultTotalPairs) state.style.bix.totalPairs = picked.bixDefaultTotalPairs;
          if (picked.bixDefaultGroup) state.style.bix.groupPairs = picked.bixDefaultGroup;
          if (picked.bixDefaultInsetMm != null) {
            state.style.bix.insetLeftMm = picked.bixDefaultInsetMm;
            state.style.bix.insetRightMm = picked.bixDefaultInsetMm;
            delete state.style.bix.insetMm;
          }
        }
        state.print.startSlot = 1;
        state.previewPage = 1;
        state.inspectedSlotNumber = 1;
        persistState();
        renderAll();
        showToast(`Switched template to ${getActiveTemplate().partNo} (all cable IDs preserved)`, 'info');
        break;
      }
      case 'edit-custom-tpl': {
        e.stopPropagation();
        const found = state.customTemplates.find((t) => t.id === btn.dataset.id);
        if (!found) return;
        const ov = state.templateMarginOverrides && state.templateMarginOverrides[found.id];
        state.editingTemplate = Object.assign({}, found, ov || {});
        state.templateModalOpen = true;
        renderAll();
        break;
      }
      case 'delete-custom-tpl': {
        e.stopPropagation();
        const id = btn.dataset.id;
        state.customTemplates = state.customTemplates.filter((t) => t.id !== id);
        if (state.templateMarginOverrides) delete state.templateMarginOverrides[id];
        if (state.selectedTemplateId === id) state.selectedTemplateId = Engine.BUILTIN_TEMPLATES[0].id;
        persistState();
        renderAll();
        showToast('Custom sheet deleted', 'info');
        break;
      }
      case 'export-custom-tpls':
        exportCustomTemplatesJson();
        break;
      case 'set-tpl-unit':
        state.templateUnit = btn.dataset.unit === 'mm' ? 'mm' : 'in';
        renderAll();
        break;
      case 'autocenter-tpl': {
        if (!state.editingTemplate) return;
        const m = Engine.computeCenteredMargins(state.editingTemplate);
        state.editingTemplate.marginLeftMm = m.marginLeftMm;
        state.editingTemplate.marginTopMm = m.marginTopMm;
        renderAll();
        showToast(`Margins auto-centered (${m.marginLeftMm} mm left, ${m.marginTopMm} mm top)`, 'info');
        break;
      }
      case 'open-new-template':
        state.editingTemplate = {
          id: 'custom_' + Date.now(),
          partNo: 'AX10XXXX',
          name: 'Custom Belden LabelFlex Sheet',
          category: 'patch',
          description: 'Custom user-defined LabelFlex sheet',
          sheetSize: 'letter',
          cols: 2,
          rows: 16,
          labelWidthMm: 97.0,
          labelHeightMm: 10.0,
          printHeightMm: 10.0,
          marginLeftMm: 8.95,
          marginTopMm: 29.7,
          gapXMm: 4.0,
          gapYMm: 4.0,
          portsPerStrip: 6,
          stockColor: '#FFFFFF',
          isCustom: true,
        };
        state.templateModalOpen = true;
        renderAll();
        break;
      case 'clone-active-template': {
        const cur = getActiveTemplate();
        state.editingTemplate = Object.assign({}, cur, {
          id: cur.isCustom ? cur.id : 'custom_' + Date.now(),
          partNo: cur.isCustom ? cur.partNo : cur.partNo + '-TUNED',
          name: cur.isCustom ? cur.name : cur.name + ' (Tuned)',
          isCustom: true,
        });
        state.templateModalOpen = true;
        renderAll();
        break;
      }
      case 'save-custom-template': {
        const t = state.editingTemplate;
        if (!t.partNo || !t.partNo.trim()) {
          showToast('Please enter a Part Number / Code for this sheet', 'error');
          return;
        }
        const v = Engine.validateTemplate(t);
        if (!v.valid) {
          showToast(v.errors[0], 'error');
          return;
        }
        const existingIdx = state.customTemplates.findIndex((x) => x.id === t.id);
        if (existingIdx >= 0) state.customTemplates[existingIdx] = t;
        else state.customTemplates.push(t);
        if (state.templateMarginOverrides) delete state.templateMarginOverrides[t.id];
        state.selectedTemplateId = t.id;
        state.style.portsPerStripOverride = null;
        state.templateModalOpen = false;
        state.editingTemplate = null;
        persistState();
        renderAll();
        showToast(`Saved LabelFlex sheet ${t.partNo}`, 'success');
        break;
      }
      case 'toggle-seq':
        state.seqOpen = !state.seqOpen;
        renderAll();
        break;
      case 'apply-seq-replace':
      case 'apply-seq-append': {
        const generated = Engine.generateSequence(state.seq);
        if (action === 'apply-seq-replace') {
          state.rows = generated;
        } else {
          const existing = state.rows.filter((r) => r && (r.isBreak || r.isBlank || r.line1 || r.line2));
          const needsBreak = state.seq.startNewStrip && existing.length > 0 && !existing[existing.length - 1].isBreak;
          state.rows = needsBreak ? [...existing, { isBreak: true }, ...generated] : [...existing, ...generated];
        }
        state.seqOpen = false;
        state.previewPage = 1;
        persistState();
        renderAll();
        showToast(`Generated ${generated.length} cable IDs`, 'success');
        break;
      }
      case 'open-paste':
        state.pasteModalOpen = true;
        renderAll();
        setTimeout(() => {
          const ta = document.getElementById('paste-textarea');
          if (ta) ta.focus();
        }, 30);
        break;
      case 'confirm-paste': {
        const ta = document.getElementById('paste-textarea');
        const qtyEl = document.getElementById('paste-default-qty');
        const keepBlanksEl = document.getElementById('chk-paste-keep-blanks');
        const parsed = Engine.parseSpreadsheetPaste(ta ? ta.value : '', qtyEl ? qtyEl.value : 1, {
          keepBlankLines: keepBlanksEl ? keepBlanksEl.checked : true,
        });
        if (parsed.length === 0) {
          showToast('No valid rows found in pasted text', 'error');
          return;
        }
        if (btn.dataset.mode === 'replace') state.rows = parsed;
        else state.rows = [...state.rows.filter((r) => r && (r.isBreak || r.isBlank || r.line1 || r.line2)), ...parsed];
        state.pasteModalOpen = false;
        state.previewPage = 1;
        persistState();
        renderAll();
        const blankCount = parsed.filter((r) => r.isBlank).length;
        showToast(blankCount > 0 ? `Imported ${parsed.length} rows (${parsed.length - blankCount} IDs + ${blankCount} blank ports)` : `Imported ${parsed.length} rows`, 'success');
        break;
      }
      case 'close-modals':
        state.pasteModalOpen = false;
        state.templateModalOpen = false;
        state.editingTemplate = null;
        renderAll();
        break;
      case 'add-row':
        state.rows.push({ line1: '', line2: '', qty: 1 });
        persistState();
        renderAll();
        break;
      case 'add-blank-port':
        state.rows.push({ line1: '', line2: '', qty: 1, isBlank: true });
        persistState();
        renderAll();
        break;
      case 'add-strip-break':
        if (state.rows.length > 0 && !state.rows[state.rows.length - 1].isBreak) {
          state.rows.push({ isBreak: true });
        }
        state.rows.push({ line1: '', line2: '', qty: 1 });
        persistState();
        renderAll();
        setTimeout(() => {
          const lastIdx = state.rows.length - 1;
          const inp = document.querySelector(`input[data-row-idx="${lastIdx}"][data-field="line1"]`);
          if (inp) inp.focus();
        }, 20);
        showToast('Started a new strip / sheet row', 'info');
        break;
      case 'delete-row': {
        const idx = parseInt(btn.dataset.idx, 10);
        if (state.rows.length > 1) state.rows.splice(idx, 1);
        else state.rows[0] = { line1: '', line2: '', qty: 1 };
        persistState();
        renderAll();
        break;
      }
      case 'set-all-qty': {
        const q = parseInt(btn.dataset.qty, 10) || 1;
        state.rows.forEach((r) => { if (r && !r.isBreak) r.qty = q; });
        persistState();
        renderAll();
        showToast(`Set all rows to Qty ×${q}`, 'info');
        break;
      }
      case 'clear-rows':
        state.rows = [{ line1: '', line2: '', qty: 1 }];
        state.previewPage = 1;
        persistState();
        renderAll();
        break;
      case 'set-text-color':
        state.style.textColorId = btn.dataset.color;
        persistState();
        renderAll();
        break;
      case 'set-bix-color':
        state.style.bixColorId = btn.dataset.color;
        refreshBixLogoJpegForBg();
        persistState();
        renderAll();
        break;
      case 'set-bix-rows':
        state.style.bix.rowsPerStrip = parseInt(btn.dataset.val, 10) === 2 ? 2 : 1;
        state.previewPage = 1;
        persistState();
        renderAll();
        break;
      case 'set-bix-total-pairs': {
        const tp = parseInt(btn.dataset.val, 10) === 24 ? 24 : 25;
        const curTpl = getActiveTemplate();
        const prevGeo = Engine.computeBixGeometry(curTpl, state.style.bix);
        if (state.style.bix.groupPairs >= state.style.bix.totalPairs) state.style.bix.groupPairs = tp;
        state.style.bix.totalPairs = tp;
        if (
          prevGeo
          && Math.abs(prevGeo.insetLeftMm - prevGeo.stdInsetMm) < 0.15
          && Math.abs(prevGeo.insetRightMm - prevGeo.stdInsetMm) < 0.15
        ) {
          const nextGeo = Engine.computeBixGeometry(curTpl, Object.assign({}, state.style.bix, { insetLeftMm: null, insetRightMm: null }));
          if (nextGeo) {
            state.style.bix.insetLeftMm = nextGeo.stdInsetMm;
            state.style.bix.insetRightMm = nextGeo.stdInsetMm;
            delete state.style.bix.insetMm;
          }
        }
        state.previewPage = 1;
        persistState();
        renderAll();
        break;
      }
      case 'set-bix-group':
        state.style.bix.groupPairs = parseInt(btn.dataset.val, 10) || 4;
        state.previewPage = 1;
        persistState();
        renderAll();
        break;
      case 'set-bix-tick-pos':
        state.style.bix.tickPosition = btn.dataset.val || 'both';
        persistState();
        renderAll();
        break;
      case 'set-bix-inset': {
        const v = parseFloat(btn.dataset.val) || 0;
        state.style.bix.insetLeftMm = v;
        state.style.bix.insetRightMm = v;
        delete state.style.bix.insetMm;
        persistState();
        renderAll();
        break;
      }
      case 'nudge-bix-inset': {
        const side = btn.dataset.side === 'right' ? 'insetRightMm' : 'insetLeftMm';
        const delta = parseFloat(btn.dataset.delta) || 0;
        const curTpl = getActiveTemplate();
        const curGeo = Engine.computeBixGeometry(curTpl, state.style.bix);
        const curVal = curGeo ? curGeo[side] : (Number(state.style.bix[side]) || 0);
        state.style.bix[side] = Math.max(0, Math.min(40, Math.round((curVal + delta) * 100) / 100));
        delete state.style.bix.insetMm;
        persistState();
        renderAll();
        break;
      }
      case 'set-bix-right-logo-mode': {
        const mode = ['brand', 'custom'].includes(btn.dataset.mode) ? btn.dataset.mode : 'off';
        state.style.bix.rightLogoMode = mode;
        let expandedMsg = '';
        if (mode !== 'off' && (Number(state.style.bix.insetRightMm) || 0) < 5) {
          state.style.bix.insetRightMm = 14;
          delete state.style.bix.insetMm;
          expandedMsg = 'Expanded Right Gap to 14 mm for right-side logo';
        }
        persistState();
        renderAll();
        if (expandedMsg) showToast(expandedMsg, 'info');
        break;
      }
      case 'set-bix-logo-rotate': {
        const deg = parseInt(btn.dataset.deg, 10);
        state.style.bix.rightLogoRotate = deg === 90 ? 90 : (deg === -90 ? -90 : 0);
        persistState();
        renderAll();
        break;
      }
      case 'clear-bix-right-logo':
        state.style.bix.rightLogoDataUrl = '';
        state.style.bix.rightLogoJpegBase64 = '';
        state.style.bix.rightLogoWidth = 0;
        state.style.bix.rightLogoHeight = 0;
        state.style.bix.rightLogoName = '';
        state.style.bix.rightLogoMode = 'off';
        persistState();
        renderAll();
        showToast('Removed custom BIX logo', 'info');
        break;
      case 'set-wrap-repeat':
        state.style.wrapRepeat = btn.dataset.val;
        persistState();
        renderAll();
        break;
      case 'set-font-mode': {
        const manual = btn.dataset.mode === 'manual';
        state.style.autoFit = !manual;
        persistState();
        renderAll();
        break;
      }
      case 'nudge-font-size': {
        const delta = parseFloat(btn.dataset.delta) || 0;
        const next = Math.max(3.5, Math.min(28, Math.round(((Number(state.style.fontSizePt) || 8) + delta) * 2) / 2));
        state.style.autoFit = false;
        state.style.fontSizePt = next;
        persistState();
        renderAll();
        break;
      }
      case 'nudge-max-font': {
        const delta = parseFloat(btn.dataset.delta) || 0;
        const next = Math.max(4, Math.min(28, Math.round(((Number(state.style.maxFontSizePt) || 18) + delta) * 2) / 2));
        state.style.maxFontSizePt = next;
        persistState();
        renderAll();
        break;
      }
      case 'set-margin-unit':
        state.marginUnit = btn.dataset.unit === 'in' ? 'in' : 'mm';
        persistState();
        renderAll();
        break;
      case 'nudge-margin': {
        const field = btn.dataset.field;
        const delta = parseFloat(btn.dataset.delta) || 0;
        if (!['marginLeftMm', 'marginTopMm', 'gapXMm', 'gapYMm'].includes(field)) break;
        const tpl = getActiveTemplate();
        const nextVal = Math.max(0, Math.round(((Number(tpl[field]) || 0) + delta) * 100) / 100);
        setTemplateMarginField(tpl.id, field, nextVal);
        persistState();
        renderAll();
        break;
      }
      case 'autocenter-active-margins': {
        const tpl = getActiveTemplate();
        const m = Engine.computeCenteredMargins(tpl);
        setTemplateMarginField(tpl.id, 'marginLeftMm', m.marginLeftMm);
        setTemplateMarginField(tpl.id, 'marginTopMm', m.marginTopMm);
        persistState();
        renderAll();
        showToast(`Centered ${tpl.partNo} margins (${m.marginLeftMm} mm left, ${m.marginTopMm} mm top)`, 'info');
        break;
      }
      case 'reset-template-margins': {
        const tpl = getActiveTemplate();
        if (state.templateMarginOverrides && state.templateMarginOverrides[tpl.id]) {
          delete state.templateMarginOverrides[tpl.id];
          persistState();
          renderAll();
          showToast(`Reset ${tpl.partNo} margins to built-in default`, 'info');
        }
        break;
      }
      case 'set-header-color-mode':
        state.print.headerColorMode = btn.dataset.mode === 'mono' ? 'mono' : 'color';
        persistState();
        renderAll();
        break;
      case 'nudge-offset': {
        const axis = btn.dataset.axis;
        const delta = parseFloat(btn.dataset.delta) || 0;
        if (axis === 'x') state.print.offsetXMm = Math.round((state.print.offsetXMm + delta) * 100) / 100;
        if (axis === 'y') state.print.offsetYMm = Math.round((state.print.offsetYMm + delta) * 100) / 100;
        persistState();
        renderAll();
        break;
      }
      case 'reset-calibration':
        state.print.offsetXMm = 0;
        state.print.offsetYMm = 0;
        persistState();
        renderAll();
        showToast('Printer X/Y offsets reset to 0.0 mm', 'info');
        break;
      case 'set-start-slot':
        state.print.startSlot = parseInt(btn.dataset.slot, 10) || 1;
        state.inspectedSlotNumber = state.print.startSlot;
        state.previewPage = 1;
        persistState();
        renderAll();
        showToast(`Sheet 1 will start printing at Slot #${state.print.startSlot}`, 'info');
        break;
      case 'inspect-row-slot': {
        const p = parseInt(btn.dataset.page, 10);
        const s = parseInt(btn.dataset.slot, 10);
        if (!isNaN(p) && !isNaN(s)) {
          state.previewPage = p;
          state.inspectedSlotNumber = s;
          state.mobilePane = 'preview';
          renderAll();
        }
        break;
      }
      case 'prev-page':
        if (state.previewPage > 1) { state.previewPage--; renderAll(); }
        break;
      case 'next-page':
        state.previewPage++;
        renderAll();
        break;
      case 'set-zoom':
        state.previewZoom = btn.dataset.zoom;
        renderAll();
        break;
      case 'export-pdf':
        exportLabelsPdf();
        break;
      case 'export-calibration':
        exportCalibrationPdf();
        break;
      case 'save-job':
        exportJobJson();
        break;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (state.pasteModalOpen || state.templateModalOpen)) {
      state.pasteModalOpen = false;
      state.templateModalOpen = false;
      state.editingTemplate = null;
      renderAll();
    }
  });

  // Boot
  loadPersistedState();
  ensureFontFacesInjected();
  renderAll();
})();

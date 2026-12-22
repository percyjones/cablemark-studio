/**
 * CableMark Studio Core Engine
 * - Structured-cabling sheet template catalog (Patch Panels, Cable Wraps, BIX Blocks, Equipment/Faceplates)
 * - Sequence generator & Excel/Sheets/CSV parser
 * - Physical slot & strip pagination engine (with per-row duplicates & partial-sheet start slot)
 * - Exact 1:1 Vector PDF 1.4 generator (zero external dependencies, AFM font width metrics, X/Y mm calibration)
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let embedded = {};
    try { embedded = require('./fonts-data.js'); } catch (_) {}
    module.exports = factory(embedded);
  } else {
    root.CableMarkEngine = factory(root.CableMarkFonts || {});
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EMBEDDED_FONTS) {
  'use strict';

  const MM_TO_PT = 72 / 25.4; // 2.834645669291339 pt per mm

  const SHEET_SIZES = {
    letter: { id: 'letter', name: 'US Letter (8.5" × 11")', widthMm: 215.9, heightMm: 279.4 },
    letter_landscape: { id: 'letter_landscape', name: 'US Letter Landscape (11" × 8.5")', widthMm: 279.4, heightMm: 215.9 },
    a4: { id: 'a4', name: 'A4 (210 × 297 mm)', widthMm: 210.0, heightMm: 297.0 },
    a4_landscape: { id: 'a4_landscape', name: 'A4 Landscape (297 × 210 mm)', widthMm: 297.0, heightMm: 210.0 },
  };

  // ANSI/TIA-606 Standard Colors for BIX & Color-Coded Labels
  const TIA_COLORS = [
    { id: 'white',  name: 'White',  partNo: 'AX101533', usage: 'First-level backbone / Demarc', hex: '#FFFFFF', textHex: '#111827', rgb: [1, 1, 1] },
    { id: 'orange', name: 'Orange', partNo: 'AX101534', usage: 'Central office / Demarcation',  hex: '#FB923C', textHex: '#111827', rgb: [0.984, 0.573, 0.235] },
    { id: 'red',    name: 'Red',    partNo: 'AX101535', usage: 'Key telephone systems',         hex: '#F87171', textHex: '#111827', rgb: [0.973, 0.443, 0.443] },
    { id: 'yellow', name: 'Yellow', partNo: 'AX101536', usage: 'Alarms / Security / Misc',      hex: '#FDE047', textHex: '#111827', rgb: [0.992, 0.878, 0.278] },
    { id: 'green',  name: 'Green',  partNo: 'AX101537', usage: 'Network connections / Data',    hex: '#4ADE80', textHex: '#111827', rgb: [0.290, 0.871, 0.502] },
    { id: 'blue',   name: 'Blue',   partNo: 'AX101538', usage: 'Horizontal / Station cables',   hex: '#60A5FA', textHex: '#111827', rgb: [0.376, 0.647, 0.980] },
    { id: 'purple', name: 'Purple', partNo: 'AX101539', usage: 'Common equipment',              hex: '#C084FC', textHex: '#111827', rgb: [0.753, 0.518, 0.988] },
    { id: 'brown',  name: 'Brown',  partNo: 'AX101540', usage: 'Inter-building backbone',       hex: '#B4846C', textHex: '#FFFFFF', rgb: [0.706, 0.518, 0.424] },
    { id: 'silver', name: 'Silver', partNo: 'AX101541', usage: 'Campus backbone',               hex: '#CBD5E1', textHex: '#111827', rgb: [0.796, 0.835, 0.882] },
  ];

  const TEXT_COLORS = [
    { id: 'black', name: 'Black', hex: '#000000', rgb: [0, 0, 0] },
    { id: 'red',   name: 'Red',   hex: '#B91C1C', rgb: [0.725, 0.110, 0.110] },
    { id: 'blue',  name: 'Blue',  hex: '#1D4ED8', rgb: [0.114, 0.306, 0.847] },
    { id: 'green', name: 'Green', hex: '#15803D', rgb: [0.082, 0.502, 0.239] },
    { id: 'amber', name: 'Amber', hex: '#B45309', rgb: [0.706, 0.325, 0.035] },
  ];

  const CATEGORIES = [
    { id: 'all',        label: 'All Templates' },
    { id: 'patch',      label: 'Patch Panels' },
    { id: 'wrap',       label: 'Cable Wraps' },
    { id: 'bix',        label: 'BIX Blocks' },
    { id: 'equipment',  label: 'Equipment & Faceplate' },
    { id: 'custom',     label: 'Custom' },
  ];

  // Built-in catalog matching official Belden Technical Data Sheets (PB00175 / PD534294–PD534329)
  // Note: Belden publishes label dimensions & sheet counts publicly but keeps exact die-cut sheet margins inside LabelFlex.
  // Perforated card & pre-perforated strip sheets use 0 mm butt-cut pitch; cable wraps use 0 mm butt-cut columns & 3.2 mm row spacing.
  const BUILTIN_TEMPLATES = [
    // --- PATCH PANEL LABELS ---
    {
      id: 'ax107527',
      partNo: 'AX107527',
      name: 'REVConnect Patch Panel (6-Port Strip)',
      category: 'patch',
      description: '3.82" × 0.26" perforated 180gsm card strips for Belden REVConnect panels (64/sheet)',
      marginNote: 'Perforated card · 0 mm butt-cut pitch · 1.0" top header',
      sheetSize: 'letter',
      cols: 2,
      rows: 32,
      labelWidthMm: 97.0,
      labelHeightMm: 6.5,
      printHeightMm: 6.5,
      marginLeftMm: 10.95,
      marginTopMm: 25.4,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 6,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101551',
      partNo: 'AX101551',
      name: 'Flex / KeyConnect Patch Panel (8-Port)',
      category: 'patch',
      description: '5.59" × 0.31" pre-perforated polyester strips for Belden Flex panels (28/sheet)',
      marginNote: 'Pre-perforated strips · 0 mm butt-cut pitch',
      sheetSize: 'letter',
      cols: 1,
      rows: 28,
      labelWidthMm: 142.0,
      labelHeightMm: 8.0,
      printHeightMm: 8.0,
      marginLeftMm: 36.95,
      marginTopMm: 27.7,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 8,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax103265',
      partNo: 'AX103265',
      name: 'HD / KeyConnect Patch Panel (12-Port)',
      category: 'patch',
      description: '7.40" × 0.31" high-density 12-port adhesive polyester strips (28/sheet)',
      marginNote: 'Pre-perforated strips · 0 mm butt-cut pitch',
      sheetSize: 'letter',
      cols: 1,
      rows: 28,
      labelWidthMm: 188.0,
      labelHeightMm: 8.0,
      printHeightMm: 8.0,
      marginLeftMm: 13.95,
      marginTopMm: 27.7,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101554',
      partNo: 'AX101554',
      name: 'HD-Series Tall Patch Panel Card (12-Port)',
      category: 'patch',
      description: '7.34" × 0.47" (186.5 × 12 mm) perforated 180gsm card strips (18/sheet)',
      marginNote: 'Perforated card · 0 mm butt-cut pitch',
      sheetSize: 'letter',
      cols: 1,
      rows: 18,
      labelWidthMm: 186.5,
      labelHeightMm: 12.0,
      printHeightMm: 12.0,
      marginLeftMm: 14.7,
      marginTopMm: 31.7,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax102299',
      partNo: 'AX102299',
      name: 'KeyConnect Full-Width Patch Panel (12-Port)',
      category: 'patch',
      description: '8.29" × 0.32" (210.5 × 8 mm) full-width KeyConnect panel strips (24/sheet)',
      marginNote: 'S/A polyester on Kraft liner · 1.6 mm row gap',
      sheetSize: 'letter',
      cols: 1,
      rows: 24,
      labelWidthMm: 210.5,
      labelHeightMm: 8.0,
      printHeightMm: 8.0,
      marginLeftMm: 2.7,
      marginTopMm: 25.3,
      gapXMm: 0,
      gapYMm: 1.6,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax103257',
      partNo: 'AX103257',
      name: '10GX IDC / AngleFlex (2-Port)',
      category: 'patch',
      description: '1.25" × 0.23" (32 × 6 mm) compact 2-port insert strips (180/sheet)',
      marginNote: '6 × 30 matrix · 2.0 mm gaps',
      sheetSize: 'letter',
      cols: 6,
      rows: 30,
      labelWidthMm: 32.0,
      labelHeightMm: 6.0,
      printHeightMm: 6.0,
      marginLeftMm: 6.95,
      marginTopMm: 20.7,
      gapXMm: 2.0,
      gapYMm: 2.0,
      portsPerStrip: 2,
      stockColor: '#FFFFFF',
    },

    // --- SELF-LAMINATING CABLE WRAPS ---
    {
      id: 'ax107694',
      partNo: 'AX107694',
      name: 'Cable Wrap 25 × 24 mm (Patch Cords)',
      category: 'wrap',
      description: '0.98" × 0.96" wrap with 8 mm print zone — thin patch cords (72/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 9,
      labelWidthMm: 25.0,
      labelHeightMm: 24.0,
      printHeightMm: 8.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101555',
      partNo: 'AX101555',
      name: 'Cable Wrap 25 × 38 mm (Cat5e / Cat6)',
      category: 'wrap',
      description: '0.98" × 1.50" wrap with 12 mm print zone — standard Cat6 (48/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 6,
      labelWidthMm: 25.0,
      labelHeightMm: 38.0,
      printHeightMm: 12.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107695',
      partNo: 'AX107695',
      name: 'Cable Wrap 25 × 38 mm (Tall Print)',
      category: 'wrap',
      description: '0.98" × 1.49" wrap with 19 mm print zone — Cat6 / Cat6A (48/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 6,
      labelWidthMm: 25.0,
      labelHeightMm: 38.0,
      printHeightMm: 19.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107719',
      partNo: 'AX107719',
      name: 'Cable Wrap 25 × 50 mm (Cat6A / 10GX)',
      category: 'wrap',
      description: '0.98" × 1.96" wrap with 19 mm print zone — thicker 10GX (32/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 4,
      labelWidthMm: 25.0,
      labelHeightMm: 50.0,
      printHeightMm: 19.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101556',
      partNo: 'AX101556',
      name: 'Cable Wrap 25 × 63 mm (Trunk Cables)',
      category: 'wrap',
      description: '0.98" × 2.48" wrap with 20 mm print zone — heavy trunks (24/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 3,
      labelWidthMm: 25.0,
      labelHeightMm: 63.0,
      printHeightMm: 20.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107696',
      partNo: 'AX107696',
      name: 'Wide Cable Wrap 50 × 38 mm',
      category: 'wrap',
      description: '1.97" × 1.50" wide format with 19 mm print zone (24/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 4,
      rows: 6,
      labelWidthMm: 50.0,
      labelHeightMm: 38.0,
      printHeightMm: 19.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107720',
      partNo: 'AX107720',
      name: 'Wide Cable Wrap 50 × 50 mm',
      category: 'wrap',
      description: '1.96" × 1.96" wide format with 19 mm print zone (16/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 4,
      rows: 4,
      labelWidthMm: 50.0,
      labelHeightMm: 50.0,
      printHeightMm: 19.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107698',
      partNo: 'AX107698',
      name: 'Wide Cable Wrap 50 × 83 mm (Backbone)',
      category: 'wrap',
      description: '1.97" × 3.26" extra-long wrap with 20 mm print zone (8/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 4,
      rows: 2,
      labelWidthMm: 50.0,
      labelHeightMm: 83.0,
      printHeightMm: 20.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },

    // --- BIX / GIGABIX WIRING BLOCK LABELS ---
    // Belden PD534329: Actual Label Dimension 6.61" (168 mm) x 0.62" (15.8 mm), 15/sheet, pre-perforated US Letter
    {
      id: 'ax101533-12port',
      partNo: 'AX101533–41',
      name: 'BIX / GigaBIX Dual-Row 4-Pair (12 Cables)',
      category: 'bix',
      description: '6.61" × 0.62" (168 × 15.8 mm) dual-row strip (6 top + 6 bottom = 12×4-pair cables) with pair ticks (15/sheet)',
      marginNote: 'Pre-perforated BIX strips · 0 mm butt-cut pitch (15 × 15.8 mm)',
      sheetSize: 'letter',
      cols: 1,
      rows: 15,
      labelWidthMm: 168.0,
      labelHeightMm: 15.8,
      printHeightMm: 15.8,
      marginLeftMm: 23.95,
      marginTopMm: 21.2,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 12,
      bixDefaultRows: 2,
      bixDefaultTotalPairs: 24,
      bixDefaultGroup: 4,
      bixDefaultInsetMm: 7.8,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101533-4pair',
      partNo: 'AX101533–41',
      name: 'BIX / GigaBIX Single-Row 4-Pair (6 Cables)',
      category: 'bix',
      description: '6.61" × 0.62" (168 × 15.8 mm) single-row strip for 6×4-pair cables on 25-pair BIX1A4 (15/sheet)',
      marginNote: 'Pre-perforated BIX strips · 0 mm butt-cut pitch (15 × 15.8 mm)',
      sheetSize: 'letter',
      cols: 1,
      rows: 15,
      labelWidthMm: 168.0,
      labelHeightMm: 15.8,
      printHeightMm: 15.8,
      marginLeftMm: 23.95,
      marginTopMm: 21.2,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 6,
      bixDefaultRows: 1,
      bixDefaultTotalPairs: 25,
      bixDefaultGroup: 4,
      bixDefaultInsetMm: 4.6,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101533',
      partNo: 'AX101533–41',
      name: 'BIX / GigaBIX 5-Pair Strip (5 Groups)',
      category: 'bix',
      description: '6.61" × 0.62" (168 × 15.8 mm) strip for 5×5-pair groups on 25-pair BIX1A — 9 TIA-606 colors (15/sheet)',
      marginNote: 'Pre-perforated BIX strips · 0 mm butt-cut pitch (15 × 15.8 mm)',
      sheetSize: 'letter',
      cols: 1,
      rows: 15,
      labelWidthMm: 168.0,
      labelHeightMm: 15.8,
      printHeightMm: 15.8,
      marginLeftMm: 23.95,
      marginTopMm: 21.2,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 5,
      bixDefaultRows: 1,
      bixDefaultTotalPairs: 25,
      bixDefaultGroup: 5,
      bixDefaultInsetMm: 4.6,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101533-single',
      partNo: 'AX101533–41',
      name: 'BIX / GigaBIX Block Strip (Full Strip)',
      category: 'bix',
      description: '6.61" × 0.62" (168 × 15.8 mm) continuous 25-pair BIX banner strip with pair tick marks (15/sheet)',
      marginNote: 'Pre-perforated BIX strips · 0 mm butt-cut pitch (15 × 15.8 mm)',
      sheetSize: 'letter',
      cols: 1,
      rows: 15,
      labelWidthMm: 168.0,
      labelHeightMm: 15.8,
      printHeightMm: 15.8,
      marginLeftMm: 23.95,
      marginTopMm: 21.2,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 1,
      bixDefaultRows: 1,
      bixDefaultTotalPairs: 25,
      bixDefaultGroup: 25,
      bixDefaultInsetMm: 4.6,
      stockColor: '#FFFFFF',
    },

    // --- EQUIPMENT & FACEPLATE LABELS ---
    {
      id: 'ax101552',
      partNo: 'AX101552',
      name: 'Faceplate Outlet Strip 46 × 11 mm',
      category: 'equipment',
      description: '1.81" × 0.43" standard faceplate & outlet ID strip (80/sheet)',
      marginNote: '4 × 20 matrix · 3.2 mm X / 1.6 mm Y gaps',
      sheetSize: 'letter',
      cols: 4,
      rows: 20,
      labelWidthMm: 46.0,
      labelHeightMm: 11.0,
      printHeightMm: 11.0,
      marginLeftMm: 11.15,
      marginTopMm: 14.5,
      gapXMm: 3.2,
      gapYMm: 1.6,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107711',
      partNo: 'AX107711',
      name: 'Faceplate Narrow Strip 48 × 9 mm',
      category: 'equipment',
      description: '1.89" × 0.35" faceplate & narrow cabinet/equipment slot label (96/sheet)',
      marginNote: '4 × 24 matrix · 2.5 mm X / 1.5 mm Y gaps',
      sheetSize: 'letter',
      cols: 4,
      rows: 24,
      labelWidthMm: 48.0,
      labelHeightMm: 9.0,
      printHeightMm: 9.0,
      marginLeftMm: 8.2,
      marginTopMm: 14.45,
      gapXMm: 2.5,
      gapYMm: 1.5,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107712',
      partNo: 'AX107712',
      name: 'Compact Outlet / Cabinet 24 × 12 mm',
      category: 'equipment',
      description: '0.94" × 0.47" compact outlet, module & cabinet label (144/sheet per Belden PB00175)',
      marginNote: '8 × 18 matrix (144/sheet) · 1.5 mm X / 2.0 mm Y gaps',
      sheetSize: 'letter',
      cols: 8,
      rows: 18,
      labelWidthMm: 24.0,
      labelHeightMm: 12.0,
      printHeightMm: 12.0,
      marginLeftMm: 6.7,
      marginTopMm: 14.7,
      gapXMm: 1.5,
      gapYMm: 2.0,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101821',
      partNo: 'AX101821',
      name: 'MediaFlex / Rack Device 52 × 19 mm',
      category: 'equipment',
      description: '2.04" × 0.74" MediaFlex outlet & rack equipment asset ID label (30/sheet)',
      marginNote: '3 × 10 matrix · 6.35 mm X / 3.2 mm Y gaps',
      sheetSize: 'letter',
      cols: 3,
      rows: 10,
      labelWidthMm: 52.0,
      labelHeightMm: 19.0,
      printHeightMm: 19.0,
      marginLeftMm: 23.6,
      marginTopMm: 19.05,
      gapXMm: 6.35,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107713',
      partNo: 'AX107713',
      name: 'Large Cabinet / Equipment 55 × 22 mm',
      category: 'equipment',
      description: '2.16" × 0.87" (55 × 22 mm) multi-line cabinet & enclosure label (30/sheet per Belden PB00175)',
      marginNote: '3 × 10 matrix · 6.35 mm X / 3.2 mm Y gaps',
      sheetSize: 'letter',
      cols: 3,
      rows: 10,
      labelWidthMm: 55.0,
      labelHeightMm: 22.0,
      printHeightMm: 22.0,
      marginLeftMm: 19.1,
      marginTopMm: 15.3,
      gapXMm: 6.35,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax103275',
      partNo: 'AX103275',
      name: 'UHD Patch Panel / Full Rack Strip (16/sheet)',
      category: 'equipment',
      description: '8.53" × 0.30" (216.6 × 7.5 mm) UHD panel & rack strip on US Letter Landscape (16/sheet per PD534296)',
      marginNote: 'Landscape Letter (8.53" > 8.5" width) · 3.0 mm row gap',
      sheetSize: 'letter_landscape',
      cols: 1,
      rows: 16,
      labelWidthMm: 216.6,
      labelHeightMm: 7.5,
      printHeightMm: 7.5,
      marginLeftMm: 31.4,
      marginTopMm: 25.45,
      gapXMm: 0,
      gapYMm: 3.0,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax101553',
      partNo: 'AX101553',
      name: 'Micro Port / Module Label 12 × 6 mm',
      category: 'equipment',
      description: '0.47" × 0.24" individual high-density workstation module label (450/sheet)',
      marginNote: '15 × 30 matrix · 1.5 mm X / 2.0 mm Y gaps',
      sheetSize: 'letter',
      cols: 15,
      rows: 30,
      labelWidthMm: 12.0,
      labelHeightMm: 6.0,
      printHeightMm: 6.0,
      marginLeftMm: 7.45,
      marginTopMm: 20.7,
      gapXMm: 1.5,
      gapYMm: 2.0,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
  ];

  // Standard Adobe AFM glyph widths (in 1/1000 em) for ASCII 32..126
  const HELVETICA_WIDTHS = [
    278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
    556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
    1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
    667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
    333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
    556,556,333,500,278,556,500,722,500,500,500,334,260,334,584
  ];

  const HELVETICA_BOLD_WIDTHS = [
    278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,
    556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,
    975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,
    667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,
    333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,
    611,611,389,556,333,611,556,778,556,556,500,389,280,389,584
  ];

  const TIMES_WIDTHS = [
    250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,
    500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,
    921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,
    556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,
    333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,
    500,500,333,389,278,500,500,722,500,500,444,480,200,480,541
  ];

  const TIMES_BOLD_WIDTHS = [
    250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,
    500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,
    930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,
    611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,
    333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,
    556,556,444,389,333,556,500,722,500,500,444,394,220,394,520
  ];

  const FONT_CATALOG = [
    { id: 'sans',         label: 'Helvetica / Arial (Standard)',        group: 'Standard PDF', cssFamily: 'ui-sans-serif, system-ui, -apple-system, Helvetica, Arial, sans-serif', embedded: false },
    { id: 'roboto',       label: 'Roboto (Open-Source Sans)',           group: 'Open-Source',  cssFamily: "'CMRoboto', Roboto, ui-sans-serif, Helvetica, Arial, sans-serif",       embedded: true  },
    { id: 'roboto_cond',  label: 'Roboto Condensed (Narrow — Patch/BIX)', group: 'Open-Source', cssFamily: "'CMRobotoCond', 'Roboto Condensed', ui-sans-serif, Arial, sans-serif", embedded: true },
    { id: 'opensans',     label: 'Open Sans (Open-Source Humanist)',    group: 'Open-Source',  cssFamily: "'CMOpenSans', 'Open Sans', ui-sans-serif, Helvetica, Arial, sans-serif", embedded: true },
    { id: 'dejavu',       label: 'DejaVu Sans (Open-Source Industrial)', group: 'Open-Source', cssFamily: "'CMDejaVuSans', 'DejaVu Sans', ui-sans-serif, Helvetica, sans-serif",  embedded: true  },
    { id: 'jetbrains',    label: 'JetBrains Mono (Open-Source Slashed 0)', group: 'Open-Source', cssFamily: "'CMJetBrainsMono', 'JetBrains Mono', ui-monospace, Consolas, monospace", embedded: true },
    { id: 'mono',         label: 'Courier (Standard Monospace)',        group: 'Standard PDF', cssFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',      embedded: false },
    { id: 'dejavu_serif', label: 'DejaVu Serif (Open-Source Serif)',    group: 'Open-Source',  cssFamily: "'CMDejaVuSerif', 'DejaVu Serif', ui-serif, Georgia, serif",             embedded: true  },
    { id: 'serif',        label: 'Times (Standard Serif)',              group: 'Standard PDF', cssFamily: "ui-serif, Georgia, 'Times New Roman', Times, serif",                    embedded: false },
  ];

  function buildFontFaceCss() {
    if (!EMBEDDED_FONTS || typeof EMBEDDED_FONTS !== 'object') return '';
    const rules = [];
    for (const id of Object.keys(EMBEDDED_FONTS)) {
      const f = EMBEDDED_FONTS[id];
      if (!f || !f.cssName) continue;
      if (f.regular && f.regular.ttfBase64) {
        rules.push(`@font-face{font-family:'${f.cssName}';font-style:normal;font-weight:400;src:url(data:font/ttf;base64,${f.regular.ttfBase64}) format('truetype');}`);
      }
      if (f.bold && f.bold.ttfBase64) {
        rules.push(`@font-face{font-family:'${f.cssName}';font-style:normal;font-weight:700;src:url(data:font/ttf;base64,${f.bold.ttfBase64}) format('truetype');}`);
      }
    }
    return rules.join('\n');
  }

  function getFontSpec(fontFamily, bold) {
    const entry = FONT_CATALOG.find((f) => f.id === fontFamily) || FONT_CATALOG[0];
    if (entry.embedded && EMBEDDED_FONTS && EMBEDDED_FONTS[entry.id]) {
      const data = EMBEDDED_FONTS[entry.id];
      const variant = bold ? data.bold : data.regular;
      return {
        id: entry.id,
        label: entry.label,
        cssFamily: entry.cssFamily,
        isEmbedded: true,
        bold: Boolean(bold),
        pdfFontKey: `${entry.id}:${bold ? 'bold' : 'regular'}`,
        pdfName: `${data.pdfName}${bold ? '-Bold' : ''}`,
        widths: variant.widths,
        capRatio: (variant.capHeight || 718) / 1000,
        variant,
      };
    }
    if (entry.id === 'mono') {
      return {
        id: 'mono',
        label: entry.label,
        cssFamily: entry.cssFamily,
        isEmbedded: false,
        bold: Boolean(bold),
        pdfFontKey: bold ? 'Courier-Bold' : 'Courier',
        pdfName: bold ? 'Courier-Bold' : 'Courier',
        widths: null,
        monoWidth: 600,
        capRatio: 0.62,
        variant: null,
      };
    }
    if (entry.id === 'serif') {
      return {
        id: 'serif',
        label: entry.label,
        cssFamily: entry.cssFamily,
        isEmbedded: false,
        bold: Boolean(bold),
        pdfFontKey: bold ? 'Times-Bold' : 'Times-Roman',
        pdfName: bold ? 'Times-Bold' : 'Times-Roman',
        widths: bold ? TIMES_BOLD_WIDTHS : TIMES_WIDTHS,
        capRatio: 0.68,
        variant: null,
      };
    }
    return {
      id: 'sans',
      label: entry.label,
      cssFamily: entry.cssFamily,
      isEmbedded: false,
      bold: Boolean(bold),
      pdfFontKey: bold ? 'Helvetica-Bold' : 'Helvetica',
      pdfName: bold ? 'Helvetica-Bold' : 'Helvetica',
      widths: bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS,
      capRatio: 0.718,
      variant: null,
    };
  }

  function sanitizePdfText(str) {
    if (!str) return '';
    return String(str)
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u00D7/g, 'x')
      .replace(/[^\x20-\x7E]/g, '?');
  }

  function escapePdfString(str) {
    return sanitizePdfText(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function resolveWidthTable(fontKey) {
    if (!fontKey) return { widths: HELVETICA_WIDTHS };
    if (typeof fontKey === 'object') {
      if (fontKey.monoWidth) return { monoWidth: fontKey.monoWidth };
      if (fontKey.widths) return { widths: fontKey.widths };
    }
    if (fontKey === 'Courier' || fontKey === 'Courier-Bold') return { monoWidth: 600 };
    if (fontKey === 'Times-Roman') return { widths: TIMES_WIDTHS };
    if (fontKey === 'Times-Bold') return { widths: TIMES_BOLD_WIDTHS };
    if (fontKey === 'Helvetica-Bold') return { widths: HELVETICA_BOLD_WIDTHS };
    if (fontKey === 'Helvetica') return { widths: HELVETICA_WIDTHS };
    if (typeof fontKey === 'string' && fontKey.includes(':')) {
      const [id, weight] = fontKey.split(':');
      const spec = getFontSpec(id, weight === 'bold');
      if (spec.monoWidth) return { monoWidth: spec.monoWidth };
      if (spec.widths) return { widths: spec.widths };
    }
    return { widths: HELVETICA_WIDTHS };
  }

  function measureTextWidthPt(text, fontKey, fontSizePt) {
    const clean = sanitizePdfText(text);
    if (!clean) return 0;
    const resolved = resolveWidthTable(fontKey);
    if (resolved.monoWidth) {
      return clean.length * (resolved.monoWidth / 1000) * fontSizePt;
    }
    const table = resolved.widths || HELVETICA_WIDTHS;
    let units = 0;
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      if (code >= 32 && code <= 126) {
        units += table[code - 32];
      } else {
        units += 556;
      }
    }
    return (units / 1000) * fontSizePt;
  }

  function getPdfFontKey(fontFamily, bold) {
    return getFontSpec(fontFamily, bold).pdfFontKey;
  }

  /**
   * Compute optimal font size (pt) so all lines fit cleanly inside boxW_pt × boxH_pt
   */
  function computeFitFontSizePt(lines, fontKey, boxWPt, boxHPt, options) {
    const padX = Math.min(boxWPt * 0.08, 3.0);
    const padY = Math.min(boxHPt * 0.10, 2.5);
    const availW = Math.max(boxWPt - padX * 2, 4);
    const availH = Math.max(boxHPt - padY * 2, 4);
    const nonEmpty = lines.filter((l) => l && l.trim().length > 0);
    if (nonEmpty.length === 0) return 8;

    const lineSpacing = 1.18;
    const minPt = 3.5;
    const maxPt = options && options.maxFontSizePt ? Math.max(minPt, Math.min(28, Number(options.maxFontSizePt))) : 18;

    if (options && !options.autoFit && options.fontSizePt) {
      return Math.max(minPt, Math.min(28, Number(options.fontSizePt)));
    }

    // Height-constrained max size
    const n = nonEmpty.length;
    const heightFactor = (n - 1) * lineSpacing + 0.85;
    let size = Math.min(maxPt, availH / heightFactor);

    // Width-constrained max size across all lines
    for (const line of nonEmpty) {
      const wAt10 = measureTextWidthPt(line, fontKey, 10);
      if (wAt10 > 0) {
        const maxForLine = (availW / wAt10) * 10;
        if (maxForLine < size) size = maxForLine;
      }
    }
    return Math.max(minPt, Math.floor(size * 10) / 10);
  }

  /**
   * Build printable lines for a single label item according to template type & wrap settings
   */
  function getLinesForItem(item, template, style) {
    const rawLines = [];
    if (item.line1 && item.line1.trim() !== '') rawLines.push(item.line1.trim());
    if (item.line2 && item.line2.trim() !== '') rawLines.push(item.line2.trim());
    if (rawLines.length === 0) return [];

    // Self-laminating cable wraps can repeat the ID across the print zone for 360-degree legibility
    if (template.category === 'wrap') {
      const repeatMode = (style && style.wrapRepeat) || 'auto';
      if (repeatMode === '1') return rawLines;
      let repeats = 1;
      if (repeatMode === '2') repeats = 2;
      else if (repeatMode === '3') repeats = 3;
      else if (repeatMode === 'auto') {
        const printH = template.printHeightMm || template.labelHeightMm;
        if (rawLines.length === 1) {
          repeats = printH >= 18 ? 3 : printH >= 11 ? 2 : 1;
        } else {
          repeats = printH >= 18 ? 2 : 1;
        }
      }
      const out = [];
      for (let r = 0; r < repeats; r++) {
        for (const l of rawLines) out.push(l);
      }
      return out;
    }

    return rawLines;
  }

  /**
   * Validate a template fits within its sheet bounds
   */
  function validateTemplate(tpl) {
    const sheet = SHEET_SIZES[tpl.sheetSize] || SHEET_SIZES.letter;
    const totalW = tpl.marginLeftMm + tpl.cols * tpl.labelWidthMm + Math.max(0, tpl.cols - 1) * tpl.gapXMm;
    const totalH = tpl.marginTopMm + tpl.rows * tpl.labelHeightMm + Math.max(0, tpl.rows - 1) * tpl.gapYMm;
    const errors = [];
    if (tpl.cols < 1 || tpl.rows < 1) errors.push('Rows and columns must be at least 1.');
    if (tpl.labelWidthMm <= 0 || tpl.labelHeightMm <= 0) errors.push('Label width and height must be positive.');
    if (totalW > sheet.widthMm + 0.5) {
      errors.push(`Horizontal layout (${totalW.toFixed(1)} mm) exceeds sheet width (${sheet.widthMm.toFixed(1)} mm).`);
    }
    if (totalH > sheet.heightMm + 0.5) {
      errors.push(`Vertical layout (${totalH.toFixed(1)} mm) exceeds sheet height (${sheet.heightMm.toFixed(1)} mm).`);
    }
    if (tpl.printHeightMm > tpl.labelHeightMm + 0.01) {
      errors.push('Print height cannot exceed total label height.');
    }
    return { valid: errors.length === 0, errors, totalW, totalH, sheet };
  }

  /**
   * Expand logical rows into printable label entries respecting per-row Qty
   */
  function expandRows(rows) {
    const expanded = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.isBreak) continue;
      const line1 = row.line1 != null ? String(row.line1) : '';
      const line2 = row.line2 != null ? String(row.line2) : '';
      const isBlankPort = Boolean(row.isBlank && !line1.trim() && !line2.trim());
      if (!line1.trim() && !line2.trim() && !isBlankPort) continue;
      const qty = Math.max(1, Math.min(999, parseInt(row.qty, 10) || 1));
      for (let q = 0; q < qty; q++) {
        expanded.push({
          sourceIndex: i,
          copyIndex: q + 1,
          copyTotal: qty,
          line1,
          line2,
          isBlank: isBlankPort,
        });
      }
    }
    return expanded;
  }

  /**
   * Paginate expanded items onto physical sheets of label slots.
   * For multi-port strips (Patch Panels & BIX Blocks with portsPerStrip > 1),
   * consecutive items pack into port cells on each physical strip label.
   * Strip-break rows ({ isBreak: true }) flush any partial strip so the next sequence
   * starts cleanly at Port 1 of a new strip (or Row+1 Col 1 on multi-column single-label sheets).
   * Blank-port rows ({ isBlank: true }) reserve empty port cells / slots without printing text.
   */
  function buildSheetPages(template, rows, startSlotOneBased) {
    const cols = Math.max(1, template.cols);
    const rowsPerSheet = Math.max(1, template.rows);
    const labelsPerSheet = cols * rowsPerSheet;
    const portsPerStrip = Math.max(1, parseInt(template.portsPerStrip, 10) || 1);
    const skipSlots = Math.max(0, Math.min(labelsPerSheet - 1, (parseInt(startSlotOneBased, 10) || 1) - 1));

    const stream = [];
    let currentPorts = [];
    let totalItems = 0;
    let totalPhysicalLabels = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;

      if (row.isBreak) {
        if (portsPerStrip > 1) {
          if (currentPorts.length > 0) {
            const allBlank = currentPorts.every((p) => p.isBlank);
            stream.push({ ports: currentPorts, allBlank });
            if (!allBlank) totalPhysicalLabels++;
            currentPorts = [];
          }
        } else if (cols > 1) {
          stream.push({ isRowBreak: true });
        }
        continue;
      }

      const line1 = row.line1 != null ? String(row.line1) : '';
      const line2 = row.line2 != null ? String(row.line2) : '';
      const isBlankPort = Boolean(row.isBlank && !line1.trim() && !line2.trim());
      if (!line1.trim() && !line2.trim() && !isBlankPort) continue;
      const qty = Math.max(1, Math.min(999, parseInt(row.qty, 10) || 1));

      for (let q = 0; q < qty; q++) {
        const item = {
          sourceIndex: i,
          copyIndex: q + 1,
          copyTotal: qty,
          line1,
          line2,
          isBlank: isBlankPort,
        };
        if (!isBlankPort) totalItems++;
        if (portsPerStrip === 1) {
          stream.push({ ports: [item], allBlank: isBlankPort });
          if (!isBlankPort) totalPhysicalLabels++;
        } else {
          currentPorts.push(item);
          if (currentPorts.length === portsPerStrip) {
            const allBlank = currentPorts.every((p) => p.isBlank);
            stream.push({ ports: currentPorts, allBlank });
            if (!allBlank) totalPhysicalLabels++;
            currentPorts = [];
          }
        }
      }
    }

    if (currentPorts.length > 0) {
      const allBlank = currentPorts.every((p) => p.isBlank);
      stream.push({ ports: currentPorts, allBlank });
      if (!allBlank) totalPhysicalLabels++;
    }

    // Place stream into global slot positions respecting startSlot and row breaks
    const slotMap = new Map();
    let cursor = skipSlots;
    let maxUsedSlot = skipSlots - 1;

    for (const entry of stream) {
      if (entry.isRowBreak) {
        const colOffset = (cursor % labelsPerSheet) % cols;
        if (colOffset !== 0) {
          cursor += cols - colOffset;
        }
      } else {
        slotMap.set(cursor, entry);
        maxUsedSlot = cursor;
        cursor++;
      }
    }

    const totalPages = Math.max(1, Math.ceil((maxUsedSlot + 1) / labelsPerSheet));
    const pages = [];
    const rowPlacements = Array.from({ length: rows.length }, () => []);

    for (let p = 0; p < totalPages; p++) {
      const slots = [];
      for (let r = 0; r < rowsPerSheet; r++) {
        for (let c = 0; c < cols; c++) {
          const slotIndex = r * cols + c; // 0-based on this page
          const globalIdx = p * labelsPerSheet + slotIndex;
          const xMm = template.marginLeftMm + c * (template.labelWidthMm + template.gapXMm);
          const yMm = template.marginTopMm + r * (template.labelHeightMm + template.gapYMm);

          let status = 'empty';
          let content = null;
          if (p === 0 && slotIndex < skipSlots) {
            status = 'skipped';
          } else if (slotMap.has(globalIdx)) {
            content = slotMap.get(globalIdx);
            status = content.allBlank ? 'empty' : 'filled';
            for (let pIdx = 0; pIdx < content.ports.length; pIdx++) {
              const srcIdx = content.ports[pIdx].sourceIndex;
              if (srcIdx >= 0 && srcIdx < rowPlacements.length) {
                rowPlacements[srcIdx].push({
                  page: p + 1,
                  slot: slotIndex + 1,
                  row: r + 1,
                  col: c + 1,
                  port: pIdx + 1,
                });
              }
            }
          }

          slots.push({
            slotNumber: slotIndex + 1,
            row: r,
            col: c,
            xMm,
            yMm,
            wMm: template.labelWidthMm,
            hMm: template.labelHeightMm,
            printHMm: template.printHeightMm || template.labelHeightMm,
            status,
            content,
          });
        }
      }
      pages.push({ pageNumber: p + 1, slots });
    }

    return {
      pages,
      totalPages,
      labelsPerSheet,
      portsPerStrip,
      totalItems,
      totalPhysicalLabels,
      skipSlots,
      rowPlacements,
    };
  }

  /**
   * Generate sequential cable IDs (numeric or alphabetic)
   */
  function generateSequence(config) {
    const prefix = config.prefix || '';
    const suffix = config.suffix || '';
    const line2 = config.line2 || '';
    const mode = config.mode === 'alpha' ? 'alpha' : 'numeric';
    const qty = Math.max(1, Math.min(99, parseInt(config.qty, 10) || 1));
    const count = Math.max(1, Math.min(2000, parseInt(config.count, 10) || 24));
    const step = Math.max(1, parseInt(config.step, 10) || 1);
    const pad = Math.max(0, Math.min(8, parseInt(config.pad, 10) || 0));

    const results = [];
    if (mode === 'numeric') {
      const start = parseInt(config.start, 10);
      const startNum = isNaN(start) ? 1 : start;
      for (let i = 0; i < count; i++) {
        const val = startNum + i * step;
        const formatted = pad > 0 ? String(val).padStart(pad, '0') : String(val);
        results.push({
          line1: `${prefix}${formatted}${suffix}`,
          line2: line2.replace(/\{n\}/gi, formatted),
          qty,
        });
      }
    } else {
      // Alpha sequence: A..Z, AA..ZZ
      const startChar = (config.alphaStart || 'A').toUpperCase().replace(/[^A-Z]/g, '') || 'A';
      let startIdx = 0;
      for (let i = 0; i < startChar.length; i++) {
        startIdx = startIdx * 26 + (startChar.charCodeAt(i) - 64);
      }
      startIdx -= 1; // 0-based
      for (let i = 0; i < count; i++) {
        let n = startIdx + i * step;
        let letters = '';
        do {
          letters = String.fromCharCode(65 + (n % 26)) + letters;
          n = Math.floor(n / 26) - 1;
        } while (n >= 0);
        results.push({
          line1: `${prefix}${letters}${suffix}`,
          line2: line2.replace(/\{n\}/gi, letters),
          qty,
        });
      }
    }
    return results;
  }

  /**
   * Parse pasted Excel / Google Sheets (TSV) or CSV text into rows.
   * By default (keepBlankLines !== false), empty lines/rows are preserved as
   * { line1: '', line2: '', qty, isBlank: true } so patch-panel ports stay aligned.
   */
  function parseSpreadsheetPaste(rawText, defaultQty, options) {
    const qtyDefault = Math.max(1, parseInt(defaultQty, 10) || 1);
    const keepBlankLines = !(options && options.keepBlankLines === false);
    if (!rawText || !rawText.trim()) return [];
    // Strip at most one trailing newline (standard clipboard row terminator from Excel/CSV)
    const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
    const lines = normalized.split('\n');
    const rows = [];

    for (let idx = 0; idx < lines.length; idx++) {
      const rawLine = lines[idx];
      let cols;
      if (rawLine.includes('\t')) {
        cols = rawLine.split('\t').map((c) => c.trim());
      } else if (rawLine.includes(',')) {
        // Basic CSV parser handling quoted fields
        cols = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < rawLine.length; i++) {
          const ch = rawLine[i];
          if (ch === '"') {
            if (inQuotes && rawLine[i + 1] === '"') {
              cur += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === ',' && !inQuotes) {
            cols.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        cols.push(cur.trim());
      } else {
        cols = [rawLine.trim()];
      }

      const line1 = cols[0] || '';
      const line2 = cols.length >= 2 ? (cols[1] || '') : '';
      let qty = qtyDefault;
      if (cols.length >= 3) {
        const parsedQty = parseInt(cols[2], 10);
        if (!isNaN(parsedQty) && parsedQty >= 1 && parsedQty <= 999) {
          qty = parsedQty;
        }
      }

      if (!line1 && !line2) {
        if (keepBlankLines) {
          rows.push({ line1: '', line2: '', qty, isBlank: true });
        }
        continue;
      }

      // Skip obvious header row if exact match on first line
      if (idx === 0 && /^(cable[\s_-]*id|label|line\s*1|id)$/i.test(line1)) {
        continue;
      }

      rows.push({ line1, line2, qty });
    }
    return rows;
  }

  function decodeBase64Bytes(b64) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(b64, 'base64');
    }
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function encodeAscii85(bytes) {
    const out = [];
    let lineLen = 0;
    const pushChunk = (s) => {
      out.push(s);
      lineLen += s.length;
      if (lineLen >= 76) {
        out.push('\n');
        lineLen = 0;
      }
    };
    const len = bytes.length;
    for (let i = 0; i < len; i += 4) {
      const rem = Math.min(4, len - i);
      const b0 = bytes[i] || 0;
      const b1 = rem > 1 ? bytes[i + 1] : 0;
      const b2 = rem > 2 ? bytes[i + 2] : 0;
      const b3 = rem > 3 ? bytes[i + 3] : 0;
      const val = (((b0 << 24) >>> 0) + (b1 << 16) + (b2 << 8) + b3) >>> 0;
      if (rem === 4 && val === 0) {
        pushChunk('z');
      } else {
        let v = val;
        const c4 = v % 85; v = Math.floor(v / 85);
        const c3 = v % 85; v = Math.floor(v / 85);
        const c2 = v % 85; v = Math.floor(v / 85);
        const c1 = v % 85; v = Math.floor(v / 85);
        const c0 = v % 85;
        const chars = String.fromCharCode(c0 + 33, c1 + 33, c2 + 33, c3 + 33, c4 + 33);
        pushChunk(rem === 4 ? chars : chars.slice(0, rem + 1));
      }
    }
    out.push('~>');
    return out.join('');
  }

  /**
   * Low-level pure-JS PDF 1.4 Document Builder with byte-accurate xref table
   * and optional embedded open-source TrueType (/FontFile2) font support.
   */
  function createPdfDocument(pageWidthPt, pageHeightPt, pageStreams, embeddedFontSpec, embeddedImages) {
    const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
    const byteLen = (str) => (encoder ? encoder.encode(str).length : Buffer.byteLength(str, 'utf8'));

    const objects = [];
    const addObj = (body) => {
      objects.push(body);
      return objects.length; // 1-based object number
    };

    // Reserve IDs: 1 = Catalog, 2 = Pages, 3..8 = Base-14 Fonts (+ optional /F7 TrueType + optional /Im* Images)
    const catalogId = addObj('');
    const pagesId = addObj('');
    const fHelvId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const fHelvBId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const fCourId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
    const fCourBId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
    const fTimesId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>');
    const fTimesBId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');

    let extraFontEntry = '';
    if (embeddedFontSpec && embeddedFontSpec.isEmbedded && embeddedFontSpec.variant) {
      const v = embeddedFontSpec.variant;
      const baseFont = `CBLMRK+${embeddedFontSpec.pdfName}`;
      const rawBytes = decodeBase64Bytes(v.ttfBase64);
      const a85 = encodeAscii85(rawBytes);
      const ffId = addObj(
        `<< /Length ${byteLen(a85)} /Length1 ${v.rawLen} /Filter /ASCII85Decode >>\nstream\n${a85}\nendstream`
      );
      const fdId = addObj(
        `<< /Type /FontDescriptor /FontName /${baseFont} /Flags ${v.flags} /FontBBox [${v.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${v.ascent} /Descent ${v.descent} /CapHeight ${v.capHeight} /StemV ${v.stemV} /FontFile2 ${ffId} 0 R >>`
      );
      const ttFontId = addObj(
        `<< /Type /Font /Subtype /TrueType /BaseFont /${baseFont} /FirstChar 32 /LastChar 126 /Widths [${v.widths.join(' ')}] /Encoding /WinAnsiEncoding /FontDescriptor ${fdId} 0 R >>`
      );
      extraFontEntry = ` /F7 ${ttFontId} 0 R`;
    }

    let xObjDict = '';
    if (Array.isArray(embeddedImages) && embeddedImages.length > 0) {
      const xEntries = [];
      for (const img of embeddedImages) {
        if (!img || !img.jpegBase64 || !img.width || !img.height) continue;
        const imgBytes = decodeBase64Bytes(img.jpegBase64);
        const a85 = encodeAscii85(imgBytes);
        const imgId = addObj(
          `<< /Type /XObject /Subtype /Image /Width ${Math.round(img.width)} /Height ${Math.round(img.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCII85Decode /DCTDecode] /Length ${byteLen(a85)} >>\nstream\n${a85}\nendstream`
        );
        xEntries.push(`/${img.name || 'Im1'} ${imgId} 0 R`);
      }
      if (xEntries.length > 0) {
        xObjDict = ` /XObject << ${xEntries.join(' ')} >>`;
      }
    }

    const fontDict = `/Font << /F1 ${fHelvId} 0 R /F2 ${fHelvBId} 0 R /F3 ${fCourId} 0 R /F4 ${fCourBId} 0 R /F5 ${fTimesId} 0 R /F6 ${fTimesBId} 0 R${extraFontEntry} >>`;
    const pageIds = [];

    for (const stream of pageStreams) {
      const len = byteLen(stream);
      const contentId = addObj(`<< /Length ${len} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(3)} ${pageHeightPt.toFixed(3)}] /Resources << ${fontDict}${xObjDict} >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    // Pure ASCII header avoids any UTF-8 multi-byte drift if serialized as string
    let pdf = '%PDF-1.4\n%CableMark-1to1-Vector\n';

    const offsets = [0]; // object 0
    let currentOffset = byteLen(pdf);

    for (let i = 0; i < objects.length; i++) {
      offsets.push(currentOffset);
      const chunk = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      pdf += chunk;
      currentOffset += byteLen(chunk);
    }

    const xrefOffset = currentOffset;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }

    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\n`;
    pdf += `startxref\n${xrefOffset}\n%%EOF\n`;

    return pdf;
  }

  function fontResourceForKey(fontKey) {
    if (typeof fontKey === 'string' && fontKey.includes(':')) return '/F7';
    switch (fontKey) {
      case 'Helvetica-Bold': return '/F2';
      case 'Courier':        return '/F3';
      case 'Courier-Bold':   return '/F4';
      case 'Times-Roman':    return '/F5';
      case 'Times-Bold':     return '/F6';
      default:               return '/F1';
    }
  }

  const DEFAULT_BIX_CONFIG = {
    rowsPerStrip: 2,      // 2 = Dual Row (Upper + Lower Wafer, e.g. 6 top + 6 bottom = 12 cables), 1 = Single Row
    totalPairs: 24,       // 24 = 6×4-pair centered (GigaBIX / 12-cable strip), 25 = 25-pair BIX1A/1A4 (+1 spare pr)
    groupPairs: 4,        // 1, 2, 3, 4, 5, or full strip
    tickPosition: 'both', // 'off' | 'top' | 'bottom' | 'both' | 'full'
    showPairTicks: true,
    showPairNumbers: false,
    showGroupDividers: false,
    insetLeftMm: 7.8,
    insetRightMm: 7.8,
    rightLogoMode: 'off',       // 'off' | 'brand' | 'custom'
    rightLogoRotate: 0,         // 0 | 90 | -90
    rightLogoDataUrl: '',       // original PNG/SVG/JPG data URL for live preview
    rightLogoJpegBase64: '',    // RGB JPEG base64 for 1:1 PDF Image XObject
    rightLogoWidth: 0,
    rightLogoHeight: 0,
    rightLogoName: '',
  };

  /**
   * Compute exact physical pair-aligned geometry for Belden BIX / GigaBIX designation strips.
   * Supports both Dual-Row (Upper + Lower wafer, e.g. 12×4-pair cables per strip) and Single-Row layouts,
   * with independent Left and Right end gaps (insetLeftMm / insetRightMm) and optional right-gap logo.
   * Shared single source of truth for live SVG preview, magnified inspector, and 1:1 vector PDF.
   */
  function computeBixGeometry(template, bixOpts) {
    if (!template || template.category !== 'bix') return null;
    const optsIn = bixOpts || {};
    const raw = Object.assign({}, DEFAULT_BIX_CONFIG, optsIn);
    const rowsPerStrip = raw.rowsPerStrip === 2 ? 2 : 1;
    const totalPairs = raw.totalPairs === 24 ? 24 : 25;
    let groupPairs = parseInt(raw.groupPairs, 10);
    if (![1, 2, 3, 4, 5, 24, 25].includes(groupPairs)) {
      groupPairs = template.bixDefaultGroup || 4;
    }
    if (groupPairs >= totalPairs) groupPairs = totalPairs;

    const colsPerRow = Math.max(1, Math.floor(totalPairs / groupPairs));
    const cellCount = colsPerRow * rowsPerStrip;
    const wMm = Number(template.labelWidthMm) || 168.0;
    const hMm = Number(template.printHeightMm || template.labelHeightMm) || 16.0;
    const stdInset = wMm >= 160 ? Math.max(0, Math.round(((wMm - totalPairs * 6.35) / 2) * 10) / 10) : 0;

    // Resolve Left & Right gaps independently, honoring legacy single `insetMm` if provided
    const hasExplicitLeft = Object.prototype.hasOwnProperty.call(optsIn, 'insetLeftMm');
    const hasExplicitRight = Object.prototype.hasOwnProperty.call(optsIn, 'insetRightMm');
    const hasExplicitLegacy = Object.prototype.hasOwnProperty.call(optsIn, 'insetMm');

    const pickInset = (explicitSide, explicitSideVal, defaultVal) => {
      if (explicitSide) {
        return explicitSideVal != null && !isNaN(Number(explicitSideVal)) ? Number(explicitSideVal) : stdInset;
      }
      if (hasExplicitLegacy) {
        return optsIn.insetMm != null && !isNaN(Number(optsIn.insetMm)) ? Number(optsIn.insetMm) : stdInset;
      }
      return defaultVal != null && !isNaN(Number(defaultVal)) ? Number(defaultVal) : stdInset;
    };

    const maxLeft = Math.max(0, wMm - 20);
    const insetLeftMm = Math.max(0, Math.min(maxLeft, pickInset(hasExplicitLeft, optsIn.insetLeftMm, DEFAULT_BIX_CONFIG.insetLeftMm)));
    const maxRight = Math.max(0, wMm - 20 - insetLeftMm);
    const insetRightMm = Math.max(0, Math.min(maxRight, pickInset(hasExplicitRight, optsIn.insetRightMm, DEFAULT_BIX_CONFIG.insetRightMm)));
    const pairSpanMm = Math.max(10, wMm - insetLeftMm - insetRightMm);
    const pairPitchMm = pairSpanMm / totalPairs;

    const validPos = ['off', 'top', 'bottom', 'both', 'full'];
    const tickPosition = validPos.includes(raw.tickPosition) ? raw.tickPosition : 'both';
    const showPairTicks = raw.showPairTicks !== false;
    const showPairNumbers = Boolean(raw.showPairNumbers);
    const showGroupDividers = Boolean(raw.showGroupDividers);

    const rightLogoMode = ['brand', 'custom'].includes(raw.rightLogoMode) ? raw.rightLogoMode : 'off';
    const rightLogoRotate = raw.rightLogoRotate === 90 ? 90 : (raw.rightLogoRotate === -90 ? -90 : 0);
    const rightLogoDataUrl = typeof raw.rightLogoDataUrl === 'string' ? raw.rightLogoDataUrl : '';
    const rightLogoJpegBase64 = typeof raw.rightLogoJpegBase64 === 'string' ? raw.rightLogoJpegBase64 : '';
    const rightLogoWidth = Math.max(0, parseInt(raw.rightLogoWidth, 10) || 0);
    const rightLogoHeight = Math.max(0, parseInt(raw.rightLogoHeight, 10) || 0);
    const rightLogoName = typeof raw.rightLogoName === 'string' ? raw.rightLogoName : '';

    const logoPadX = Math.min(1.1, insetRightMm * 0.11);
    const logoPadY = Math.min(1.1, hMm * 0.10);
    const rightGapBox = insetRightMm >= 2.5 ? {
      gapXMm: insetLeftMm + pairSpanMm,
      gapWMm: insetRightMm,
      xMm: insetLeftMm + pairSpanMm + logoPadX,
      yMm: logoPadY,
      wMm: Math.max(1.0, insetRightMm - logoPadX * 2),
      hMm: Math.max(1.0, hMm - logoPadY * 2),
      cxMm: insetLeftMm + pairSpanMm + insetRightMm / 2,
      cyMm: hMm / 2,
    } : null;

    const majorStep = (groupPairs === 1 || groupPairs >= totalPairs)
      ? (totalPairs === 25 ? 5 : 4)
      : groupPairs;

    const minorTickMm = rowsPerStrip === 2 ? Math.min(1.45, hMm * 0.095) : Math.min(1.8, hMm * 0.14);
    const majorTickMm = rowsPerStrip === 2 ? Math.min(2.45, hMm * 0.155) : Math.min(3.1, hMm * 0.22);
    const numBandMm = rowsPerStrip === 2
      ? (showPairNumbers ? Math.min(3.0, hMm * 0.19) : majorTickMm + 0.15)
      : (showPairNumbers ? Math.min(4.0, hMm * 0.26) : majorTickMm + 0.3);

    const centerLineYMm = rowsPerStrip === 2 ? hMm / 2 : null;
    const drawTopTicks = tickPosition === 'top' || tickPosition === 'both' || tickPosition === 'full';
    const drawBotTicks = tickPosition === 'bottom' || tickPosition === 'both' || tickPosition === 'full';

    let topPadMm = 0.4;
    let botPadMm = 0.4;
    if (tickPosition === 'top') {
      topPadMm = numBandMm;
    } else if (tickPosition === 'bottom') {
      botPadMm = numBandMm;
    } else if (tickPosition === 'both') {
      topPadMm = numBandMm;
      botPadMm = numBandMm;
    } else if (tickPosition === 'full') {
      topPadMm = showPairNumbers ? numBandMm : (showPairTicks ? minorTickMm + 0.35 : 0.5);
      botPadMm = showPairNumbers ? numBandMm : (showPairTicks ? minorTickMm + 0.35 : 0.5);
    }

    const rowBands = rowsPerStrip === 2
      ? [
          { yMm: drawTopTicks ? topPadMm : 0.5, hMm: Math.max(2.6, (hMm / 2) - (drawTopTicks ? topPadMm : 0.5) - 0.35) },
          { yMm: (hMm / 2) + 0.35, hMm: Math.max(2.6, (hMm / 2) - (drawBotTicks ? botPadMm : 0.5) - 0.35) },
        ]
      : [
          { yMm: topPadMm, hMm: Math.max(4.0, hMm - topPadMm - botPadMm) },
        ];

    const cells = [];
    for (let r = 0; r < rowsPerStrip; r++) {
      for (let c = 0; c < colsPerRow; c++) {
        const startPair = c * groupPairs + 1;
        const endPair = Math.min(totalPairs, (c + 1) * groupPairs);
        cells.push({
          index: r * colsPerRow + c,
          rowIndex: r,
          colIndex: c,
          startPair,
          endPair,
          xMm: insetLeftMm + c * groupPairs * pairPitchMm,
          wMm: groupPairs * pairPitchMm,
          yMm: rowBands[r].yMm,
          hMm: rowBands[r].hMm,
        });
      }
    }

    const ticks = [];
    for (let k = 0; k <= totalPairs; k++) {
      const isOuter = k === 0 || k === totalPairs;
      const isGroupEdge = groupPairs < totalPairs && k <= colsPerRow * groupPairs && k % groupPairs === 0;
      const isMajor = isOuter || isGroupEdge || (k % majorStep === 0);
      ticks.push({
        boundary: k,
        xMm: insetLeftMm + k * pairPitchMm,
        isMajor,
        isGroupEdge,
        isOuter,
      });
    }

    const pairCenters = [];
    for (let p = 1; p <= totalPairs; p++) {
      pairCenters.push({
        pairNumber: p,
        xMm: insetLeftMm + (p - 0.5) * pairPitchMm,
      });
    }

    return {
      rowsPerStrip,
      colsPerRow,
      totalPairs,
      groupPairs,
      cellCount,
      sparePairs: totalPairs - colsPerRow * groupPairs,
      insetLeftMm,
      insetRightMm,
      insetMm: insetLeftMm,
      stdInsetMm: stdInset,
      pairSpanMm,
      pairPitchMm,
      tickPosition,
      showPairTicks,
      showPairNumbers,
      showGroupDividers,
      rightLogoMode,
      rightLogoRotate,
      rightLogoDataUrl,
      rightLogoJpegBase64,
      rightLogoWidth,
      rightLogoHeight,
      rightLogoName,
      rightGapBox,
      centerLineYMm,
      majorStep,
      minorTickMm,
      majorTickMm,
      cells,
      ticks,
      pairCenters,
      textArea: {
        yOffsetMm: rowBands[0].yMm,
        hMm: rowBands[0].hMm,
      },
    };
  }

  function computeRightLogoPlacement(bixGeo, aspect) {
    if (!bixGeo || !bixGeo.rightGapBox) return null;
    const box = bixGeo.rightGapBox;
    const rot = bixGeo.rightLogoRotate === 90 ? 90 : (bixGeo.rightLogoRotate === -90 ? -90 : 0);
    const asp = aspect > 0 ? aspect : 1;
    let drawWMm;
    let drawHMm;
    if (rot === 90 || rot === -90) {
      drawWMm = Math.min(box.hMm, box.wMm * asp);
      drawHMm = drawWMm / asp;
    } else {
      drawWMm = Math.min(box.wMm, box.hMm * asp);
      drawHMm = drawWMm / asp;
    }
    return {
      cxMm: box.cxMm,
      cyMm: box.cyMm,
      drawWMm,
      drawHMm,
      rotate: rot,
    };
  }

  function pdfRoundedRectPath(x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    if (rad <= 0.001) {
      return `${x.toFixed(3)} ${y.toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)} re`;
    }
    const k = rad * 0.55228475;
    return [
      `${(x + rad).toFixed(3)} ${y.toFixed(3)} m`,
      `${(x + w - rad).toFixed(3)} ${y.toFixed(3)} l`,
      `${(x + w - rad + k).toFixed(3)} ${y.toFixed(3)} ${(x + w).toFixed(3)} ${(y + rad - k).toFixed(3)} ${(x + w).toFixed(3)} ${(y + rad).toFixed(3)} c`,
      `${(x + w).toFixed(3)} ${(y + h - rad).toFixed(3)} l`,
      `${(x + w).toFixed(3)} ${(y + h - rad + k).toFixed(3)} ${(x + w - rad + k).toFixed(3)} ${(y + h).toFixed(3)} ${(x + w - rad).toFixed(3)} ${(y + h).toFixed(3)} c`,
      `${(x + rad).toFixed(3)} ${(y + h).toFixed(3)} l`,
      `${(x + rad - k).toFixed(3)} ${(y + h).toFixed(3)} ${x.toFixed(3)} ${(y + h - rad + k).toFixed(3)} ${x.toFixed(3)} ${(y + h - rad).toFixed(3)} c`,
      `${x.toFixed(3)} ${(y + rad).toFixed(3)} l`,
      `${x.toFixed(3)} ${(y + rad - k).toFixed(3)} ${(x + rad - k).toFixed(3)} ${y.toFixed(3)} ${(x + rad).toFixed(3)} ${y.toFixed(3)} c`,
    ].join(' ');
  }

  function truncateToWidthMm(text, fontKey, fontPt, maxMm) {
    const clean = sanitizePdfText(text || '');
    if (!clean) return '';
    if (measureTextWidthPt(clean, fontKey, fontPt) / MM_TO_PT <= maxMm) return clean;
    let lo = 0;
    let hi = clean.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const cand = clean.slice(0, mid).trimEnd() + '...';
      if (measureTextWidthPt(cand, fontKey, fontPt) / MM_TO_PT <= maxMm) lo = mid;
      else hi = mid - 1;
    }
    return lo > 2 ? clean.slice(0, lo).trimEnd() + '...' : clean.slice(0, 3);
  }

  function getBrandPalette(mode) {
    if (mode === 'mono') {
      return {
        badgeHex: '#111827',   badgeRgb: '0.07 0.07 0.07',
        cableHex: '#94A3B8',   cableRgb: '0.58 0.60 0.64',
        collarHex: '#FFFFFF',  collarRgb: '1.00 1.00 1.00',
        foldHex: '#CBD5E1',    foldRgb: '0.78 0.80 0.84',
        inkHex: '#111827',     inkRgb: '0.07 0.07 0.07',
        accentHex: '#374151',  accentRgb: '0.22 0.24 0.27',
        mutedHex: '#4B5563',   mutedRgb: '0.32 0.34 0.38',
        subHex: '#6B7280',     subRgb: '0.42 0.44 0.48',
        ruleHex: '#CBD5E1',    ruleRgb: '0.78 0.80 0.84',
        pillHex: '#111827',    pillRgb: '0.07 0.07 0.07',
        pillTxtHex: '#FFFFFF', pillTxtRgb: '1.00 1.00 1.00',
      };
    }
    return {
      badgeHex: '#0F172A',   badgeRgb: '0.059 0.090 0.165',
      cableHex: '#FFFFFF',   cableRgb: '1.000 1.000 1.000',
      collarHex: '#F59E0B',  collarRgb: '0.961 0.620 0.043',
      foldHex: '#B45309',    foldRgb: '0.706 0.325 0.035',
      inkHex: '#0F172A',     inkRgb: '0.059 0.090 0.165',
      accentHex: '#D97706',  accentRgb: '0.851 0.467 0.024',
      mutedHex: '#475569',   mutedRgb: '0.278 0.333 0.412',
      subHex: '#64748B',     subRgb: '0.392 0.455 0.545',
      ruleHex: '#CBD5E1',    ruleRgb: '0.796 0.835 0.882',
      pillHex: '#0F172A',    pillRgb: '0.059 0.090 0.165',
      pillTxtHex: '#FBBF24', pillTxtRgb: '0.984 0.749 0.141',
    };
  }

  /**
   * Compute safe top-of-sheet header geometry so the CableMark Studio Pro logo
   * always sits cleanly inside the top margin and never collides with Row 1 labels.
   */
  function computeSheetHeaderMetrics(template, sheet) {
    const mt = Number(template && template.marginTopMm) || 0;
    if (mt < 7.0) return null;

    let topY;
    let bannerH;
    if (mt >= 18.0) {
      bannerH = 9.4;
      topY = Math.min(7.8, Math.max(4.5, (mt - bannerH - 3.6) * 0.5));
    } else if (mt >= 12.0) {
      topY = 3.0;
      bannerH = Math.min(7.8, mt - 4.8);
    } else {
      topY = 1.8;
      bannerH = Math.max(4.2, mt - 2.8);
    }

    const ruleY = topY + bannerH;
    const ml = Number(template && template.marginLeftMm) || 10;
    const leftX = Math.max(8.0, Math.min(ml, 18.0));
    const rightX = sheet.widthMm - leftX;
    const spanW = rightX - leftX;

    const emblemH = Math.min(7.4, bannerH * 0.78);
    const emblemY = topY + (bannerH - 1.3 - emblemH) / 2;
    const brandX = leftX + emblemH + Math.max(1.8, emblemH * 0.30);

    const titlePt = Math.min(11.4, Math.max(8.0, emblemH * 1.48));
    const studioPt = titlePt * 0.70;
    const proPt = titlePt * 0.54;
    const tagPt = Math.min(5.2, Math.max(4.2, titlePt * 0.46));

    const wCable = measureTextWidthPt('Cable', 'Helvetica-Bold', titlePt) / MM_TO_PT;
    const wMark = measureTextWidthPt('Mark', 'Helvetica-Bold', titlePt) / MM_TO_PT;
    const wStudio = measureTextWidthPt('STUDIO', 'Helvetica', studioPt) / MM_TO_PT;
    const wProTxt = measureTextWidthPt('PRO', 'Helvetica-Bold', proPt) / MM_TO_PT;

    const xCable = brandX;
    const xMark = xCable + wCable;
    const xStudio = xMark + wMark + Math.max(1.3, titlePt * 0.14);
    const proPadX = Math.max(1.15, proPt * 0.25);
    const proPillW = wProTxt + proPadX * 2;
    const proPillH = Math.max(2.5, (titlePt * 0.86) / MM_TO_PT);
    const proPillX = xStudio + wStudio + Math.max(1.2, titlePt * 0.13);

    const showTagline = bannerH >= 6.4;
    const titleCapMm = (titlePt * 0.718) / MM_TO_PT;
    const titleBaseY = showTagline
      ? emblemY + emblemH * 0.56
      : emblemY + (emblemH + titleCapMm) / 2;
    const proPillY = titleBaseY - titleCapMm - (proPillH - titleCapMm) / 2;
    const proTxtCapMm = (proPt * 0.718) / MM_TO_PT;
    const proBaseY = proPillY + (proPillH + proTxtCapMm) / 2;
    const tagBaseY = emblemY + emblemH * 0.96;

    const logoEndX = proPillX + proPillW;
    const maxRightW = Math.max(22, rightX - logoEndX - 6.0);
    const metaTopPt = Math.min(7.4, Math.max(6.0, titlePt * 0.67));
    const metaBotPt = Math.min(5.6, Math.max(4.6, titlePt * 0.51));
    const accentRuleEndX = Math.min(rightX, Math.max(logoEndX + 2.0, leftX + 46.0));

    return {
      topY,
      bannerH,
      ruleY,
      leftX,
      rightX,
      spanW,
      emblemH,
      emblemY,
      titlePt,
      studioPt,
      proPt,
      tagPt,
      xCable,
      xMark,
      xStudio,
      proPillX,
      proPillY,
      proPillW,
      proPillH,
      titleBaseY,
      proBaseY,
      tagBaseY,
      showTagline,
      logoEndX,
      maxRightW,
      metaTopPt,
      metaBotPt,
      accentRuleEndX,
    };
  }

  /**
   * Render the geometric CableMark Studio Pro emblem as inline SVG primitives
   * inside a 24x24 unit space scaled cleanly to (x, y, size).
   */
  function buildBrandEmblemSvgGroup(x, y, size, colorMode) {
    const p = getBrandPalette(colorMode);
    const s = size / 24;
    const tx = (u) => (x + u * s).toFixed(3);
    const ty = (v) => (y + v * s).toFixed(3);
    const ts = (d) => (d * s).toFixed(3);

    const collarPts = [
      `${tx(6.8)},${ty(3.4)}`,
      `${tx(14.4)},${ty(3.4)}`,
      `${tx(17.2)},${ty(6.2)}`,
      `${tx(17.2)},${ty(20.6)}`,
      `${tx(6.8)},${ty(20.6)}`,
    ].join(' ');
    const foldPts = [
      `${tx(14.4)},${ty(3.4)}`,
      `${tx(14.4)},${ty(6.2)}`,
      `${tx(17.2)},${ty(6.2)}`,
    ].join(' ');

    return [
      `<rect x="${tx(0)}" y="${ty(0)}" width="${ts(24)}" height="${ts(24)}" rx="${ts(4.6)}" fill="${p.badgeHex}" />`,
      // Twin structured cable tracks + strain-relief boots + connector contact tips
      `<rect x="${tx(2.2)}" y="${ty(7.5)}" width="${ts(19.6)}" height="${ts(2.1)}" rx="${ts(0.85)}" fill="${p.cableHex}" />`,
      `<rect x="${tx(2.2)}" y="${ty(14.4)}" width="${ts(19.6)}" height="${ts(2.1)}" rx="${ts(0.85)}" fill="${p.cableHex}" />`,
      `<rect x="${tx(2.2)}" y="${ty(7.0)}" width="${ts(1.9)}" height="${ts(3.1)}" rx="${ts(0.5)}" fill="${p.cableHex}" />`,
      `<rect x="${tx(2.2)}" y="${ty(13.9)}" width="${ts(1.9)}" height="${ts(3.1)}" rx="${ts(0.5)}" fill="${p.cableHex}" />`,
      `<rect x="${tx(19.5)}" y="${ty(6.8)}" width="${ts(2.3)}" height="${ts(3.5)}" rx="${ts(0.55)}" fill="${p.cableHex}" />`,
      `<rect x="${tx(19.5)}" y="${ty(13.7)}" width="${ts(2.3)}" height="${ts(3.5)}" rx="${ts(0.55)}" fill="${p.cableHex}" />`,
      // Center chamfered cable-label sleeve tag + peel corner
      `<polygon points="${collarPts}" fill="${p.collarHex}" />`,
      `<polygon points="${foldPts}" fill="${p.foldHex}" />`,
      // Etched label ID print bars + micro BIX pair ticks
      `<rect x="${tx(8.6)}" y="${ty(8.0)}" width="${ts(5.1)}" height="${ts(1.55)}" rx="${ts(0.45)}" fill="${p.badgeHex}" />`,
      `<rect x="${tx(8.6)}" y="${ty(11.15)}" width="${ts(6.7)}" height="${ts(1.55)}" rx="${ts(0.45)}" fill="${p.badgeHex}" />`,
      `<rect x="${tx(8.6)}" y="${ty(14.3)}" width="${ts(4.2)}" height="${ts(1.55)}" rx="${ts(0.45)}" fill="${p.badgeHex}" />`,
      `<rect x="${tx(8.7)}" y="${ty(18.0)}" width="${ts(0.7)}" height="${ts(1.4)}" rx="${ts(0.2)}" fill="${p.badgeHex}" />`,
      `<rect x="${tx(10.6)}" y="${ty(18.0)}" width="${ts(0.7)}" height="${ts(1.4)}" rx="${ts(0.2)}" fill="${p.badgeHex}" />`,
      `<rect x="${tx(12.5)}" y="${ty(18.0)}" width="${ts(0.7)}" height="${ts(1.4)}" rx="${ts(0.2)}" fill="${p.badgeHex}" />`,
      `<rect x="${tx(14.4)}" y="${ty(18.0)}" width="${ts(0.7)}" height="${ts(1.4)}" rx="${ts(0.2)}" fill="${p.badgeHex}" />`,
    ].join('');
  }

  /**
   * Standalone vector emblem SVG for UI header & brand exports
   */
  function buildBrandEmblemSvg(sizePx, colorMode) {
    const sz = Number(sizePx) || 32;
    return `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" class="shrink-0" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${buildBrandEmblemSvgGroup(0, 0, 24, colorMode || 'color')}</svg>`;
  }

  /**
   * Build the top-of-sheet CableMark Studio Pro SVG header in millimeter coordinates
   * matching the exported 1:1 PDF header geometry.
   */
  function buildSheetHeaderSvg(template, sheet, pageNum, totalPages, options) {
    const opts = options || {};
    if (opts.showSheetHeader === false) return '';
    const m = computeSheetHeaderMetrics(template, sheet);
    if (!m) return '';

    const p = getBrandPalette(opts.headerColorMode || 'color');
    const ox = Number(opts.offsetXMm || 0);
    const oy = Number(opts.offsetYMm || 0);
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const hdrFont = 'Helvetica, Arial, ui-sans-serif, system-ui, sans-serif';

    const customTitle = opts.sheetTitle ? String(opts.sheetTitle).trim() : '';
    const rawMetaTop = customTitle
      ? `${customTitle}  |  ${template.partNo}`
      : `${template.partNo}  |  ${template.name}`;
    const metaTop = truncateToWidthMm(rawMetaTop, 'Helvetica-Bold', m.metaTopPt, m.maxRightW);

    const perSheet = (template.cols || 1) * (template.rows || 1);
    const rawMetaBot = `Sheet ${pageNum} of ${totalPages}  |  ${template.labelWidthMm}x${template.labelHeightMm} mm (${perSheet}/sheet)  |  Print 100%`;
    const metaBot = truncateToWidthMm(rawMetaBot, 'Helvetica', m.metaBotPt, m.maxRightW);

    const titleMm = m.titlePt / MM_TO_PT;
    const studioMm = m.studioPt / MM_TO_PT;
    const proMm = m.proPt / MM_TO_PT;
    const tagMm = m.tagPt / MM_TO_PT;
    const metaTopMm = m.metaTopPt / MM_TO_PT;
    const metaBotMm = m.metaBotPt / MM_TO_PT;

    const out = ['<g class="sheet-brand-header">'];
    out.push(buildBrandEmblemSvgGroup(m.leftX + ox, m.emblemY + oy, m.emblemH, opts.headerColorMode || 'color'));

    // Wordmark: CableMark STUDIO [PRO]
    out.push(`<text x="${(m.xCable + ox).toFixed(2)}" y="${(m.titleBaseY + oy).toFixed(2)}" font-family="${hdrFont}" font-weight="700" font-size="${titleMm.toFixed(2)}" fill="${p.inkHex}">Cable</text>`);
    out.push(`<text x="${(m.xMark + ox).toFixed(2)}" y="${(m.titleBaseY + oy).toFixed(2)}" font-family="${hdrFont}" font-weight="700" font-size="${titleMm.toFixed(2)}" fill="${p.accentHex}">Mark</text>`);
    out.push(`<text x="${(m.xStudio + ox).toFixed(2)}" y="${(m.titleBaseY + oy).toFixed(2)}" font-family="${hdrFont}" font-weight="400" font-size="${studioMm.toFixed(2)}" fill="${p.mutedHex}">STUDIO</text>`);
    out.push(`<rect x="${(m.proPillX + ox).toFixed(2)}" y="${(m.proPillY + oy).toFixed(2)}" width="${m.proPillW.toFixed(2)}" height="${m.proPillH.toFixed(2)}" rx="0.85" fill="${p.pillHex}" />`);
    out.push(`<text x="${(m.proPillX + m.proPillW / 2 + ox).toFixed(2)}" y="${(m.proBaseY + oy).toFixed(2)}" text-anchor="middle" font-family="${hdrFont}" font-weight="700" font-size="${proMm.toFixed(2)}" fill="${p.pillTxtHex}">PRO</text>`);

    if (m.showTagline) {
      out.push(`<text x="${(m.xCable + ox).toFixed(2)}" y="${(m.tagBaseY + oy).toFixed(2)}" font-family="${hdrFont}" font-weight="400" font-size="${tagMm.toFixed(2)}" fill="${p.subHex}">STRUCTURED CABLING LABEL SYSTEM</text>`);
    }

    // Right metadata block
    out.push(`<text x="${(m.rightX + ox).toFixed(2)}" y="${(m.titleBaseY + oy).toFixed(2)}" text-anchor="end" font-family="${hdrFont}" font-weight="700" font-size="${metaTopMm.toFixed(2)}" fill="${p.inkHex}">${esc(metaTop)}</text>`);
    if (m.showTagline) {
      out.push(`<text x="${(m.rightX + ox).toFixed(2)}" y="${(m.tagBaseY + oy).toFixed(2)}" text-anchor="end" font-family="${hdrFont}" font-weight="400" font-size="${metaBotMm.toFixed(2)}" fill="${p.subHex}">${esc(metaBot)}</text>`);
    }

    // Crisp bottom divider rule + brand accent bar
    out.push(`<line x1="${(m.leftX + ox).toFixed(2)}" y1="${(m.ruleY + oy).toFixed(2)}" x2="${(m.rightX + ox).toFixed(2)}" y2="${(m.ruleY + oy).toFixed(2)}" stroke="${p.ruleHex}" stroke-width="0.22" />`);
    out.push(`<line x1="${(m.leftX + ox).toFixed(2)}" y1="${(m.ruleY + oy).toFixed(2)}" x2="${(m.accentRuleEndX + ox).toFixed(2)}" y2="${(m.ruleY + oy).toFixed(2)}" stroke="${p.accentHex}" stroke-width="0.55" />`);
    out.push('</g>');
    return out.join('');
  }

  function buildBrandEmblemPdfCmds(ex, eyTop, sizePt, colorMode) {
    const p = getBrandPalette(colorMode || 'color');
    const s = sizePt / 24;
    const uRect = (u, v, w, h, r) => pdfRoundedRectPath(ex + u * s, eyTop - (v + h) * s, w * s, h * s, (r || 0) * s);
    const pU = (u) => (ex + u * s).toFixed(3);
    const pV = (v) => (eyTop - v * s).toFixed(3);
    return [
      `${p.badgeRgb} rg ${uRect(0, 0, 24, 24, 4.6)} f`,
      `${p.cableRgb} rg`,
      `${uRect(2.2, 7.5, 19.6, 2.1, 0.85)} f`,
      `${uRect(2.2, 14.4, 19.6, 2.1, 0.85)} f`,
      `${uRect(2.2, 7.0, 1.9, 3.1, 0.5)} f`,
      `${uRect(2.2, 13.9, 1.9, 3.1, 0.5)} f`,
      `${uRect(19.5, 6.8, 2.3, 3.5, 0.55)} f`,
      `${uRect(19.5, 13.7, 2.3, 3.5, 0.55)} f`,
      `${p.collarRgb} rg ${pU(6.8)} ${pV(3.4)} m ${pU(14.4)} ${pV(3.4)} l ${pU(17.2)} ${pV(6.2)} l ${pU(17.2)} ${pV(20.6)} l ${pU(6.8)} ${pV(20.6)} l h f`,
      `${p.foldRgb} rg ${pU(14.4)} ${pV(3.4)} m ${pU(14.4)} ${pV(6.2)} l ${pU(17.2)} ${pV(6.2)} l h f`,
      `${p.badgeRgb} rg`,
      `${uRect(8.6, 8.0, 5.1, 1.55, 0.45)} f`,
      `${uRect(8.6, 11.15, 6.7, 1.55, 0.45)} f`,
      `${uRect(8.6, 14.3, 4.2, 1.55, 0.45)} f`,
      `${uRect(8.7, 18.0, 0.7, 1.4, 0.2)} f`,
      `${uRect(10.6, 18.0, 0.7, 1.4, 0.2)} f`,
      `${uRect(12.5, 18.0, 0.7, 1.4, 0.2)} f`,
      `${uRect(14.4, 18.0, 0.7, 1.4, 0.2)} f`,
    ];
  }

  /**
   * Render optional logo inside the BIX right-side gap as SVG (supports built-in CableMark Pro emblem and custom uploaded image)
   */
  function buildBixRightLogoSvg(bixGeo, x0, y0, scale, colorMode) {
    if (!bixGeo || !bixGeo.rightGapBox || bixGeo.rightLogoMode === 'off') return '';
    const box = bixGeo.rightGapBox;

    if (bixGeo.rightLogoMode === 'brand') {
      const place = computeRightLogoPlacement(bixGeo, 1);
      if (!place) return '';
      const sz = Math.min(place.drawWMm, place.drawHMm) * scale;
      const cx = x0 + place.cxMm * scale;
      const cy = y0 + place.cyMm * scale;
      const rotAttr = place.rotate ? ` transform="rotate(${place.rotate} ${cx.toFixed(2)} ${cy.toFixed(2)})"` : '';
      return `<g${rotAttr}>${buildBrandEmblemSvgGroup(cx - sz / 2, cy - sz / 2, sz, colorMode || 'color')}</g>`;
    }

    if (bixGeo.rightLogoMode === 'custom' && bixGeo.rightLogoDataUrl) {
      const aspect = (bixGeo.rightLogoWidth > 0 && bixGeo.rightLogoHeight > 0)
        ? bixGeo.rightLogoWidth / bixGeo.rightLogoHeight
        : 1;
      const place = computeRightLogoPlacement(bixGeo, aspect);
      if (!place) return '';
      const cx = x0 + place.cxMm * scale;
      const cy = y0 + place.cyMm * scale;
      const dw = place.drawWMm * scale;
      const dh = place.drawHMm * scale;
      const rotAttr = place.rotate ? ` transform="rotate(${place.rotate} ${cx.toFixed(2)} ${cy.toFixed(2)})"` : '';
      const safeHref = String(bixGeo.rightLogoDataUrl).replace(/"/g, '&quot;');
      return `<g${rotAttr}><image x="${(cx - dw / 2).toFixed(2)}" y="${(cy - dh / 2).toFixed(2)}" width="${dw.toFixed(2)}" height="${dh.toFixed(2)}" href="${safeHref}" preserveAspectRatio="xMidYMid meet" /></g>`;
    }

    return '';
  }

  /**
   * Render optional logo inside the BIX right-side gap as native PDF 1.4 vector paths or /Im1 Image XObject
   */
  function buildBixRightLogoPdfCmds(bixGeo, sx, printY, printH, colorMode, imgResourceName) {
    if (!bixGeo || !bixGeo.rightGapBox || bixGeo.rightLogoMode === 'off') return [];
    const box = bixGeo.rightGapBox;

    if (bixGeo.rightLogoMode === 'brand') {
      const place = computeRightLogoPlacement(bixGeo, 1);
      if (!place) return [];
      const szPt = Math.min(place.drawWMm, place.drawHMm) * MM_TO_PT;
      const cxPt = sx + place.cxMm * MM_TO_PT;
      const cyPt = printY + printH - place.cyMm * MM_TO_PT;
      const cmds = ['q'];
      cmds.push(`1 0 0 1 ${cxPt.toFixed(3)} ${cyPt.toFixed(3)} cm`);
      if (place.rotate === 90) cmds.push('0 -1 1 0 0 0 cm');
      else if (place.rotate === -90) cmds.push('0 1 -1 0 0 0 cm');
      const emblemCmds = buildBrandEmblemPdfCmds(-szPt / 2, szPt / 2, szPt, colorMode || 'color');
      for (const c of emblemCmds) cmds.push(c);
      cmds.push('Q');
      return cmds;
    }

    if (bixGeo.rightLogoMode === 'custom' && imgResourceName && bixGeo.rightLogoWidth > 0 && bixGeo.rightLogoHeight > 0) {
      const aspect = bixGeo.rightLogoWidth / bixGeo.rightLogoHeight;
      const place = computeRightLogoPlacement(bixGeo, aspect);
      if (!place) return [];
      const cxPt = sx + place.cxMm * MM_TO_PT;
      const cyPt = printY + printH - place.cyMm * MM_TO_PT;
      const dwPt = place.drawWMm * MM_TO_PT;
      const dhPt = place.drawHMm * MM_TO_PT;
      const cmds = ['q'];
      cmds.push(`1 0 0 1 ${cxPt.toFixed(3)} ${cyPt.toFixed(3)} cm`);
      if (place.rotate === 90) cmds.push('0 -1 1 0 0 0 cm');
      else if (place.rotate === -90) cmds.push('0 1 -1 0 0 0 cm');
      cmds.push(`${dwPt.toFixed(3)} 0 0 ${dhPt.toFixed(3)} ${(-dwPt / 2).toFixed(3)} ${(-dhPt / 2).toFixed(3)} cm`);
      cmds.push(`/${imgResourceName} Do`);
      cmds.push('Q');
      return cmds;
    }

    return [];
  }

  /**
   * Build crisp native PDF 1.4 vector commands for the top-of-sheet CableMark Studio Pro header
   */
  function buildSheetHeaderPdfCmds(template, sheet, pageNum, totalPages, options) {
    const opts = options || {};
    if (opts.showSheetHeader === false) return [];
    const m = computeSheetHeaderMetrics(template, sheet);
    if (!m) return [];

    const p = getBrandPalette(opts.headerColorMode || 'color');
    const ox = Number(opts.offsetXMm || 0);
    const oy = Number(opts.offsetYMm || 0);
    const px = (xMm) => (xMm + ox) * MM_TO_PT;
    const py = (yFromTopMm) => (sheet.heightMm - (yFromTopMm + oy)) * MM_TO_PT;

    const cmds = ['q'];

    // 1..4. Shared vector emblem badge
    const emblemCmds = buildBrandEmblemPdfCmds(px(m.leftX), py(m.emblemY), m.emblemH * MM_TO_PT, opts.headerColorMode || 'color');
    for (const ec of emblemCmds) cmds.push(ec);

    // 5. Wordmark: CableMark STUDIO [PRO]
    const titleY = py(m.titleBaseY);
    cmds.push(`${p.inkRgb} rg BT /F2 ${m.titlePt.toFixed(2)} Tf 1 0 0 1 ${px(m.xCable).toFixed(3)} ${titleY.toFixed(3)} Tm (Cable) Tj ET`);
    cmds.push(`${p.accentRgb} rg BT /F2 ${m.titlePt.toFixed(2)} Tf 1 0 0 1 ${px(m.xMark).toFixed(3)} ${titleY.toFixed(3)} Tm (Mark) Tj ET`);
    cmds.push(`${p.mutedRgb} rg BT /F1 ${m.studioPt.toFixed(2)} Tf 1 0 0 1 ${px(m.xStudio).toFixed(3)} ${titleY.toFixed(3)} Tm (STUDIO) Tj ET`);

    const pillPdfX = px(m.proPillX);
    const pillPdfY = py(m.proPillY + m.proPillH);
    const pillPdfW = m.proPillW * MM_TO_PT;
    const pillPdfH = m.proPillH * MM_TO_PT;
    cmds.push(`${p.pillRgb} rg ${pdfRoundedRectPath(pillPdfX, pillPdfY, pillPdfW, pillPdfH, 0.85 * MM_TO_PT)} f`);
    const proW = measureTextWidthPt('PRO', 'Helvetica-Bold', m.proPt);
    const proTextX = pillPdfX + (pillPdfW - proW) / 2;
    cmds.push(`${p.pillTxtRgb} rg BT /F2 ${m.proPt.toFixed(2)} Tf 1 0 0 1 ${proTextX.toFixed(3)} ${py(m.proBaseY).toFixed(3)} Tm (PRO) Tj ET`);

    if (m.showTagline) {
      cmds.push(`${p.subRgb} rg BT /F1 ${m.tagPt.toFixed(2)} Tf 1 0 0 1 ${px(m.xCable).toFixed(3)} ${py(m.tagBaseY).toFixed(3)} Tm (STRUCTURED CABLING LABEL SYSTEM) Tj ET`);
    }

    // 6. Right-aligned sheet metadata block
    const customTitle = opts.sheetTitle ? String(opts.sheetTitle).trim() : '';
    const rawMetaTop = customTitle
      ? `${customTitle}  |  ${template.partNo}`
      : `${template.partNo}  |  ${template.name}`;
    const metaTop = truncateToWidthMm(rawMetaTop, 'Helvetica-Bold', m.metaTopPt, m.maxRightW);
    const metaTopW = measureTextWidthPt(metaTop, 'Helvetica-Bold', m.metaTopPt);
    cmds.push(`${p.inkRgb} rg BT /F2 ${m.metaTopPt.toFixed(2)} Tf 1 0 0 1 ${(px(m.rightX) - metaTopW).toFixed(3)} ${titleY.toFixed(3)} Tm (${escapePdfString(metaTop)}) Tj ET`);

    if (m.showTagline) {
      const perSheet = (template.cols || 1) * (template.rows || 1);
      const rawMetaBot = `Sheet ${pageNum} of ${totalPages}  |  ${template.labelWidthMm}x${template.labelHeightMm} mm (${perSheet}/sheet)  |  Print 100%`;
      const metaBot = truncateToWidthMm(rawMetaBot, 'Helvetica', m.metaBotPt, m.maxRightW);
      const metaBotW = measureTextWidthPt(metaBot, 'Helvetica', m.metaBotPt);
      cmds.push(`${p.subRgb} rg BT /F1 ${m.metaBotPt.toFixed(2)} Tf 1 0 0 1 ${(px(m.rightX) - metaBotW).toFixed(3)} ${py(m.tagBaseY).toFixed(3)} Tm (${escapePdfString(metaBot)}) Tj ET`);
    }

    // 7. Bottom divider rule + brand accent bar
    const rulePdfY = py(m.ruleY);
    cmds.push(`${p.ruleRgb} RG 0.55 w ${px(m.leftX).toFixed(3)} ${rulePdfY.toFixed(3)} m ${px(m.rightX).toFixed(3)} ${rulePdfY.toFixed(3)} l S`);
    cmds.push(`${p.accentRgb} RG 1.45 w ${px(m.leftX).toFixed(3)} ${rulePdfY.toFixed(3)} m ${px(m.accentRuleEndX).toFixed(3)} ${rulePdfY.toFixed(3)} l S`);

    cmds.push('Q');
    return cmds;
  }

  /**
   * Generate exact 1:1 Vector PDF for a label job
   */
  function generateLabelsPdf(template, rows, options) {
    const opts = Object.assign({
      startSlot: 1,
      offsetXMm: 0,
      offsetYMm: 0,
      showOutlines: false,
      showPortDividers: true,
      showSheetHeader: true,
      headerColorMode: 'color',
      sheetTitle: '',
      fontFamily: 'sans',
      bold: true,
      autoFit: true,
      fontSizePt: 8,
      maxFontSizePt: 18,
      align: 'center',
      wrapRepeat: 'auto',
      textColorId: 'black',
      bixColorId: 'white',
      printBixFill: false,
      bix: null,
    }, options || {});

    const sheet = SHEET_SIZES[template.sheetSize] || SHEET_SIZES.letter;
    const pageW = sheet.widthMm * MM_TO_PT;
    const pageH = sheet.heightMm * MM_TO_PT;
    const bixGeo = template.category === 'bix' ? computeBixGeometry(template, opts.bix) : null;
    const effectiveTpl = bixGeo ? Object.assign({}, template, { portsPerStrip: bixGeo.cellCount }) : template;
    const layout = buildSheetPages(effectiveTpl, rows, opts.startSlot);

    const fontSpec = getFontSpec(opts.fontFamily, opts.bold);
    const fontKey = fontSpec.pdfFontKey;
    const fontRes = fontResourceForKey(fontKey);
    const capRatio = fontSpec.capRatio || 0.718;
    const textColorObj = TEXT_COLORS.find((c) => c.id === opts.textColorId) || TEXT_COLORS[0];
    const bixColorObj = TIA_COLORS.find((c) => c.id === opts.bixColorId) || TIA_COLORS[0];

    const toPdfX = (xMm) => (xMm + Number(opts.offsetXMm || 0)) * MM_TO_PT;
    const toPdfYFromTop = (yMm, hMm) => (sheet.heightMm - (yMm + Number(opts.offsetYMm || 0) + hMm)) * MM_TO_PT;

    const embeddedImages = [];
    let bixRightImgResName = null;
    if (bixGeo && bixGeo.rightLogoMode === 'custom' && bixGeo.rightLogoJpegBase64 && bixGeo.rightLogoWidth > 0 && bixGeo.rightLogoHeight > 0) {
      bixRightImgResName = 'Im1';
      embeddedImages.push({
        name: bixRightImgResName,
        width: bixGeo.rightLogoWidth,
        height: bixGeo.rightLogoHeight,
        jpegBase64: bixGeo.rightLogoJpegBase64,
      });
    }

    const pageStreams = [];

    for (const page of layout.pages) {
      const cmds = [];

      // Optional crisp vector CableMark Studio Pro brand header inside top margin
      if (opts.showSheetHeader !== false) {
        const hdrCmds = buildSheetHeaderPdfCmds(template, sheet, page.pageNumber, layout.totalPages, opts);
        for (const hc of hdrCmds) cmds.push(hc);
      }

      for (const slot of page.slots) {
        const sx = toPdfX(slot.xMm);
        const sy = toPdfYFromTop(slot.yMm, slot.hMm);
        const sw = slot.wMm * MM_TO_PT;
        const sh = slot.hMm * MM_TO_PT;

        const printY = toPdfYFromTop(slot.yMm, slot.printHMm);
        const printH = slot.printHMm * MM_TO_PT;

        // Optional plain-paper test print outlines (for verifying alignment against physical sheets)
        if (opts.showOutlines) {
          cmds.push('q');
          cmds.push('0.72 0.75 0.80 RG 0.4 w');
          cmds.push(`${sx.toFixed(3)} ${sy.toFixed(3)} ${sw.toFixed(3)} ${sh.toFixed(3)} re S`);
          if (template.category === 'wrap' && slot.printHMm < slot.hMm) {
            cmds.push('[2 2] 0 d');
            cmds.push(`${sx.toFixed(3)} ${printY.toFixed(3)} m ${(sx + sw).toFixed(3)} ${printY.toFixed(3)} l S`);
          }
          cmds.push('Q');
        }

        if (slot.status !== 'filled' || !slot.content) continue;

        // Optional BIX ANSI/TIA color fill for color laser printing on white stock
        if (template.category === 'bix' && opts.printBixFill && bixColorObj.id !== 'white') {
          const [r, g, b] = bixColorObj.rgb;
          cmds.push('q');
          cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
          cmds.push(`${sx.toFixed(3)} ${printY.toFixed(3)} ${sw.toFixed(3)} ${printH.toFixed(3)} re f`);
          cmds.push('Q');
        }

        const innerX = sx;
        const innerW = Math.max(sw, 6);

        const isDarkBixBg = template.category === 'bix' && opts.printBixFill && bixColorObj.id === 'brown';
        const [tr, tg, tb] = isDarkBixBg ? [1, 1, 1] : textColorObj.rgb;

        if (bixGeo) {
          const topY = printY + printH;
          const botY = printY;
          const majorRgb = isDarkBixBg ? '0.96 0.96 0.96' : '0.12 0.14 0.18';
          const minorRgb = isDarkBixBg ? '0.82 0.84 0.88' : '0.36 0.40 0.46';
          const divRgb = isDarkBixBg ? '0.78 0.80 0.84' : '0.54 0.58 0.64';

          // Dual-row horizontal center divider + independent left/right vertical framing lines at first & last pair
          const hasLeftInset = bixGeo.insetLeftMm >= 0.3;
          const hasRightInset = bixGeo.insetRightMm >= 0.3;
          if (bixGeo.rowsPerStrip === 2) {
            const leftStartX = hasLeftInset ? sx + bixGeo.insetLeftMm * MM_TO_PT : sx;
            const rightEndX = hasRightInset ? sx + (bixGeo.insetLeftMm + bixGeo.pairSpanMm) * MM_TO_PT : sx + sw;
            const midY = botY + printH / 2;
            cmds.push(`q ${majorRgb} RG 0.45 w`);
            cmds.push(`${leftStartX.toFixed(3)} ${midY.toFixed(3)} m ${rightEndX.toFixed(3)} ${midY.toFixed(3)} l S`);
            if (hasLeftInset) {
              cmds.push(`${leftStartX.toFixed(3)} ${botY.toFixed(3)} m ${leftStartX.toFixed(3)} ${topY.toFixed(3)} l S`);
            }
            if (hasRightInset) {
              cmds.push(`${rightEndX.toFixed(3)} ${botY.toFixed(3)} m ${rightEndX.toFixed(3)} ${topY.toFixed(3)} l S`);
            }
            cmds.push('Q');
          }

          // Optional subtle full-height vertical dividers between cable groups
          if (bixGeo.showGroupDividers && bixGeo.colsPerRow > 1) {
            cmds.push(`q ${divRgb} RG 0.35 w`);
            for (let i = 1; i < bixGeo.colsPerRow; i++) {
              const dx = sx + bixGeo.cells[i].xMm * MM_TO_PT;
              cmds.push(`${dx.toFixed(3)} ${botY.toFixed(3)} m ${dx.toFixed(3)} ${topY.toFixed(3)} l S`);
            }
            if (bixGeo.sparePairs > 0) {
              const lastCol = bixGeo.cells[bixGeo.colsPerRow - 1];
              const dx = sx + (lastCol.xMm + lastCol.wMm) * MM_TO_PT;
              cmds.push(`${dx.toFixed(3)} ${botY.toFixed(3)} m ${dx.toFixed(3)} ${topY.toFixed(3)} l S`);
            }
            cmds.push('Q');
          }

          // Pair tick marks along Top, Bottom, Both, or Full Height
          if (bixGeo.tickPosition !== 'off') {
            const minorPt = bixGeo.minorTickMm * MM_TO_PT;
            const majorPt = bixGeo.majorTickMm * MM_TO_PT;
            const drawTop = bixGeo.tickPosition === 'top' || bixGeo.tickPosition === 'both' || bixGeo.tickPosition === 'full';
            const drawBot = bixGeo.tickPosition === 'bottom' || bixGeo.tickPosition === 'both' || bixGeo.tickPosition === 'full';

            for (const tk of bixGeo.ticks) {
              if (tk.boundary === 0 && (!hasLeftInset || bixGeo.rowsPerStrip === 2)) continue;
              if (tk.boundary === bixGeo.totalPairs && (!hasRightInset || bixGeo.rowsPerStrip === 2)) continue;
              if (!tk.isMajor && !bixGeo.showPairTicks) continue;
              const tx = sx + tk.xMm * MM_TO_PT;
              if (bixGeo.tickPosition === 'full' && tk.isMajor) {
                cmds.push(`q ${majorRgb} RG 0.60 w ${tx.toFixed(3)} ${botY.toFixed(3)} m ${tx.toFixed(3)} ${topY.toFixed(3)} l S Q`);
              } else {
                const lenPt = tk.isMajor ? majorPt : minorPt;
                const strokeW = tk.isMajor ? '0.65' : '0.42';
                const rgb = tk.isMajor ? majorRgb : minorRgb;
                cmds.push(`q ${rgb} RG ${strokeW} w`);
                if (drawTop) cmds.push(`${tx.toFixed(3)} ${topY.toFixed(3)} m ${tx.toFixed(3)} ${(topY - lenPt).toFixed(3)} l S`);
                if (drawBot) cmds.push(`${tx.toFixed(3)} ${botY.toFixed(3)} m ${tx.toFixed(3)} ${(botY + lenPt).toFixed(3)} l S`);
                cmds.push('Q');
              }
            }

            // Optional crisp pair numbers (1..24 or 1..25) along ticked edge(s)
            if (bixGeo.showPairNumbers) {
              const numPt = bixGeo.rowsPerStrip === 2
                ? Math.min(3.5, Math.max(2.7, bixGeo.pairPitchMm * 0.5))
                : Math.min(4.6, Math.max(3.1, bixGeo.pairPitchMm * 0.6));
              const numTopBaseY = topY - (bixGeo.minorTickMm + (bixGeo.rowsPerStrip === 2 ? 1.15 : 1.55)) * MM_TO_PT;
              const numBotBaseY = botY + (bixGeo.minorTickMm + (bixGeo.rowsPerStrip === 2 ? 0.35 : 0.45)) * MM_TO_PT;
              cmds.push(`q ${majorRgb} rg`);
              for (const pc of bixGeo.pairCenters) {
                const labelStr = String(pc.pairNumber);
                const tw = measureTextWidthPt(labelStr, 'Helvetica', numPt);
                const nx = sx + pc.xMm * MM_TO_PT - tw / 2;
                if (drawTop) {
                  cmds.push(`BT /F1 ${numPt.toFixed(2)} Tf 1 0 0 1 ${nx.toFixed(3)} ${numTopBaseY.toFixed(3)} Tm (${labelStr}) Tj ET`);
                }
                if (drawBot) {
                  cmds.push(`BT /F1 ${numPt.toFixed(2)} Tf 1 0 0 1 ${nx.toFixed(3)} ${numBotBaseY.toFixed(3)} Tm (${labelStr}) Tj ET`);
                }
              }
              cmds.push('Q');
            }
          }

          // Render pair-aligned cable IDs inside each cell (supports both 1-row and 2-row dual-wafer strips)
          for (let pIdx = 0; pIdx < slot.content.ports.length && pIdx < bixGeo.cells.length; pIdx++) {
            const item = slot.content.ports[pIdx];
            const lines = getLinesForItem(item, template, opts);
            if (lines.length === 0) continue;

            const cell = bixGeo.cells[pIdx];
            const cx = sx + cell.xMm * MM_TO_PT;
            const cw = cell.wMm * MM_TO_PT;
            const textBoxH = cell.hMm * MM_TO_PT;
            const textBoxY = printY + printH - (cell.yMm + cell.hMm) * MM_TO_PT;
            const fontSize = computeFitFontSizePt(lines, fontKey, cw, textBoxH, opts);
            const lineStep = fontSize * 1.18;
            const capHeight = fontSize * capRatio;
            const totalTextH = (lines.length - 1) * lineStep + capHeight;
            const firstBaselineY = textBoxY + (textBoxH + totalTextH) / 2 - capHeight;

            cmds.push('q');
            cmds.push(`${cx.toFixed(3)} ${textBoxY.toFixed(3)} ${cw.toFixed(3)} ${textBoxH.toFixed(3)} re W n`);
            cmds.push(`${tr.toFixed(3)} ${tg.toFixed(3)} ${tb.toFixed(3)} rg`);
            const padX = Math.min(cw * 0.08, 3.0);
            for (let lIdx = 0; lIdx < lines.length; lIdx++) {
              const lineText = lines[lIdx];
              const tw = measureTextWidthPt(lineText, fontKey, fontSize);
              const tx = opts.align === 'left' ? cx + padX : cx + (cw - tw) / 2;
              const ty = firstBaselineY - lIdx * lineStep;
              cmds.push(`BT ${fontRes} ${fontSize.toFixed(2)} Tf 1 0 0 1 ${tx.toFixed(3)} ${ty.toFixed(3)} Tm (${escapePdfString(lineText)}) Tj ET`);
            }
            cmds.push('Q');
          }

          // Optional logo inside right-side BIX end gap (built-in CableMark Pro emblem or uploaded company logo)
          if (bixGeo.rightLogoMode !== 'off' && bixGeo.rightGapBox) {
            const logoCmds = buildBixRightLogoPdfCmds(bixGeo, sx, printY, printH, opts.headerColorMode || 'color', bixRightImgResName);
            for (const lc of logoCmds) cmds.push(lc);
          }
        } else {
          const ports = layout.portsPerStrip;
          const cellW = innerW / ports;

          // Optional vertical port divider ticks on multi-port patch panel strips
          if (ports > 1 && opts.showPortDividers) {
            cmds.push('q');
            cmds.push('0.60 0.64 0.70 RG 0.35 w');
            for (let pIdx = 1; pIdx < ports; pIdx++) {
              const dx = innerX + pIdx * cellW;
              cmds.push(`${dx.toFixed(3)} ${printY.toFixed(3)} m ${dx.toFixed(3)} ${(printY + printH).toFixed(3)} l S`);
            }
            cmds.push('Q');
          }

          for (let pIdx = 0; pIdx < slot.content.ports.length; pIdx++) {
            const item = slot.content.ports[pIdx];
            const lines = getLinesForItem(item, template, opts);
            if (lines.length === 0) continue;

            const cx = innerX + pIdx * cellW;
            const fontSize = computeFitFontSizePt(lines, fontKey, cellW, printH, opts);
            const lineStep = fontSize * 1.18;
            const capHeight = fontSize * capRatio;
            const totalTextH = (lines.length - 1) * lineStep + capHeight;
            const firstBaselineY = printY + (printH + totalTextH) / 2 - capHeight;

            // Clip strictly to the port cell print box so long fixed-size text never bleeds
            cmds.push('q');
            cmds.push(`${cx.toFixed(3)} ${printY.toFixed(3)} ${cellW.toFixed(3)} ${printH.toFixed(3)} re W n`);
            cmds.push(`${tr.toFixed(3)} ${tg.toFixed(3)} ${tb.toFixed(3)} rg`);

            const padX = Math.min(cellW * 0.08, 3.0);
            for (let lIdx = 0; lIdx < lines.length; lIdx++) {
              const lineText = lines[lIdx];
              const tw = measureTextWidthPt(lineText, fontKey, fontSize);
              let tx;
              if (opts.align === 'left') {
                tx = cx + padX;
              } else {
                tx = cx + (cellW - tw) / 2;
              }
              const ty = firstBaselineY - lIdx * lineStep;
              cmds.push(`BT ${fontRes} ${fontSize.toFixed(2)} Tf 1 0 0 1 ${tx.toFixed(3)} ${ty.toFixed(3)} Tm (${escapePdfString(lineText)}) Tj ET`);
            }
            cmds.push('Q');
          }
        }
      }

      pageStreams.push(cmds.join('\n'));
    }

    return createPdfDocument(pageW, pageH, pageStreams, fontSpec, embeddedImages);
  }

  /**
   * Generate a dedicated 1:1 Printer Calibration Test Sheet PDF
   * Includes a 100 mm × 100 mm ruler box, center crosshairs, and active template outlines.
   */
  function generateCalibrationPdf(template, options) {
    const opts = Object.assign({ offsetXMm: 0, offsetYMm: 0, headerColorMode: 'color', sheetTitle: '' }, options || {});
    const sheet = SHEET_SIZES[template.sheetSize] || SHEET_SIZES.letter;
    const pageW = sheet.widthMm * MM_TO_PT;
    const pageH = sheet.heightMm * MM_TO_PT;
    const ox = Number(opts.offsetXMm || 0);
    const oy = Number(opts.offsetYMm || 0);

    const toX = (mm) => (mm + ox) * MM_TO_PT;
    const toY = (mmFromTop) => (sheet.heightMm - (mmFromTop + oy)) * MM_TO_PT;

    const cmds = [];

    // 0. Brand header at top of calibration sheet
    const calHdr = buildSheetHeaderPdfCmds(template, sheet, 1, 1, Object.assign({}, opts, {
      showSheetHeader: true,
      sheetTitle: opts.sheetTitle ? `${opts.sheetTitle} (CALIBRATION)` : '1:1 CALIBRATION SHEET',
    }));
    for (const hc of calHdr) cmds.push(hc);

    // 1. Faint outlines of the currently selected template so user can hold against physical sheet
    cmds.push('q 0.78 0.80 0.85 RG 0.45 w');
    for (let r = 0; r < template.rows; r++) {
      for (let c = 0; c < template.cols; c++) {
        const xMm = template.marginLeftMm + c * (template.labelWidthMm + template.gapXMm);
        const yMm = template.marginTopMm + r * (template.labelHeightMm + template.gapYMm);
        const x = toX(xMm);
        const y = toY(yMm + template.labelHeightMm);
        cmds.push(`${x.toFixed(3)} ${y.toFixed(3)} ${(template.labelWidthMm * MM_TO_PT).toFixed(3)} ${(template.labelHeightMm * MM_TO_PT).toFixed(3)} re S`);
      }
    }
    cmds.push('Q');

    // 2. Precision 100 mm x 100 mm scale verification square in the center of the page
    const boxSizeMm = 100;
    const boxXMm = (sheet.widthMm - boxSizeMm) / 2;
    const boxYMm = (sheet.heightMm - boxSizeMm) / 2;
    const bx = toX(boxXMm);
    const by = toY(boxYMm + boxSizeMm);
    const bs = boxSizeMm * MM_TO_PT;

    cmds.push('q 0.1 0.1 0.1 RG 0.9 w');
    cmds.push(`${bx.toFixed(3)} ${by.toFixed(3)} ${bs.toFixed(3)} ${bs.toFixed(3)} re S`);

    // 10 mm tick marks along top and left edges of the 100 mm square
    cmds.push('0.5 w');
    for (let t = 10; t < 100; t += 10) {
      const tx = bx + t * MM_TO_PT;
      const tickLen = t === 50 ? 12 : 6;
      cmds.push(`${tx.toFixed(3)} ${(by + bs).toFixed(3)} m ${tx.toFixed(3)} ${(by + bs - tickLen).toFixed(3)} l S`);
      const ty = by + t * MM_TO_PT;
      cmds.push(`${bx.toFixed(3)} ${ty.toFixed(3)} m ${(bx + tickLen).toFixed(3)} ${ty.toFixed(3)} l S`);
    }

    // Center crosshair
    const cx = bx + bs / 2;
    const cy = by + bs / 2;
    cmds.push('0.85 0.20 0.10 RG 0.8 w');
    cmds.push(`${(cx - 28).toFixed(3)} ${cy.toFixed(3)} m ${(cx + 28).toFixed(3)} ${cy.toFixed(3)} l S`);
    cmds.push(`${cx.toFixed(3)} ${(cy - 28).toFixed(3)} m ${cx.toFixed(3)} ${(cy + 28).toFixed(3)} l S`);
    cmds.push('Q');

    // 3. Corner registration marks (top pair placed cleanly below header banner)
    const calHdrMetrics = computeSheetHeaderMetrics(template, sheet);
    const topRegY = Math.max(15, calHdrMetrics ? calHdrMetrics.ruleY + 5.0 : 15);
    const corners = [
      [15, topRegY],
      [sheet.widthMm - 15, topRegY],
      [15, sheet.heightMm - 15],
      [sheet.widthMm - 15, sheet.heightMm - 15],
    ];
    cmds.push('q 0.1 0.1 0.1 RG 0.7 w');
    for (const [mx, my] of corners) {
      const px = toX(mx);
      const py = toY(my);
      cmds.push(`${(px - 10).toFixed(3)} ${py.toFixed(3)} m ${(px + 10).toFixed(3)} ${py.toFixed(3)} l S`);
      cmds.push(`${px.toFixed(3)} ${(py - 10).toFixed(3)} m ${px.toFixed(3)} ${(py + 10).toFixed(3)} l S`);
    }
    cmds.push('Q');

    // 4. Text annotations inside the 100 mm box
    const infoLines = [
      { text: 'CABLEMARK 1:1 PRINTER CALIBRATION SHEET', bold: true, size: 9.5, dy: 82 },
      { text: `Template: ${template.partNo} - ${template.name}`, bold: false, size: 7.5, dy: 68 },
      { text: `Sheet: ${sheet.name} | Offset: X=${ox.toFixed(1)}mm, Y=${oy.toFixed(1)}mm`, bold: false, size: 7.5, dy: 57 },
      { text: '1. Print at ACTUAL SIZE / 100% (disable Fit to Page).', bold: false, size: 7.2, dy: 34 },
      { text: '2. Measure outer box: MUST equal 100.0 mm x 100.0 mm.', bold: false, size: 7.2, dy: 23 },
      { text: '3. Hold behind physical label sheet & enter X/Y mm shift.', bold: false, size: 7.2, dy: 12 },
    ];
    cmds.push('q 0.08 0.08 0.08 rg');
    for (const ln of infoLines) {
      const fk = ln.bold ? 'Helvetica-Bold' : 'Helvetica';
      const fr = ln.bold ? '/F2' : '/F1';
      const tw = measureTextWidthPt(ln.text, fk, ln.size);
      const lx = bx + (bs - tw) / 2;
      const ly = by + ln.dy * MM_TO_PT;
      cmds.push(`BT ${fr} ${ln.size} Tf 1 0 0 1 ${lx.toFixed(3)} ${ly.toFixed(3)} Tm (${escapePdfString(ln.text)}) Tj ET`);
    }
    cmds.push('Q');

    return createPdfDocument(pageW, pageH, [cmds.join('\n')]);
  }

  // Additional Belden LabelFlex in-box (PX) half-sheets & specialty (AX) wrap presets for quick-add
  // Verified from labelflex.io/blogs/news/in-box-label-sheets-belden-patch-panel & labelflex.io/pages/cable-wraps
  const EXTRA_LABELFLEX_PRESETS = [
    {
      id: 'px104677',
      partNo: 'PX104677',
      name: 'In-Box Flex Patch Panel (6 Strips)',
      category: 'patch',
      description: '5.60" × 0.31" (142 × 8 mm) free in-box Belden Flex half-sheet (6 strips + header)',
      marginNote: 'In-box PX half-sheet · 1 × 6 butt-cut strips below Belden header',
      sheetSize: 'letter',
      cols: 1,
      rows: 6,
      labelWidthMm: 142.0,
      labelHeightMm: 8.0,
      printHeightMm: 8.0,
      marginLeftMm: 36.95,
      marginTopMm: 25.4,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 8,
      stockColor: '#FFFFFF',
    },
    {
      id: 'px104678',
      partNo: 'PX104678',
      name: 'In-Box HD Patch Panel (6 Strips)',
      category: 'patch',
      description: '7.40" × 0.31" (188 × 8 mm) free in-box Belden HD half-sheet (6 strips + header)',
      marginNote: 'In-box PX half-sheet · 1 × 6 butt-cut strips below Belden header',
      sheetSize: 'letter',
      cols: 1,
      rows: 6,
      labelWidthMm: 188.0,
      labelHeightMm: 8.0,
      printHeightMm: 8.0,
      marginLeftMm: 13.95,
      marginTopMm: 25.4,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'px104679',
      partNo: 'PX104679',
      name: 'In-Box KeyConnect Patch Panel (6 Strips)',
      category: 'patch',
      description: '8.29" × 0.31" (210.5 × 8 mm) free in-box Belden KeyConnect half-sheet (6 strips + header)',
      marginNote: 'In-box PX half-sheet · 1 × 6 butt-cut strips below Belden header',
      sheetSize: 'letter',
      cols: 1,
      rows: 6,
      labelWidthMm: 210.5,
      labelHeightMm: 8.0,
      printHeightMm: 8.0,
      marginLeftMm: 2.7,
      marginTopMm: 25.4,
      gapXMm: 0,
      gapYMm: 0,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'px104680',
      partNo: 'PX104680',
      name: 'In-Box 10GX / AngleFlex (5 Strips)',
      category: 'patch',
      description: '1.26" × 0.24" (32 × 6 mm) free in-box Belden AngleFlex/10GX half-sheet (5 strips + header)',
      marginNote: 'In-box PX half-sheet · 5 compact strips below Belden header',
      sheetSize: 'letter',
      cols: 1,
      rows: 5,
      labelWidthMm: 32.0,
      labelHeightMm: 6.0,
      printHeightMm: 6.0,
      marginLeftMm: 91.95,
      marginTopMm: 25.4,
      gapXMm: 0,
      gapYMm: 2.0,
      portsPerStrip: 2,
      stockColor: '#FFFFFF',
    },
    {
      id: 'px104705',
      partNo: 'PX104705',
      name: 'In-Box UHD / KeyConnect Angled (4 Strips)',
      category: 'patch',
      description: '8.53" × 0.30" (216.6 × 7.5 mm) free in-box UHD half-sheet on US Letter Landscape (4 strips + header)',
      marginNote: 'In-box PX half-sheet · Landscape Letter · 1 × 4 strips',
      sheetSize: 'letter_landscape',
      cols: 1,
      rows: 4,
      labelWidthMm: 216.6,
      labelHeightMm: 7.5,
      printHeightMm: 7.5,
      marginLeftMm: 31.4,
      marginTopMm: 25.4,
      gapXMm: 0,
      gapYMm: 3.0,
      portsPerStrip: 12,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107697',
      partNo: 'AX107697',
      name: 'Cable Wrap 25 × 79 mm (25 mm Print)',
      category: 'wrap',
      description: '0.98" × 3.11" tall-window wrap with 25 mm print area (24/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 3,
      labelWidthMm: 25.0,
      labelHeightMm: 79.0,
      printHeightMm: 25.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
    {
      id: 'ax107699',
      partNo: 'AX107699',
      name: 'Cable Wrap 25 × 83 mm (Large Cable)',
      category: 'wrap',
      description: '0.98" × 3.26" long wrap with 20 mm print area (16/sheet)',
      marginNote: 'Butt-cut cols (0 mm) · 3.2 mm row gap · 0.5" top',
      sheetSize: 'letter',
      cols: 8,
      rows: 2,
      labelWidthMm: 25.0,
      labelHeightMm: 83.0,
      printHeightMm: 20.0,
      marginLeftMm: 7.95,
      marginTopMm: 12.7,
      gapXMm: 0,
      gapYMm: 3.2,
      portsPerStrip: 1,
      stockColor: '#FFFFFF',
    },
  ];

  /**
   * Auto-calculate centered Left & Top margins (mm) for any sheet dimensions
   */
  function computeCenteredMargins(tpl) {
    const sheet = SHEET_SIZES[tpl.sheetSize] || SHEET_SIZES.letter;
    const cols = Math.max(1, parseInt(tpl.cols, 10) || 1);
    const rows = Math.max(1, parseInt(tpl.rows, 10) || 1);
    const w = Math.max(0.1, Number(tpl.labelWidthMm) || 10);
    const h = Math.max(0.1, Number(tpl.labelHeightMm) || 10);
    const gx = Math.max(0, Number(tpl.gapXMm) || 0);
    const gy = Math.max(0, Number(tpl.gapYMm) || 0);
    const gridW = cols * w + (cols - 1) * gx;
    const gridH = rows * h + (rows - 1) * gy;
    return {
      marginLeftMm: Math.max(0, Math.round(((sheet.widthMm - gridW) / 2) * 100) / 100),
      marginTopMm: Math.max(0, Math.round(((sheet.heightMm - gridH) / 2) * 100) / 100),
    };
  }

  return {
    MM_TO_PT,
    SHEET_SIZES,
    TIA_COLORS,
    TEXT_COLORS,
    CATEGORIES,
    FONT_CATALOG,
    BUILTIN_TEMPLATES,
    EXTRA_LABELFLEX_PRESETS,
    DEFAULT_BIX_CONFIG,
    buildFontFaceCss,
    getFontSpec,
    computeBixGeometry,
    computeRightLogoPlacement,
    computeSheetHeaderMetrics,
    buildBrandEmblemSvg,
    buildBixRightLogoSvg,
    buildSheetHeaderSvg,
    buildSheetHeaderPdfCmds,
    sanitizePdfText,
    measureTextWidthPt,
    getPdfFontKey,
    computeFitFontSizePt,
    getLinesForItem,
    validateTemplate,
    computeCenteredMargins,
    expandRows,
    buildSheetPages,
    generateSequence,
    parseSpreadsheetPaste,
    generateLabelsPdf,
    generateCalibrationPdf,
  };
});

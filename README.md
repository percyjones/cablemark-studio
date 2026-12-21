<p align="left">
  <img src="assets/cablemark-studio-pro-logo.svg" alt="CableMark Studio Pro" width="420" />
</p>

# CableMark Studio Pro

A browser-based structured cabling label designer inspired by Silver Fox / Belden LabelFlex, built for printing onto US Letter (Portrait & Landscape) and A4 polyester laser-printer label sheets with **exact 1:1 vector PDF output**.

**Live Web App:** https://percyjones.github.io/cablemark-studio/

## Features

- **25 Built-In Templates Across 4 Belden Label Categories**
  - **Patch Panels** (`AX107527`, `AX101551`, `AX103265`, `AX101554`, `AX102299`, `AX103257`) with configurable port subdivisions and subtle port divider lines
  - **Self-Laminating Cable Wraps** (`AX107694`, `AX101555`, `AX107695`, `AX107719`, `AX101556`, `AX107696`, `AX107720`, `AX107698`) with clear tail preview and auto text repeat for 360° cable readability
  - **BIX / GigaBIX Wiring Block Labels** (`AX101533`–`AX101541`) with **Dual-Row 12-cable** and **Single-Row 6-cable** modes, `0.25"` (`6.35 mm`) pair tick marks, optional pair numbers (`1–24` / `1–25`), horizontal center divider, and all 9 ANSI/TIA-606 colors
  - **Faceplate & Equipment Labels** (`AX101552`, `AX107711`, `AX107712`, `AX101821`, `AX107713`, `AX103275`, `AX101553`) including Landscape support for `AX103275` (`216.6 × 7.5 mm`)
  - **Add Specific LabelFlex Sheet Builder**: enter any Belden part number in **Inches or Millimeters**, pre-fill from 7 additional Belden in-box (`PX104677`–`PX104705`) and wrap (`AX107697`, `AX107699`) presets, auto-center margins, inspect a live mini sheet preview, and import/export custom sheets as `.json`
- **Fast Cable ID Entry**
  - Interactive spreadsheet grid with per-row **Qty** (`×2` Ends / `×1`), live **Strip / Slot** placement column, **+ Blank Port**, and **+ New Strip** breaks
  - **Direct Excel / Google Sheets / CSV paste** preserving blank lines as empty ports so sparse port maps (`P1–P3`, blanks, `P11–P12`) stay aligned
  - **Sequential ID Generator** (numeric zero-padding, `A–Z` alpha rollover, prefixes, suffixes, Line 2 `{n}` substitution, duplicates per cable, append on new strip)
- **Typography, Embedded Open-Source Fonts & Sheet Margin Tuning**
  - **6 embedded open-source fonts** (**Roboto**, **Roboto Condensed**, **Open Sans**, **DejaVu Sans**, **JetBrains Mono**, **DejaVu Serif**) embedded directly inside both the browser preview and exported 1:1 TrueType PDFs, plus standard PDF fonts (**Helvetica**, **Courier**, **Times**)
  - **Auto Fit (with configurable Max Cap)** and **Manual Fixed Size (`3.5–28 pt`)** controls
  - **Sheet Margins & Gaps Tuner** per part number (`mm` / `in`, Left/Top/Gap X/Gap Y, Auto-Center, Reset)
- **Exact 1:1 Vector PDF Export & Printer Calibration**
  - Pure JavaScript PDF 1.4 generator (`1 mm = 2.83464567 pt`) with embedded TrueType `/FontFile2` font subsets
  - **Start at Slot #** for reusing partially printed sheets without wasting stock
  - **X/Y mm Calibration Offsets** & **1:1 Printer Calibration Sheet PDF** (`100 × 100 mm` verification square + active sheet outlines)

## Usage

Open `index.html` directly in any modern browser, or host it on any static web host (such as GitHub Pages).

### Calibrating Your Laser Printer

1. Click **Calibration PDF** and print on plain copy paper at **Actual Size / 100%** (disable "Fit to Page").
2. Measure the center square with a ruler — it must equal `100.0 × 100.0 mm`.
3. Hold the plain paper behind a real label sheet against a bright light to check horizontal/vertical alignment.
4. Dial in **Sheet Margins & Gaps** (per part #) or **X/Y Offset (mm)** in **Format & Cal**, then export your final PDF with die-cut outlines disabled.

## Development & Tests

```bash
node build.mjs        # Rebuilds standalone index.html from src/fonts-data.js, src/engine.js, and src/app.js
node tests/verify.mjs # Validates all 32 presets, layout logic, embedded TrueType fonts, and PDF xref byte offsets
```

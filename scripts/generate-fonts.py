#!/usr/bin/env python3
"""
Generate compact ASCII-subsetted (U+0020..U+007E) open-source TrueType font data
for CableMark Studio. Produces src/fonts-data.js with:
  - Exact 1/1000 em glyph advance widths for ASCII 32..126 (from hmtx)
  - Exact PDF FontDescriptor metrics (ascent, descent, capHeight, bbox, flags, stemV)
  - Base64-encoded TrueType binary (used both for @font-face SVG preview and PDF /FontFile2)
"""

import base64
import io
import json
import os
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "src", "fonts-data.js")

FONT_SPECS = [
    {
        "id": "roboto",
        "label": "Roboto (Open Sans-Serif)",
        "cssName": "CMRoboto",
        "pdfName": "Roboto",
        "fallback": "ui-sans-serif, system-ui, Helvetica, Arial, sans-serif",
        "mono": False,
        "serif": False,
        "regular": "/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Regular.ttf",
        "bold": "/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Bold.ttf",
    },
    {
        "id": "roboto_cond",
        "label": "Roboto Condensed (Narrow — Patch/BIX)",
        "cssName": "CMRobotoCond",
        "pdfName": "RobotoCondensed",
        "fallback": "ui-sans-serif, system-ui, Helvetica, Arial, sans-serif",
        "mono": False,
        "serif": False,
        "regular": "/usr/share/fonts/truetype/roboto/unhinted/RobotoCondensed-Regular.ttf",
        "bold": "/usr/share/fonts/truetype/roboto/unhinted/RobotoCondensed-Bold.ttf",
    },
    {
        "id": "opensans",
        "label": "Open Sans (Humanist Sans)",
        "cssName": "CMOpenSans",
        "pdfName": "OpenSans",
        "fallback": "ui-sans-serif, system-ui, Helvetica, Arial, sans-serif",
        "mono": False,
        "serif": False,
        "regular": "/usr/share/fonts/truetype/open-sans/OpenSans-Regular.ttf",
        "bold": "/usr/share/fonts/truetype/open-sans/OpenSans-Bold.ttf",
    },
    {
        "id": "jetbrains",
        "label": "JetBrains Mono (Slashed 0)",
        "cssName": "CMJetBrainsMono",
        "pdfName": "JetBrainsMono",
        "fallback": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        "mono": True,
        "serif": False,
        "regular": "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf",
        "bold": "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf",
    },
    {
        "id": "dejavu",
        "label": "DejaVu Sans (Industrial Sans)",
        "cssName": "CMDejaVuSans",
        "pdfName": "DejaVuSans",
        "fallback": "ui-sans-serif, system-ui, Helvetica, Arial, sans-serif",
        "mono": False,
        "serif": False,
        "regular": "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "bold": "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    },
    {
        "id": "dejavu_serif",
        "label": "DejaVu Serif (Open Serif)",
        "cssName": "CMDejaVuSerif",
        "pdfName": "DejaVuSerif",
        "fallback": "ui-serif, Georgia, 'Times New Roman', serif",
        "mono": False,
        "serif": True,
        "regular": "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "bold": "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    },
]


def subset_and_extract(ttf_path, is_mono, is_serif, is_bold):
    opts = Options()
    opts.hinting = False
    opts.layout_features = []
    opts.drop_tables += [
        "GPOS", "GSUB", "GDEF", "DSIG", "kern", "hdmx", "LTSH",
        "VDMX", "gasp", "prep", "fpgm", "cvt ", "FFTM",
    ]
    opts.legacy_cmap = True  # preserve Mac Roman (1,0) & Win Unicode (3,1) cmaps for PDF readers
    font = TTFont(ttf_path)
    sub = Subsetter(opts)
    sub.populate(unicodes=list(range(32, 127)))
    sub.subset(font)

    upm = font["head"].unitsPerEm
    scale = 1000.0 / upm
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]

    widths = []
    for cp in range(32, 127):
        gname = cmap.get(cp)
        if gname and gname in hmtx.metrics:
            adv = hmtx.metrics[gname][0]
        else:
            adv = hmtx.metrics[".notdef"][0]
        widths.append(int(round(adv * scale)))

    hhea = font["hhea"]
    head = font["head"]
    os2 = font["OS/2"]
    ascent = int(round(hhea.ascent * scale))
    descent = int(round(hhea.descent * scale))
    cap_height = int(round(getattr(os2, "sCapHeight", int(upm * 0.72)) * scale))
    if cap_height <= 0:
        cap_height = 720
    bbox = [
        int(round(head.xMin * scale)),
        int(round(head.yMin * scale)),
        int(round(head.xMax * scale)),
        int(round(head.yMax * scale)),
    ]
    # PDF Flags: bit 1 = FixedPitch, bit 2 = Serif, bit 6 = Nonsymbolic (32)
    flags = 32 | (1 if is_mono else 0) | (2 if is_serif else 0)
    stem_v = 115 if is_bold else 80

    buf = io.BytesIO()
    font.save(buf)
    raw = buf.getvalue()
    b64 = base64.b64encode(raw).decode("ascii")
    return {
        "widths": widths,
        "ascent": ascent,
        "descent": descent,
        "capHeight": cap_height,
        "bbox": bbox,
        "flags": flags,
        "stemV": stem_v,
        "rawLen": len(raw),
        "ttfBase64": b64,
    }


def main():
    catalog = {}
    total_raw = 0
    for spec in FONT_SPECS:
        reg = subset_and_extract(spec["regular"], spec["mono"], spec["serif"], False)
        bold = subset_and_extract(spec["bold"], spec["mono"], spec["serif"], True)
        total_raw += reg["rawLen"] + bold["rawLen"]
        catalog[spec["id"]] = {
            "id": spec["id"],
            "label": spec["label"],
            "cssName": spec["cssName"],
            "pdfName": spec["pdfName"],
            "fallback": spec["fallback"],
            "mono": spec["mono"],
            "serif": spec["serif"],
            "regular": reg,
            "bold": bold,
        }
        print(f"Subsetted {spec['id']}: reg={reg['rawLen']}B, bold={bold['rawLen']}B")

    js = (
        "/* Auto-generated by scripts/generate-fonts.py — ASCII-subsetted open-source fonts */\n"
        "(function (root, factory) {\n"
        "  if (typeof module === 'object' && module.exports) {\n"
        "    module.exports = factory();\n"
        "  } else {\n"
        "    root.CableMarkFonts = factory();\n"
        "  }\n"
        "})(typeof globalThis !== 'undefined' ? globalThis : this, function () {\n"
        "  'use strict';\n"
        f"  return {json.dumps(catalog, separators=(',', ':'))};\n"
        "});\n"
    )
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write(js)
    print(f"Wrote {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes; raw TTF total {total_raw:,} bytes)")


if __name__ == "__main__":
    main()

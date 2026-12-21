import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fontsCode = fs.readFileSync(path.join(__dirname, 'src', 'fonts-data.js'), 'utf8');
const engineCode = fs.readFileSync(path.join(__dirname, 'src', 'engine.js'), 'utf8');
const appCode = fs.readFileSync(path.join(__dirname, 'src', 'app.js'), 'utf8');

function buildHtml({ includeStandaloneThemeTokens }) {
  const standaloneCss = includeStandaloneThemeTokens
    ? `<style>
    :root {
      --background: #F4F5F7;
      --card: #FFFFFF;
      --border: #E2E8F0;
      --foreground: #0F172A;
      --muted-foreground: #64748B;
      --primary: #D97706;
      --primary-foreground: #FFFFFF;
      --accent: #F1F5F9;
      --link: #0284C7;
      --success: #16A34A;
      --error: #DC2626;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --background: #0B0F17;
        --card: #111827;
        --border: #1F2937;
        --foreground: #F8FAFC;
        --muted-foreground: #94A3B8;
        --primary: #F59E0B;
        --primary-foreground: #0F172A;
        --accent: #1E293B;
        --link: #38BDF8;
        --success: #22C55E;
        --error: #EF4444;
      }
    }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  </style>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CableMark Studio — Structured Cabling Label Designer & 1:1 PDF Printer</title>
  <meta name="description" content="Browser-based structured cabling label designer inspired by Silver Fox Belden LabelFlex with 1:1 vector PDF export, printer calibration, and Excel/CSV paste." />
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>
  ${standaloneCss}
</head>
<body class="bg-[var(--background)] text-[var(--foreground)] antialiased m-0 p-0">
  <div id="app-root"></div>
  <script>
${fontsCode}
  </script>
  <script>
${engineCode}
  </script>
  <script>
${appCode}
  </script>
</body>
</html>
`;
}

// Write standalone workspace index.html (works offline in any browser)
fs.writeFileSync(path.join(__dirname, 'index.html'), buildHtml({ includeStandaloneThemeTokens: true }), 'utf8');

// Also write artifact-ready HTML to scratch so we can verify or inspect it cleanly
const artifactReady = buildHtml({ includeStandaloneThemeTokens: false });
fs.writeFileSync(path.join(__dirname, 'dist-artifact.html'), artifactReady, 'utf8');

console.log('Built index.html and dist-artifact.html successfully.');

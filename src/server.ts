import express from 'express';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = 4010;
const REPORTS_DIR = path.resolve('reports');

// Ensure reports directory exists so the index route doesn't fail on first run
if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

app.use('/reports', express.static(REPORTS_DIR, { extensions: ['html', 'md', 'json', 'png'] }));

app.get('/', async (_req, res) => {
  try {
    const entries = await fs.promises.readdir(REPORTS_DIR, { withFileTypes: true });
    const runs = entries.filter(e => e.isDirectory()).map(e => e.name).sort().reverse();

    const items = await Promise.all(runs.map(async run => {
      const runDir = path.join(REPORTS_DIR, run);
      const desktopAbove = fs.existsSync(path.join(runDir, 'desktop-above-the-fold.png'));
      const mobileAbove = fs.existsSync(path.join(runDir, 'mobile-above-the-fold.png'));
      const hasDesktopReport = fs.existsSync(path.join(runDir, 'analysis-desktop.md'));
      const hasMobileReport = fs.existsSync(path.join(runDir, 'analysis-mobile.md'));
      return `
<li>
  <strong>${run}</strong>
  <ul>
    ${hasDesktopReport ? `<li><a href="/reports/${run}/analysis-desktop.md" target="_blank">analysis-desktop.md</a></li>` : ''}
    ${hasMobileReport ? `<li><a href="/reports/${run}/analysis-mobile.md" target="_blank">analysis-mobile.md</a></li>` : ''}
    ${desktopAbove ? `<li><a href="/reports/${run}/desktop-above-the-fold.png" target="_blank">desktop above-the-fold</a></li>` : ''}
    ${mobileAbove ? `<li><a href="/reports/${run}/mobile-above-the-fold.png" target="_blank">mobile above-the-fold</a></li>` : ''}
    <li><a href="/reports/${run}/lighthouse-mobile.json" target="_blank">lighthouse-mobile.json</a></li>
    <li><a href="/reports/${run}/lighthouse-desktop.json" target="_blank">lighthouse-desktop.json</a></li>
  </ul>
</li>`;
    }));

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>CRO Analyzer Reports</title></head>
<body>
  <h1>CRO Analyzer Reports</h1>
  <p>Serving from ${REPORTS_DIR}</p>
  <ul>
    ${items.join('\n')}
  </ul>
  ${items.length === 0 ? '<p>No reports yet. Run <code>npm run analyze -- --url \"https://example.com\"</code> to generate one.</p>' : ''}
</body>
</html>`);
  } catch (e: any) {
    res.status(500).send(e?.message || 'Error');
  }
});

app.listen(PORT, () => {
  console.log(`CRO Analyzer server listening on http://localhost:${PORT}`);
});





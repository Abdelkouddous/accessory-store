// Render the portfolio frames to PNG: node docs/portfolio/src/render.js  (needs Playwright)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const dir = __dirname, out = path.join(dir, '..');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2 });
  for (const f of ['01-cover', '02-architecture', '03-business-rules', '04-api-docs', '05-quality']) {
    await p.goto('file://' + path.join(dir, f + '.html'), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(out, f + '.png') });
    console.log('✓', f);
  }
  await b.close();
})();

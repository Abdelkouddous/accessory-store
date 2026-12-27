// Render the portfolio frames and the README cover to PNG: node docs/portfolio/src/render.js  (needs Playwright)
// The frames use real screenshots from docs/screenshots/ (sample data from the seed).
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const dir = __dirname, out = path.join(dir, '..');
  const only = process.argv[2]; // e.g. readme-cover
  const jobs = [
    ...['01-cover', '02-storefront', '03-admin', '04-architecture', '05-quality'].map((f) => [f, 1600, 1200, path.join(out, f + '.png')]),
    ['readme-cover', 1280, 640, path.join(out, '..', 'cover.png')],
  ];
  const b = await chromium.launch();
  for (const [f, width, height, file] of jobs.filter(([f]) => !only || f === only)) {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await p.goto('file://' + path.join(dir, f + '.html'), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: file });
    await p.close();
    console.log('✓', path.relative(process.cwd(), file));
  }
  await b.close();
})();

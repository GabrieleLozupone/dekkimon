// Renders the 3D Deck at rest into assets/deck-frame.webp (1600 px) and deck-frame@2x.webp
// (3200 px, for HiDPI screens): the image shown before the model loads, without WebGL, and in the
// screen tour and install page. Run it after changing the model or its
// materials, with the site built and served:
//
//   npm run build && python3 -m http.server 8770 -d ../dist/website &
//   npm i --no-save playwright
//   node tools/deck-poster.mjs http://localhost:8770/
//
// It renders in Google Chrome with the GPU (Playwright's channel 'chrome'): headless Chromium's
// software rendering adds compositing artefacts the real page doesn't have.
//
// Needs cwebp (libwebp) on the PATH. Then build again, so the site ships the new poster.

import { execFileSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import('playwright');
const here = fileURLToPath(new URL('.', import.meta.url));
const url = process.argv[2] ?? 'http://localhost:8770/';
const png = path.join(await mkdtemp(path.join(tmpdir(), 'deck-poster-')), 'deck.png');

const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu', ...gpu] });
const page = await browser.newPage({ viewport: { width: 1700, height: 1100 }, deviceScaleFactor: 2 });
await page.goto(url);
// Past the hero's own pixel budget (src/deck3d.js): the still is rendered once, at 2x.
await page.locator('#portal-preview').evaluate(stage => { stage.dataset.ratio = '2'; });
await page.addStyleTag({
  content: `html, body, .hero { background: transparent !important; }
    .hero-light, .portal-frame, .hero-actions, .site-header, .hero-head, .deck-stage::before, .deck-stage::after { display: none !important; }
    .deck-stage { width: 1600px !important; mask-image: none !important; }
    .deck-scene { margin-top: 0 !important; }`,
});
await page.waitForSelector('#portal-preview[data-3d]');
await page.waitForTimeout(1500);
await page.locator('#portal-preview').screenshot({ path: png, omitBackground: true });
await browser.close();

for (const [name, width, quality] of [['deck-frame.webp', 1600, 80], ['deck-frame@2x.webp', 3200, 76]]) {
  const out = path.join(here, '..', 'assets', name);
  execFileSync('cwebp', ['-quiet', '-q', String(quality), '-alpha_q', '90', '-m', '6', '-resize', String(width), String(width * 19 / 40), png, '-o', out]);
  console.log(`Wrote ${path.relative(process.cwd(), out)}`);
}

// Draws site/assets/enigma.webp, the picture for browsers without WebGL, from the real scene:
//   node tools/fallback-image.mjs
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = fileURLToPath(new URL('../site/', import.meta.url));
const server = createServer(site);
await new Promise((resolve) => server.listen(0, resolve));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await tab.goto(`http://localhost:${server.address().port}/?tier=desktop`);
await tab.addStyleTag({ content: '#stage { --covered: 0px !important; }' });
await tab.waitForFunction(() => performance.getEntriesByName('model-ready').length, null, { timeout: 90000, polling: 200 });
await tab.evaluate(() => window.enigma.finishIntro()); // the full model waits for the end of the intro
await tab.waitForFunction(() => performance.getEntriesByName('model-full').length, null, { timeout: 90000, polling: 200 });
const picture = await tab.evaluate(() => new Promise((resolve) => {
  const viewer = window.enigma;
  viewer.resetView();
  // Listeners run right after drawing, while the canvas still holds the picture.
  let frames = 0;
  viewer.frameListeners.add(() => {
    frames += 1;
    if (frames === 10) resolve(viewer.renderer.domElement.toDataURL('image/webp', 0.8));
  });
}));
const bytes = Buffer.from(picture.split(',')[1], 'base64');
await writeFile(`${site}assets/enigma.webp`, bytes);
console.log(`enigma.webp ${(bytes.length / 1000).toFixed(0)} KB`);
await browser.close();
server.close();

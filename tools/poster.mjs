// The very first frame as a small picture: node tools/poster.mjs (needs Playwright, and the
// site running: npm run build && npm start). CSS shows it until the 3D canvas has drawn the same.
// Run it again when stand-in.js, the first moment in intro.js or the home view changes.
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const address = process.argv[2] ?? 'http://localhost:8080/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// Phone width, so the menu does not shift the picture. Square: see #stage in style.css.
const page = await browser.newPage({ viewport: { width: 800, height: 580 } });
await page.route('**/*.glb*', () => {}); // they never arrive: only the plain box
await page.goto(address);
await page.waitForFunction(() => window.enigma?.renderer.domElement.height === 580);
const picture = await page.evaluate(() => {
  window.enigma.previewIntro(0);
  const { domElement: canvas } = window.enigma.renderer;
  const square = Object.assign(document.createElement('canvas'), { width: canvas.height, height: canvas.height });
  square.getContext('2d').drawImage(canvas, (canvas.height - canvas.width) / 2, 0);
  return square.toDataURL('image/webp', 0.95);
});
await browser.close();
const file = new URL('../site/assets/first-frame.webp', import.meta.url);
const bytes = Buffer.from(picture.split(',')[1], 'base64');
await writeFile(file, bytes);
console.log(`first-frame.webp ${bytes.length} bytes`);

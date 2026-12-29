// Counts what a visitor downloads and what one frame costs, in a headless browser.
//   node tools/measure.mjs <folder to serve> <page path> <output.json> [screenshot prefix]
// Frame rate is not measured here: without a video card it would say nothing about a real device.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createServer } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, page, output, shots] = process.argv.slice(2);
const PROFILES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const kind = (file) => (/\.glb$|table-/.test(file) ? 'model' : /basis|draco/i.test(file) ? 'decoders' : 'page');

// The same counting code for every version of the site, whatever its files are called. Counting needs no
// three.js, which a built site does not offer under that name.
const source = await readFile(new URL('../site/js/perf.js', import.meta.url), 'utf8');
const perf = `data:text/javascript,${encodeURIComponent(source.replace(/^import .* from 'three';$/m, ''))}`;
const results = {};
for (const [name, profile] of Object.entries(PROFILES)) {
  const sent = {};
  const server = createServer(folder, { onSent: (file, bytes, unpacked) => { sent[file] = { bytes, unpacked }; } });
  await new Promise((resolve) => server.listen(0, resolve));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const tab = await (await browser.newContext(profile)).newPage();
  const errors = [];
  tab.on('pageerror', (error) => errors.push(String(error)));
  tab.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await tab.goto(`http://localhost:${server.address().port}${page}`);
  await tab.waitForFunction(() => performance.getEntriesByName('model-ready').length || document.body.classList.contains('no-3d'), null, { timeout: 400000, polling: 500 });
  // The full version follows the first one after the intro, if the site has two.
  await tab.evaluate(() => window.enigma?.finishIntro());
  await tab.waitForFunction(() => !performance.getEntriesByName('first-downloaded').length || performance.getEntriesByName('model-full').length, null, { timeout: 200000, polling: 500 });
  // One resting frame, drawn by hand so that the slow software renderer is not kept busy.
  const frame = await tab.evaluate(async (perfPath) => {
    const { counters } = await import(perfPath);
    const viewer = window.enigma;
    const nextFrame = () => new Promise((resolve) => {
      const done = () => { viewer.frameListeners.delete(done); resolve({ ...viewer.renderer.info.render }); };
      viewer.frameListeners.add(done);
      viewer.turn(0);
    });
    await nextFrame();
    const quiet = await nextFrame();
    // The same frame while a part moves, when the shadows are drawn again.
    viewer.renderer.shadowMap.needsUpdate = true;
    const { calls, triangles } = await nextFrame();
    viewer.setActive(false);
    const { textureBytes } = counters(viewer);
    const { geometries, textures } = viewer.renderer.info.memory;
    return { calls: quiet.calls, triangles: quiet.triangles, withShadows: { calls, triangles }, textureBytes: Math.round(textureBytes), geometries, textures, programs: viewer.renderer.info.programs.length };
  }, perf);
  if (shots) {
    await mkdir(path.dirname(shots), { recursive: true });
    await tab.screenshot({ path: `${shots}-${name}.png`, timeout: 120000 });
  }
  const visit = { ...sent };
  const address = tab.url();
  await tab.close();
  // Time to the first text and picture on a phone network: 10 Mbit/s, 100 ms there and back.
  const slow = await (await browser.newContext(profile)).newPage();
  const network = await slow.context().newCDPSession(slow);
  await network.send('Network.enable');
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 10e6 / 8, uploadThroughput: 3e6 / 8 });
  await slow.goto(address, { waitUntil: 'commit' });
  const firstPaint = await slow.waitForFunction(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime, null, { polling: 200, timeout: 20000 })
    .then((value) => value.jsonValue(), () => null); // null: nothing in 20 seconds
  const bytes = { untilOpen: 0, page: 0, decoders: 0, model: 0, total: 0, totalUnpacked: 0 };
  for (const [file, size] of Object.entries(visit)) {
    bytes[kind(file)] += size.bytes;
    bytes.total += size.bytes;
    // With two versions of the machine the large one comes after the case is open.
    if (!(visit['/assets/enigma-first.glb'] && /enigma-desktop/.test(file))) bytes.untilOpen += size.bytes;
    bytes.totalUnpacked += size.unpacked;
  }
  results[name] = { bytes, frame, firstPaint: firstPaint && Math.round(firstPaint), files: visit, errors };
  console.log(name, JSON.stringify({ bytes, frame, firstPaint, errors }));
  await browser.close();
  server.close();
}
await writeFile(output, `${JSON.stringify(results, null, 2)}\n`);

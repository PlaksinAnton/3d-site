// Pictures of the source and of a built file from the same places, side by side.
//   node compare.mjs mobile|desktop [view,view...] [flat|lit|dark]
//   node compare.mjs case closed [light]: the closed case next to the closed model
// Needs Playwright with Chromium. Pictures go to out/: compare-* has both, new-* only the built file.
import { keyStroke } from '../../site/js/stroke.js';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import http from 'node:http';
import sharp from 'sharp';
import { SOURCE } from './source.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [variant = 'mobile', views = 'home,keys,rotors,half', light = 'flat'] = process.argv.slice(2);
const REPO = new URL('../../', import.meta.url).pathname;
const BUILT = (name) => `${REPO}site/assets/enigma-${name}.glb`;
const three = '/tools/model/node_modules/three';

const html = `<!doctype html><body style="margin:0"><script type="importmap">{"imports":{"three":"${three}/build/three.module.js","three/addons/":"${three}/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const deg = Math.PI / 180, libs = '${three}/examples/jsm/libs/';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1100, 800); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1100 / 800, .02, 30);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
const [environment, key, back] = { flat: [.6, 2.2, 0], lit: [.1, 4, .5], dark: [.12, 0, 1.5] }['${light}'];
scene.environmentIntensity = environment;
const lamp = new THREE.DirectionalLight(0xffe2bd, key); lamp.position.set(.4, 1.2, .8); lamp.castShadow = true;
Object.assign(lamp.shadow.camera, { left: -.5, right: .5, top: .5, bottom: -.5 }); lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.normalBias = .002;
const cold = new THREE.DirectionalLight(0xc9d0d8, back); cold.position.set(-.5, .3, -1);
const table = new THREE.Mesh(new THREE.BoxGeometry(1.7, .04, 1.2), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: .8 }));
table.position.y = -.02; table.receiveShadow = true;
scene.add(lamp, cold, table);
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(libs + 'draco/gltf/'))
  .setKTX2Loader(new KTX2Loader().setTranscoderPath(libs + 'basis/').detectSupport(renderer)).setMeshoptDecoder(MeshoptDecoder);
const model = (await loader.loadAsync('/model.glb')).scene; scene.add(model);
if (new URLSearchParams(location.search).has('built')) (await import('/site/js/materials.js')).tuneMaterials(model);
else model.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.material.transparent && !o.material.transmission; } });
// angle round, angle down, distance, target, lid, flap, cover, shield, press
const STROKE = ${JSON.stringify(Array.from({ length: 11 }, (_, t) => keyStroke(t / 10)))};
const VIEWS = {
  home: [.5, 1.047, 1.45, [0, .15, .01], 1, 1, 0], hinge: [.35, .95, .34, [.03, .01, .165], 1, 1, 0], corner: [.75, 1.25, .22, [.135, .11, .16], 0, 0, 0], ajar: [.6, 1.2, .4, [.05, .03, .165], 1, .5, 0], digits: [.25, .72, .07, [-.02, .11, -.045], 1, 1, 1],
  front: [0, .9, .75, [0, .08, .05], 1, 1, 0], keys: [.3, .75, .33, [0, .11, .08], 1, 1, 0],
  plugs: [.15, 1.35, .42, [0, .045, .17], 1, 1, 0], lid: [0, 1.35, .5, [0, .26, -.2], 1, 1, 0], back: [2.7, 1.1, 1, [0, .12, 0], 1, 1, 0],
  rotors: [.25, .72, .42, [-.015, .09, -.07], 1, 1, 1], under: [.2, .9, .45, [0, .18, -.15], 1, 1, 1],
  flap: [.1, 1.4, .6, [0, .05, .2], 1, 1, 0],
  wall: [1.35, 1.25, .32, [.14, .06, .02], 1, 1, 0], near: [1.45, 1.35, .2, [.14, .055, .03], 1, 1, 0], bolts: [.4, .5, .08, [.112, .105, .02], 1, 1, 0],
  drums: [.45, .8, .13, [-.02, .115, -.06], 1, 1, 1], keytops: [.3, .8, .11, [.02, .12, .09], 1, 1, 0],
  top: [0, .5, .62, [0, .1, -.02], 1, 1, 0], dial: [.1, .5, .2, [.08, .105, -.04], 1, 1, 0], step: [1.2, 1.1, .3, [.03, .1, .1], 1, 1, 0], left: [-.5, .7, .26, [-.09, .08, -.08], 1, 1, 1], board: [.3, .55, .2, [.095, .085, -.045], 1, 1, 1], inlid: [0, 1.32, .75, [0, .28, -.21], 1, 1, 0], stay: [1, 1.1, .5, [.12, .16, -.13], 1, 1, 0], stayhalf: [1, 1.1, .5, [.12, .16, -.13], .5, 1, 0], lock: [.2, 1.1, .3, [0, .08, .17], 0, 0, 0], corner2: [-.5, 1, .35, [-.12, .06, .19], 1, 1, 0], rear: [2.9, 1.1, .7, [0, .08, -.1], 0, 0, 0], shield: [.3, .6, .22, [-.015, .11, -.07], 1, 1, 0], shieldup: [.3, .6, .25, [-.015, .11, -.07], 1, 1, 0, 1], frame: [0, 1.45, .3, [0, .035, .1], 1, 1, 0, 0, 1],
  strokeA: [2.2, .75, .15, [.03, .07, -.11], 2.2, 1, 2.2], strokeB: [2.2, .75, .15, [.03, .07, -.11], 2.2, 1, 2.2, 0, 10], strokeC: [2.2, .75, .15, [.03, .07, -.11], 2.2, 1, 2.2, 0, 5], down: [.9, 1.15, .2, [.0, .11, .1], 1, 1, 0, 0, 10], notch: [.2, .35, .13, [.0, .1, -.08], 1, 1, 1], dots: [.15, .5, .1, [-.02, .1, -.06], 1, 1, 1],
  sill: [.15, 1.45, .1, [.02, .012, .175], 0, 0, 0], sheet: [.5, .75, .09, [-.06, .108, -.03], 1, 1, 0], catch: [.15, 1.35, .24, [-.005, .43, -.265], 1, 1, 0], tests: [.2, .7, .11, [.095, .085, .015], 1, 1, 1], finger: [-.35, .7, .16, [-.085, .1, -.09], 1, 1, 1],
  pawls: [.35, .42, .2, [0, .07, -.125], 1, 1, 1], pawls2: [.75, .95, .2, [.0, .06, -.125], 1, 1, 1], pawls3: [2.6, .6, .28, [0, .07, -.12], 1, 1, 1], mask: [.3, 1.3, .32, [0, .24, -.17], 1, 1, 1], mask2: [.35, 1.55, .13, [.05, .27, -.17], 1, 1, 1], hook: [1.2, 1.2, .1, [.14, .1, .06], 1, 1, 0], lamps: [0, .55, .3, [0, .09, .02], 1, 1, 1],
  bulbs: [.4, .9, .09, [.02, .095, .0], 1, 1, 1], plaque: [0, 1.45, .75, [0, .26, -.2], 1, 1, 0],
  half: [.5, 1, .6, [0, .12, 0], .5, .5, 0], wires: [1.9, .75, .13, [.062, .085, -.07], 1, 1, 1], wires2: [.9, .5, .16, [.07, .07, -.05], 1, 1, 1], letterb: [.1, .75, .07, [-.087, .1, -.055], 1, 1, 1], lay: [0, .85, .33, [0, .02, .175], 1, 1, 0], low2: [-.45, 1.2, .13, [.085, .03, .165], 1, 1, 0], low: [.5, 1.25, .16, [.03, .025, .165], 1, 1, 0], slots: [.12, .6, .2, [-.01, .12, -.07], 1, 1, 0], cover: [.5, 1, .6, [0, .12, 0], 1, .5, .5], closed: [.6, 1.1, 1, [0, .08, 0], 0, 0, 0], latch: [.2, 1, .45, [0, .12, .12], 0, 0, 0],
};
const { createStay } = await import('/site/js/linkages.js');
const stays = model.getObjectByName('Lid_Stay_L') && ['L', 'R'].map((side) => { model.getObjectByName('Case_Lid').rotation.x = 0; return createStay(model, side); });
window.shoot = (name) => {
  const [theta, phi, distance, target, lid, flap, cover, shield = 0, press = 0] = VIEWS[name], node = (n) => model.getObjectByName(n);
  if (node('Case_Lid')) {
    node('Case_Lid').rotation.x = -105 * deg * lid; node('Case_Flap').rotation.x = 90 * deg * flap; node('Cover').rotation.x = -100 * deg * cover;
    if (node('Rotor_Shield')) node('Rotor_Shield').rotation.x = -100 * deg * shield;
    stays?.forEach((set) => set());
    for (let i = 1; i < 7; i++) node('Cable_' + i).visible = flap === 1;
  }
  // A press of the key S in tenths; the left pawl finds no notch.
  const pose = STROKE[press], turn = (n, x) => { if (node(n)) node(n).rotation.x = x; };
  turn('Step_Frame', pose.frame); turn('Pawl_Left', pose.slide);
  for (const side of ['Middle', 'Right']) { turn('Pawl_' + side, pose.pawl); turn('Rotor_' + side, pose.rotor); }
  node('Key_All')?.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    const m = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const e = m.elements; if (Math.abs(e[12] + .06) < .001 && Math.abs(e[14] - .098) < .001) { mesh.userData.up ??= e[13]; e[13] = mesh.userData.up - pose.drop / 1000; mesh.setMatrixAt(i, m); } }
    mesh.instanceMatrix.needsUpdate = true;
  });
  const at = new THREE.Vector3(...target);
  camera.position.setFromSphericalCoords(distance, phi, theta).add(at); camera.lookAt(at);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
window.info = () => { renderer.info.autoReset = true; return renderer.info.render; };
window.ready = true;
</script>`;

const types = { '.js': 'text/javascript', '.wasm': 'application/wasm' };
async function shoot(file) {
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    try {
      const body = url === '/' ? html : readFileSync(url === '/model.glb' ? file : REPO + url);
      response.writeHead(200, { 'content-type': url === '/' ? 'text/html' : types[extname(url)] ?? 'application/octet-stream' });
      response.end(body);
    } catch { response.writeHead(404); response.end(); }
  }).listen(0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  page.on('pageerror', (error) => console.error(error.message));
  await page.goto(`http://localhost:${server.address().port}/${file === SOURCE ? '' : '?built'}`);
  await page.waitForFunction('window.ready', null, { timeout: 90000 });
  const pictures = [];
  for (const view of views.split(',')) pictures.push(Buffer.from((await page.evaluate((name) => window.shoot(name), view)).split(',')[1], 'base64'));
  await browser.close();
  server.close();
  return pictures;
}

const [before, after] = await Promise.all([shoot(variant === 'case' ? BUILT('desktop') : SOURCE), shoot(BUILT(variant))]);
mkdirSync(new URL('out/', import.meta.url), { recursive: true });
for (const [i, view] of views.split(',').entries()) {
  const [a, b] = await Promise.all([before[i], after[i]].map((picture) => sharp(picture).removeAlpha().raw().toBuffer()));
  let far = 0;
  for (let p = 0; p < a.length; p += 3) if (Math.abs(a[p] + a[p + 1] + a[p + 2] - b[p] - b[p + 1] - b[p + 2]) > 120) far++;
  const file = new URL(`out/compare-${variant}-${light}-${view}.jpg`, import.meta.url).pathname;
  await sharp(after[i]).jpeg({ quality: 92 }).toFile(file.replace('compare-', 'new-'));
  await sharp({ create: { width: 2200, height: 800, channels: 3, background: '#000' } })
    .composite([{ input: before[i], left: 0, top: 0 }, { input: after[i], left: 1100, top: 0 }]).jpeg({ quality: 88 }).toFile(file);
  console.log(view, `${((far / (a.length / 3)) * 100).toFixed(2)} % of pixels differ by more than 40 levels`, file);
}

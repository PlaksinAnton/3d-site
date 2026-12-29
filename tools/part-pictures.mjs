// Pictures for the page "How it's built" and the places of the numbers on them.
//   node tools/part-pictures.mjs [picture,picture...] [--from <other checkout>] [--check]
// Run it again after every change of the model: it draws site/assets/parts/*.webp and moves the numbers
// in site/index.html to where the parts are now. --check only writes copies with the numbers to out/.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from './serve.mjs';
import { PICTURES } from './part-pictures.data.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const from = args.includes('--from') ? path.resolve(args.splice(args.indexOf('--from'), 2)[1]) : root;
const check = args.includes('--check');
const wanted = args.find((arg) => !arg.startsWith('--'))?.split(',') ?? Object.keys(PICTURES);
const [WIDTH, HEIGHT] = [1200, 900];

const stage = `<!doctype html><body style="margin:0"><script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from '/vendor/three/loaders/GLTFLoader.js';
import { KTX2Loader } from '/vendor/three/loaders/KTX2Loader.js';
import { MeshoptDecoder } from '/vendor/three/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from '/vendor/three/RoomEnvironment.js';
import { tuneMaterials } from '/js/materials.js';
import { createStay } from '/js/linkages.js';
const DEG = Math.PI / 180;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2);
renderer.setSize(${WIDTH}, ${HEIGHT});
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, ${WIDTH / HEIGHT}, 0.02, 30);
scene.background = new THREE.Color(0x0d0b09);
scene.fog = new THREE.Fog(0x0d0b09, 1, 2);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const lamp = new THREE.DirectionalLight(0xffe2bd, 3); // warm, from the upper right, as the lamp of the site
lamp.castShadow = true;
lamp.shadow.mapSize.set(4096, 4096);
lamp.shadow.normalBias = 0.001;
Object.assign(lamp.shadow.camera, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45 });
lamp.position.set(0.5, 1.2, 0.7);
const cold = new THREE.DirectionalLight(0xc9d0d8, 0.7);
cold.position.set(-0.6, 0.5, -0.8);
const table = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ color: 0x1d140d, roughness: 0.95 }));
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(lamp, cold, table);
const loader = new GLTFLoader().setKTX2Loader(new KTX2Loader().setTranscoderPath('/vendor/three/libs/basis/').detectSupport(renderer)).setMeshoptDecoder(MeshoptDecoder);
const model = (await loader.loadAsync('/assets/enigma-desktop.glb')).scene;
scene.add(model);
tuneMaterials(model);
const node = (name) => model.getObjectByName(name);
const stays = ['L', 'R'].map((side) => createStay(model, side));
window.shoot = ({ camera: [turn, down, distance, target], open = {}, hide = [], ground = 0, light = 0.35, move = {}, marks }) => {
  const at = new THREE.Vector3(...target).divideScalar(1000);
  node('Case_Lid').rotation.x = -105 * DEG * (open.lid ?? 1);
  node('Case_Flap').rotation.x = 90 * DEG * (open.flap ?? 1);
  node('Cover').rotation.x = -100 * DEG * (open.cover ?? 0);
  node('Rotor_Shield').rotation.x = -100 * DEG * (open.shield ?? 0);
  for (const stay of stays) stay();
  const moved = Object.entries(move).map(([name, [x, y, z, ...turns]]) => {
    const part = node(name), rest = part.clone(false);
    part.position.add(new THREE.Vector3(x, y, z).divideScalar(1000));
    part.rotation.set(...turns.map((turn) => turn * DEG), 'YXZ');
    return () => { part.position.copy(rest.position); part.rotation.copy(rest.rotation); };
  });
  model.traverse((object) => { object.visible = true; });
  for (let i = 1; i < 7; i++) node('Cable_' + i).visible = (open.flap ?? 1) === 1;
  model.traverse((object) => { if (hide.some((name) => object.name === name || object.material?.name === name)) object.visible = false; });
  scene.environmentIntensity = light;
  table.position.y = ground / 1000;
  camera.position.setFromSphericalCoords(distance / 1000, down * DEG, turn * DEG).add(at);
  camera.lookAt(at);
  scene.fog.near = distance / 1000 + 0.3; scene.fog.far = distance / 1000 + 1.3;
  scene.updateMatrixWorld(true);
  renderer.render(scene, camera);
  const small = Object.assign(document.createElement('canvas'), { width: ${WIDTH}, height: ${HEIGHT} });
  const pen = small.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(renderer.domElement, 0, 0, ${WIDTH}, ${HEIGHT});
  // A place is x, y, z in mm; with the name of a node in front it counts from there and moves with it.
  const places = Object.fromEntries(Object.entries(marks).map(([id, place]) => {
    const [owner, ...xyz] = typeof place[0] === 'string' ? place : ['Enigma', ...place];
    const point = node(owner).localToWorld(new THREE.Vector3(...xyz).divideScalar(1000));
    point.project(camera);
    return [id, [(point.x + 1) * 50, (1 - point.y) * 50]];
  }));
  const picture = small.toDataURL('image/webp', 0.82);
  for (const back of moved) back();
  return { picture, places };
};
window.ready = true;
</script>`;

const site = createServer(path.join(from, 'site'), { compress: false });
const server = (await import('node:http')).createServer((request, response) => {
  if (request.url === '/stage') return response.writeHead(200, { 'content-type': 'text/html' }).end(stage);
  site.emit('request', request, response);
});
await new Promise((resolve) => server.listen(0, resolve));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function openStage() {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  tab.on('pageerror', (error) => console.error(error.message));
  await tab.goto(`http://localhost:${server.address().port}/stage`);
  await tab.waitForFunction('window.ready', null, { timeout: 180000 });
  return tab;
}

const page = path.join(root, 'site/index.html');
let html = await readFile(page, 'utf8');
const folder = path.join(root, check ? 'out' : 'site/assets/parts');
await mkdir(folder, { recursive: true });
async function draw(tab, name) {
  const { picture, places } = await tab.evaluate((shot) => window.shoot(shot), PICTURES[name]);
  const bytes = Buffer.from(picture.split(',')[1], 'base64');
  await writeFile(path.join(folder, `${name}.webp`), bytes);
  console.log(`${name} ${(bytes.length / 1000).toFixed(0)} KB`);
  for (const [id, [x, y]] of Object.entries(places)) {
    if (x < 2 || x > 98 || y < 2 || y > 98) console.warn(`  ${id} is outside the picture`);
    if (check) continue;
    const mark = new RegExp(`(data-mark="${name}-${id}" style=")[^"]*`);
    if (!mark.test(html)) throw new Error(`index.html has no number for ${name}-${id}`);
    html = html.replace(mark, `$1left:${x.toFixed(1)}%;top:${y.toFixed(1)}%`);
  }
  if (check) {
    const marked = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    await marked.setContent(`<body style="margin:0"><img src="${picture}" width="${WIDTH}">${Object.entries(places).map(([id, [x, y]]) => `<b style="position:absolute;left:${x}%;top:${y}%;font:700 15px sans-serif;background:#ff0;padding:1px 4px;translate:-50% -50%">${id}</b>`).join('')}`);
    await marked.screenshot({ path: path.join(folder, `${name}-marked.png`) });
    await marked.close();
  }
}
const tab = await openStage();
for (const name of wanted) await draw(tab, name);
if (!check) await writeFile(page, html);
await browser.close();
server.close();

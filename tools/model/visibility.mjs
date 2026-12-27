// Finds triangles nobody can see: draws every triangle in its own colour from many camera
// places and lid positions, then reads the pixels back. Writes hidden.json, used by build.mjs.
// Needs Playwright with Chromium. Run again only if the source model or the camera limits change.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { readSource } from './source.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { parts, groups } = await readSource();
// Glass is looked through, so it does not hide anything here. Text is always kept.
const SKIP = /Glass|Filter|Paint_White|Ink_Black|Film_Letters/;

const soup = {};
let next = 1;
for (const part of parts) {
  if (SKIP.test(part.material)) continue;
  part.first = next;
  const list = (soup[part.group] ??= { position: [], id: [] });
  for (const v of part.index) list.position.push(part.position[v * 3], part.position[v * 3 + 1], part.position[v * 3 + 2]);
  for (let t = 0; t < part.index.length / 3; t++, next++) for (let k = 0; k < 3; k++) list.id.push(next & 255, (next >> 8) & 255, next >> 16);
}

const page3d = `<!doctype html><script type="importmap">{"imports":{"three":"/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
const SIZE = 1000;
const renderer = new THREE.WebGLRenderer({ antialias: false });
const target = new THREE.WebGLRenderTarget(SIZE, SIZE);
const material = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
  vertexShader: 'attribute vec3 id; varying vec3 c; void main(){ c = id; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }' });
const scene = new THREE.Scene(); const nodes = {};
const groups = await (await fetch('/groups')).json();
for (const [name, g] of Object.entries(groups)) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(await (await fetch('/position/' + name)).arrayBuffer()), 3));
  geometry.setAttribute('id', new THREE.BufferAttribute(new Uint8Array(await (await fetch('/id/' + name)).arrayBuffer()), 3, true));
  const mesh = nodes[name] = new THREE.Mesh(geometry, material);
  mesh.position.set(...g.translation); mesh.quaternion.set(...g.rotation); mesh.frustumCulled = false; scene.add(mesh);
}
const camera = new THREE.PerspectiveCamera(32, 1, .01, 10);
const pixels = new Uint8Array(SIZE * SIZE * 4), seen = new Uint32Array(${next});
const deg = Math.PI / 180;
window.look = ({ lid, flap, cover, cables, spin }, at, theta, phi, distance) => {
  nodes.Case_Lid.rotation.x = -105 * deg * lid; nodes.Case_Flap.rotation.x = 90 * deg * flap; nodes.Cover.rotation.x = -100 * deg * cover;
  for (const n of ['Left', 'Middle', 'Right']) nodes['Rotor_' + n].rotation.x = spin;
  for (let i = 1; i < 7; i++) { nodes['Cable_' + i].visible = cables < 2; nodes['Cable_' + i].position.z = groups['Cable_' + i].translation[2] + .06 * cables; }
  camera.position.setFromSphericalCoords(distance, phi, theta).add(new THREE.Vector3(...at)); camera.lookAt(...at);
  renderer.setRenderTarget(target); renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
  for (let i = 0; i < pixels.length; i += 4) seen[pixels[i] | pixels[i + 1] << 8 | pixels[i + 2] << 16]++;
};
window.result = () => Array.from(seen);
window.ready = true;
</script>`;

const server = http.createServer((request, response) => {
  const [, kind, name] = request.url.split('/');
  const send = (type, body) => { response.writeHead(200, { 'content-type': type }); response.end(body); };
  if (kind === '') return send('text/html', page3d);
  if (kind === 'groups') return send('application/json', JSON.stringify(Object.fromEntries(Object.keys(soup).map((n) => [n, groups[n] ?? { translation: [0, 0, 0], rotation: [0, 0, 0, 1] }]))));
  if (kind === 'position') return send('application/octet-stream', Buffer.from(Float32Array.from(soup[name].position).buffer));
  if (kind === 'id') return send('application/octet-stream', Buffer.from(soup[name].id));
  if (kind.startsWith('three.')) return send('text/javascript', readFileSync(new URL(`../../site/vendor/three/${kind}`, import.meta.url)));
  response.writeHead(404); response.end();
}).listen(0);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction('window.ready');

const open = { lid: 1, flap: 1, cover: 0, cables: 0, spin: 0 };
const STATES = [open, ...[0, 0.05, 0.11, 0.17, 1.3, 2.5, 3.7, 4.9].map((spin) => ({ ...open, cover: 1, spin })), { ...open, cover: 0.45 }, { ...open, cables: 0.7 },
  { ...open, lid: 0.5, flap: 0.6, cables: 2 }, { ...open, lid: 0.15, flap: 0.2, cables: 2 }, { ...open, lid: 0, flap: 0, cables: 2 }];
let views = 0;
for (const state of STATES) for (const phi of [0.1, 0.45, 0.8, 1.15, 1.5]) {
  for (let k = 0; k < 10; k++) {
    const theta = (k + phi) * Math.PI / 5;
    await page.evaluate((args) => window.look(...args), [state, [0, 0.12, 0], theta, phi, 0.75]);
    views++;
    if (Math.cos(theta) < -0.4) continue; // no close look from behind
    for (const at of [[0, 0.09, 0.1], [0, 0.1, -0.06]]) {
      await page.evaluate((args) => window.look(...args), [state, at, theta, phi, 0.32]);
      views++;
    }
  }
}
const seen = await page.evaluate(() => window.result());
await browser.close();
server.close();

// The three rotors share one mesh, so what is seen on any of them counts for all.
const rotorParts = {};
for (const part of parts) if (part.first && part.group.startsWith('Rotor_')) (rotorParts[part.id.replace(/^Rotor_[A-Za-z]+/, '')] ??= []).push(part);
for (const same of Object.values(rotorParts)) {
  for (let t = 0; t < same[0].index.length / 3; t++) {
    const sum = same.reduce((total, part) => total + seen[part.first + t], 0);
    for (const part of same) seen[part.first + t] = sum;
  }
}

// A triangle goes only if everything within two rings around it is unseen too:
// small triangles can slip between the pixels.
const hidden = {};
let removed = 0;
for (const part of parts) {
  if (!part.first) continue;
  const count = part.index.length / 3;
  const corner = Array.from(part.index, (v) => [0, 1, 2].map((k) => Math.round(part.position[v * 3 + k] * 2e5)).join());
  let visible = Array.from({ length: count }, (_, t) => seen[part.first + t] > 0);
  for (let ring = 0; ring < 2; ring++) {
    const near = new Set(corner.filter((_, i) => visible[Math.floor(i / 3)]));
    visible = visible.map((_, t) => near.has(corner[t * 3]) || near.has(corner[t * 3 + 1]) || near.has(corner[t * 3 + 2]));
  }
  // Runs of [first, length].
  const runs = [];
  visible.forEach((v, t) => {
    if (v) return;
    removed++;
    const last = runs.at(-1);
    if (last && last[0] + last[1] === t) last[1]++; else runs.push([t, 1]);
  });
  if (runs.length) hidden[part.id] = runs;
}
writeFileSync(new URL('hidden.json', import.meta.url), JSON.stringify(hidden).replaceAll('],"', ']],\n"').replaceAll(']]],', ']],'));
console.log({ views, removed, of: next - 1 });

// Finds the triangles of site/assets/enigma-first.glb that can be seen while the inner cover is shut:
// opens the site itself, paints every triangle in a colour of its own and looks from many places.
// Returns { shape: [1 or 0 for each triangle] }. Used by first.mjs.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from '../serve.mjs';

const VIEWS = 300;
const LID_VIEWS = 60; // more of them, at the spare lamps in the lid

export async function findSeen() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = createServer(fileURLToPath(new URL('../../site/', import.meta.url)));
  await new Promise((resolve) => server.listen(0, resolve));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const tab = await browser.newPage({ viewport: { width: 200, height: 200 } });
    const address = `http://localhost:${server.address().port}/`;
    await tab.goto(`${address}#sources`); // a text page: the intro does not run
    return await tab.evaluate(look, [VIEWS, LID_VIEWS]);
  } finally {
    await browser.close();
    server.close();
  }
}

// Runs in the page.
async function look([VIEWS, LID_VIEWS]) {
  const THREE = await import('three');
  const { loadMachine } = await import('./js/model-loader.js');
  const { MachineState } = await import('./js/machine-state.js');
  const SIZE = 1536;
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(SIZE, SIZE, false);
  const root = await loadMachine({ name: 'first', renderer });
  const machine = new MachineState();
  machine.bind(root);
  root.updateMatrixWorld(true);

  const scene = new THREE.Scene();
  scene.add(root);
  const shapes = {};
  const painted = new Map();
  let next = 1;
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `attribute vec3 number; varying vec3 vNumber;
      void main() { vNumber = number; vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p; }`,
    fragmentShader: 'varying vec3 vNumber; void main() { gl_FragColor = vec4(vNumber, 1.0); }',
  });
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { shape } = mesh.geometry.userData;
    // One sees through glass, and between letters.
    if (!shape || /^(Glass|Filter|Enigma_Label|Enigma_Engraving)/.test(mesh.material.name)) { mesh.visible = false; return; }
    if (!painted.has(mesh.geometry)) {
      const geometry = mesh.geometry.toNonIndexed();
      const { count } = geometry.attributes.position;
      const colors = new Uint8Array(count * 3);
      for (let i = 0; i < count; i++) {
        const number = next + Math.floor(i / 3);
        colors.set([number & 255, (number >> 8) & 255, number >> 16], i * 3);
      }
      geometry.setAttribute('number', new THREE.BufferAttribute(colors, 3, true));
      shapes[shape] ??= [];
      shapes[shape].push([next, count / 3]);
      next += count / 3;
      painted.set(mesh.geometry, geometry);
    }
    mesh.geometry = painted.get(mesh.geometry);
    mesh.material = material;
    mesh.frustumCulled = false;
  });

  let spares;
  root.getObjectByName('Bulb_Case_Lid').traverse((mesh) => { if (mesh.isInstancedMesh) spares = mesh; });
  const place = new THREE.Matrix4();
  const seen = new Uint8Array(next);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE);
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 30);
  // Evenly spread numbers (Halton), so that every run gives the same file.
  const spread = (i, base) => { let sum = 0; for (let f = 1 / base; i > 0; i = Math.floor(i / base), f /= base) sum += f * (i % base); return sum; };
  for (let i = 1; i <= VIEWS + LID_VIEWS; i++) {
    const [a, b, c, d, e] = [2, 3, 5, 7, 11].map((base) => spread(i, base));
    // Mostly open, sometimes half open or shut, the cables in and out, every rotor at another letter.
    Object.assign(machine.now, { cover: 0, lid: i % 4 ? 1 : e, flap: i % 5 ? 1 : e, cables: i % 3 ? 1 : 0 });
    Object.values(machine.rotors).forEach((rotor, n) => { rotor.angle = (i * 7 + n * 9) * ((Math.PI * 2) / 26) + d * 0.2; });
    machine.apply();
    // Half of the looks come from close by, at the windows and slots of the cover.
    const close = i % 2;
    const at = close ? new THREE.Vector3((a - 0.5) * 0.26, 0.11, (c - 0.6) * 0.24) : new THREE.Vector3(0, 0.1, 0);
    const distance = close ? 0.16 + 0.15 * d : 0.75;
    camera.position.setFromSphericalCoords(distance, Math.acos(1 - 0.98 * b), a * 7 * Math.PI * 2).add(at);
    if (i > VIEWS) {
      machine.now.lid = 1;
      machine.apply();
      spares.getMatrixAt(i % spares.count, place);
      spares.localToWorld(at.setFromMatrixPosition(place));
      camera.position.setFromSphericalCoords(0.3 + 0.5 * d, Math.acos(1 - 0.98 * b), (c - 0.5) * Math.PI).add(at); // from the front
    }
    camera.lookAt(at);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    for (let p = 0; p < pixels.length; p += 4) seen[pixels[p] | (pixels[p + 1] << 8) | (pixels[p + 2] << 16)] = 1;
  }
  return Object.fromEntries(Object.entries(shapes).map(([shape, [[start, count]]]) => [shape, Array.from(seen.subarray(start, start + count))]));
}

// Checks the built files against the source and the model contract, then prints their numbers.
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { MOVING, SOURCE, bounds, readSource } from './source.mjs';
import { refit } from './redesign.mjs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const source = refit(await readSource());
const problems = [];

// Box of a group in its own space, in millimetres.
const sourceBox = (group) => bounds(source.parts.filter((p) => p.group === group).flatMap((p) => [...p.position]));
function builtBox(node) {
  const points = [];
  for (const child of node.listChildren()) {
    if (child.getExtension('EXT_mesh_gpu_instancing')) continue; // stands inside the box of its group
    const [m, e] = [child.getMatrix(), []];
    for (const p of child.getMesh()?.listPrimitives() ?? []) {
      const a = p.getAttribute('POSITION');
      for (let i = 0; i < a.getCount(); i++) {
        const [x, y, z] = a.getElement(i, e);
        for (const r of [0, 1, 2]) points.push(m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
      }
    }
  }
  return bounds(points);
}

// The site loads the desktop file. The mobile file keeps an old look, name it to check it: node check.mjs mobile
for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['desktop']) {
  const path = new URL(`../../site/assets/enigma-${name}.glb`, import.meta.url).pathname;
  const root = (await io.read(path)).getRoot();
  const nodes = Object.fromEntries(root.listNodes().map((n) => [n.getName(), n]));
  let triangles = 0, commands = 0, shadow = 0;
  for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    triangles += (p.getIndices().getCount() / 3) * (node.getExtension('EXT_mesh_gpu_instancing')?.getAttribute('TRANSLATION').getCount() ?? 1);
    commands++;
    if (p.getMaterial().getAlphaMode() === 'OPAQUE') shadow++;
  }
  // Opaque ETC1S takes half a byte per pixel in ETC2, everything else one byte; smaller copies add a third.
  let memory = 0;
  for (const t of root.listTextures()) {
    const [w, h] = t.getSize(), view = Buffer.from(t.getImage());
    const uastc = view.readUInt32LE(44) === 2;
    memory += (w * h * (uastc ? 1 : 0.5) * 4) / 3;
    if (view.readUInt32LE(40) < Math.log2(w)) problems.push(`${name}: ${t.getName()} has no mip levels`);
  }
  console.log(name, { MB: +(statSync(path).size / 1e6).toFixed(2), triangles, commands, withShadow: commands + shadow, textures: root.listTextures().length, textureMemoryMB: +(memory / 1e6).toFixed(1) });

  if (!nodes.Enigma) problems.push(`${name}: no root Enigma`);
  let worst = 0;
  for (const group of MOVING) {
    const node = nodes[group], want = source.groups[group];
    if (!node || node.getParentNode() !== nodes.Enigma) { problems.push(`${name}: ${group} is missing`); continue; }
    const off = [...node.getTranslation(), ...node.getRotation()].map((v, i) => Math.abs(v - [...want.translation, ...want.rotation][i]));
    if (Math.max(...off) > 1e-6) problems.push(`${name}: ${group} was moved`);
    const a = sourceBox(group), b = builtBox(node);
    for (const side of ['min', 'max']) for (const k of [0, 1, 2]) worst = Math.max(worst, Math.abs(a[side][k] - b[side][k]) * 1000);
  }
  console.log(`  largest difference between boxes of moving groups: ${worst.toFixed(2)} mm`);
  const cable = new Set(), rest = new Set();
  for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) (node.getName().startsWith('Cable_') ? cable : rest).add(p.getMaterial());
  if ([...cable].some((m) => rest.has(m))) problems.push(`${name}: cables share a material with fixed parts`);
}
console.log('source', { MB: +(statSync(SOURCE).size / 1e6).toFixed(2), triangles: source.parts.reduce((n, p) => n + p.index.length / 3, 0) });
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('contract kept');

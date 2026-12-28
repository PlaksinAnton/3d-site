// Checks the built files against the source and the model contract, then prints their numbers.
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { MOVING, SOURCE, readSource } from './source.mjs';
import { GROUPS, refit } from './redesign.mjs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const source = refit(await readSource());
const problems = [];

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
  for (const group of [...MOVING, ...Object.keys(GROUPS)]) {
    const node = nodes[group], want = source.groups[group];
    if (!node || node.getParentNode() !== nodes[want.parent ?? 'Enigma']) { problems.push(`${name}: ${group} is missing or has another parent`); continue; }
    const off = [...node.getTranslation(), ...node.getRotation()].map((v, i) => Math.abs(v - [...want.translation, ...want.rotation][i]));
    if (Math.max(...off) > 1e-6) problems.push(`${name}: ${group} was moved`);
  }
  const cable = new Set(), rest = new Set();
  for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) (node.getName().startsWith('Cable_') ? cable : rest).add(p.getMaterial());
  if ([...cable].some((m) => rest.has(m))) problems.push(`${name}: cables share a material with fixed parts`);
}
console.log('source', { MB: +(statSync(SOURCE).size / 1e6).toFixed(2), triangles: source.parts.reduce((n, p) => n + p.index.length / 3, 0) });
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('contract kept');

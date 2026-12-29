// Adds lighter versions of the shapes for a distant camera (docs/performance.md, "Levels"):
//   node levels.mjs desktop [mobile]
// The full shapes stay in the file unchanged. A level only lists fewer triangles between the same points
// and says how far, in metres, it may lie from the full shape. The site takes a level only while that is
// less than a fraction of a pixel, so it cannot be seen.
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

// error: metres. tilt: how far a normal may turn on average, as part of its length.
// The rough one shows close up. It is only for movement on devices that are too slow otherwise.
const STEPS = [{ error: 0.00006, tilt: 0.003 }, { error: 0.00015, tilt: 0.003 }, { error: 0.00035, tilt: 0.003 }, { error: 0.0006, tilt: 0.05, rough: true }];
const WORTH = 0.85; // a level is kept if it has fewer than this share of the triangles of the one before
const FLAT = 0.9999; // a triangle is flat if its corners look this much along its own normal

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

for (const name of process.argv.slice(2)) {
  const file = new URL(`../../site/assets/enigma-${name}.glb`, import.meta.url).pathname;
  const document = await io.readBinary(readFileSync(file));
  addLevels(document);
  writeFileSync(file, await io.writeBinary(document));
}

function addLevels(document) {
  const root = document.getRoot();
  for (const old of root.listScenes().filter((scene) => scene.getName() === 'Levels')) {
    for (const node of old.listChildren()) {
      node.getMesh()?.listPrimitives().forEach((primitive) => primitive.getIndices().dispose());
      node.getMesh()?.dispose();
      node.dispose();
    }
    old.dispose();
  }
  const isUsed = (mesh) => mesh.listParents().some((parent) => parent.propertyType === 'Node');
  for (const mesh of root.listMeshes()) if (!isUsed(mesh)) mesh.dispose(); // left behind by earlier runs
  const meshes = root.listMeshes();
  const [buffer] = root.listBuffers();
  const levels = document.createScene('Levels');
  let before = 0;
  const after = STEPS.map(() => 0);
  for (const mesh of meshes) {
    if (/^Cable/.test(mesh.getName())) continue; // bent by the site, see cables.js
    const nodes = mesh.listParents().filter((parent) => parent.propertyType === 'Node');
    // Copies carry the size of the shape in their own places.
    const copiesOf = (node) => node.getExtension('EXT_mesh_gpu_instancing');
    const sizes = (node) => copiesOf(node)?.getAttribute('SCALE')?.getMax([]) ?? [1];
    const scale = Math.max(...nodes.map((node) => Math.max(...node.getWorldScale().map(Math.abs)) * Math.max(...sizes(node))));
    const copies = nodes.reduce((sum, node) => sum + (copiesOf(node)?.getAttribute('TRANSLATION').getCount() ?? 1), 0);
    let last = mesh.listPrimitives().map((primitive) => primitive.getIndices());
    before += copies * last.reduce((sum, { getCount }, i) => sum + last[i].getCount() / 3, 0);
    mesh.listPrimitives().forEach((primitive, i) => primitive.setExtras({ ...primitive.getExtras(), shape: `${mesh.getName()} ${i}` }));
    STEPS.forEach(({ error, tilt, rough }, step) => {
      const level = document.createMesh(`${mesh.getName()}_${step + 1}`);
      last = mesh.listPrimitives().map((primitive, i) => {
        const lighter = simplify(primitive, error / scale, tilt);
        if (!lighter.length || lighter.length >= last[i].getCount() * WORTH) return last[i];
        const indices = document.createAccessor().setType('SCALAR').setArray(lighter).setBuffer(buffer);
        const copy = document.createPrimitive().setIndices(indices).setMaterial(primitive.getMaterial()).setExtras({ levelOf: `${mesh.getName()} ${i}`, error, ...(rough && { rough }) });
        for (const semantic of primitive.listSemantics()) copy.setAttribute(semantic, primitive.getAttribute(semantic));
        level.addPrimitive(copy);
        return indices;
      });
      const count = last.reduce((sum, indices) => sum + indices.getCount() / 3, 0);
      after[step] += copies * count;
      if (level.listPrimitives().length) levels.addChild(document.createNode(level.getName()).setMesh(level));
      else level.dispose();
    });
  }
  root.setDefaultScene(root.listScenes().find((scene) => scene !== levels));
  console.log('triangles', before, ...STEPS.map(({ error }, i) => `| ${(error * 1000).toFixed(2)} mm: ${after[i]}`));
}

function simplify(primitive, error, tilt) {
  const read = (semantic) => {
    const accessor = primitive.getAttribute(semantic);
    if (!accessor) return null;
    const size = accessor.getElementSize();
    const values = new Float32Array(accessor.getCount() * size);
    for (let i = 0, element = []; i < accessor.getCount(); i++) values.set(accessor.getElement(i, element), i * size);
    return { size, values };
  };
  const { values: points } = read('POSITION');
  const normals = read('NORMAL');
  // Flat faces and the rounded edges around them are simplified as two sheets sewn together: otherwise a
  // large flat triangle ends at a point of the edge, takes its tilted normal and shines across the whole face.
  const { index, source } = splitFlat(Uint32Array.from(primitive.getIndices().getArray()), points, normals?.values);
  const count = source.length;
  const positions = pick(points, 3, source);
  const share = error / MeshoptSimplifier.getScale(positions, 3); // the simplifier counts in parts of the size of the mesh
  const parts = [];
  if (normals) parts.push({ ...normals, weight: share / tilt });
  for (const semantic of ['TEXCOORD_0', 'TEXCOORD_1']) {
    const places = read(semantic);
    // A picture may slide over the surface as far as the surface itself may move.
    if (places) parts.push({ ...places, weight: metresPerUnit(index, positions, pick(places.values, 2, source)) / MeshoptSimplifier.getScale(positions, 3) });
  }
  const colors = read('COLOR_0');
  if (colors) parts.push({ size: 3, stride: colors.size, values: colors.values, weight: share / 0.08 });
  const width = parts.reduce((sum, { size }) => sum + size, 0);
  const attributes = new Float32Array(count * width);
  const weights = [];
  let offset = 0;
  for (const { size, stride = size, values, weight } of parts) {
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) attributes[i * width + offset + k] = values[source[i] * stride + k];
    for (let k = 0; k < size; k++) weights.push(weight);
    offset += size;
  }
  const [result] = MeshoptSimplifier.simplifyWithAttributes(index, positions, 3, attributes, width, weights, null, 0, share, []);
  const lighter = result.map((point) => source[point]);
  return points.length / 3 < 65535 ? Uint16Array.from(lighter) : lighter;
}

// Gives the points shared by flat and rounded triangles a twin for the flat side. `source` says which point each came from.
function splitFlat(index, points, normals) {
  const source = Array.from({ length: points.length / 3 }, (_, i) => i);
  if (!normals) return { index, source };
  const flat = new Uint8Array(index.length / 3);
  const rounded = new Uint8Array(source.length);
  const at = (values, i) => [values[i * 3], values[i * 3 + 1], values[i * 3 + 2]];
  for (let t = 0; t < flat.length; t++) {
    const corners = [0, 1, 2].map((k) => index[t * 3 + k]);
    const [a, b, c] = corners.map((i) => at(points, i));
    const [u, v] = [b, c].map((end) => end.map((value, k) => value - a[k]));
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...face);
    flat[t] = corners.every((i) => {
      const normal = at(normals, i);
      return normal[0] * face[0] + normal[1] * face[1] + normal[2] * face[2] > FLAT * size * Math.hypot(...normal);
    });
    if (!flat[t]) for (const i of corners) rounded[i] = 1;
  }
  const twins = new Map();
  const split = index.map((point, i) => {
    if (!flat[Math.floor(i / 3)] || !rounded[point]) return point;
    if (!twins.has(point)) twins.set(point, source.push(point) - 1);
    return twins.get(point);
  });
  return { index: split, source };
}

function pick(values, size, source) {
  return Float32Array.from({ length: source.length * size }, (_, i) => values[source[Math.floor(i / size)] * size + (i % size)]);
}

// How long one unit of a texture is on the surface.
function metresPerUnit(index, positions, places) {
  let area = 0;
  let covered = 0;
  const cross = (a, b) => Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    const edge = (from, to) => [0, 1, 2].map((k) => positions[to * 3 + k] - positions[from * 3 + k]);
    const flat = (from, to) => [places[to * 2] - places[from * 2], places[to * 2 + 1] - places[from * 2 + 1], 0];
    area += cross(edge(a, b), edge(a, c));
    covered += cross(flat(a, b), flat(a, c));
  }
  return covered ? Math.sqrt(area / covered) : 0;
}

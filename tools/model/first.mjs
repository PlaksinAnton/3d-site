// Makes the file that opens the case, site/assets/enigma-first.glb, out of enigma-desktop.glb:
//   node first.mjs        (after levels.mjs)
// It is the same machine as far as the first view can show: the finest level of every shape instead of
// the full one, and the pictures without their largest copies, which the graphics card does not read from
// that distance. The copies that stay are the same bytes. What the inner cover hides is left out, so the
// site keeps that cover shut until the full file has taken its place, unnoticed.
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { findSeen } from './seen.mjs';

// Longest side of the largest copy that stays. The first view shows about 4 pixels per millimetre at rest
// and fewer in movement; the numbers behind are pixels of the picture per millimetre of the machine.
const SIDES = {
  Enigma_Wear: 4096, // 2
  Enigma_Label: 2048, // 23
  wood_color: 1536, // 5
  paint_color: 1024, paint_normal: 1024, paint_orm: 1024, // 10
  wood_normal: 1024, wood_orm: 1024, // 3
};
const SIDE = 512; // all others: 8 and more

const WHOLE = /^(Case|Key|Jack|Cable)/; // shapes in the open; all others may lie under the inner cover
const MARGIN = 1; // so many rings of neighbours of a triangle in sight stay too

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const asset = (name) => new URL(`../../site/assets/enigma-${name}.glb`, import.meta.url).pathname;
const document = await io.readBinary(readFileSync(asset('desktop')));
const root = document.getRoot();

for (const texture of root.listTextures()) texture.setImage(dropLargest(texture.getImage(), SIDES[texture.getName()] ?? SIDE));

const levels = new Map();
for (const mesh of root.listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    const { levelOf, error } = primitive.getExtras();
    if (levelOf) levels.set(levelOf, [...(levels.get(levelOf) ?? []), { primitive, error }]);
  }
}
if (!levels.size) throw new Error('enigma-desktop.glb has no levels: run levels.mjs first');
const shapes = root.listMeshes().flatMap((mesh) => mesh.listPrimitives()).filter((primitive) => primitive.getExtras().shape);
for (const primitive of shapes) {
  const [finest] = (levels.get(primitive.getExtras().shape) ?? []).sort((a, b) => a.error - b.error);
  if (finest) keepTriangles(primitive, finest.primitive.getIndices().getArray());
}
// Only the finest level is used, under the name of the full shape.
const extra = root.listScenes().find((scene) => scene.getName() === 'Levels');
for (const node of extra.listChildren()) {
  node.getMesh().listPrimitives().forEach((primitive) => primitive.dispose());
  node.getMesh().dispose();
  node.dispose();
}
extra.dispose();
const sights = new Map(); // shape: which triangles of its finest level are in sight
const covered = new Set(); // shapes of which nothing is in sight
markCovered(root); // takes off the marks of an earlier run
await write();

const seen = await findSeen();
for (const primitive of shapes) {
  const { shape } = primitive.getExtras();
  if (WHOLE.test(shape) || !seen[shape]) continue;
  if (!seen[shape].includes(1)) covered.add(shape);
  const stays = inSight(primitive, seen[shape]);
  sights.set(shape, stays);
  keepTriangles(primitive, primitive.getIndices().getArray().filter((_, i) => stays[Math.floor(i / 3)]));
}
markCovered(root);
await write();
const full = await io.readBinary(readFileSync(asset('desktop')));
markCovered(full.getRoot());
addSights(full);
writeFileSync(asset('desktop'), await io.writeBinary(full));
console.log('not drawn under the shut cover:', [...covered].join(', '));

// While the inner cover is shut, the full file too draws only what is in sight: one more level for each shape.
function addSights(file) {
  const place = file.getRoot();
  const scene = place.listScenes().find((one) => one.getName() === 'Levels');
  const primitives = place.listMeshes().flatMap((mesh) => mesh.listPrimitives());
  for (const [shape, stays] of sights) {
    const levels = primitives.filter((primitive) => primitive.getExtras().levelOf === shape && !primitive.getExtras().shut);
    const [finest] = levels.sort((a, b) => a.getExtras().error - b.getExtras().error);
    if (!finest || covered.has(shape)) continue;
    const old = finest.getIndices();
    const index = old.getArray().filter((_, i) => stays[Math.floor(i / 3)]);
    if (index.length > old.getCount() * 0.8) continue;
    const primitive = file.createPrimitive().setMaterial(finest.getMaterial()).setIndices(old.clone().setArray(index))
      .setExtras({ levelOf: shape, error: finest.getExtras().error, shut: true });
    for (const semantic of finest.listSemantics()) primitive.setAttribute(semantic, finest.getAttribute(semantic));
    scene.addChild(file.createNode(`${shape} shut`).setMesh(file.createMesh(`${shape} shut`).addPrimitive(primitive)));
  }
}

// A machine of single triangles with the same materials. It arrives in a moment, so the site can prepare
// the programs of the graphics card while the real one is still downloading.
const [tiny] = root.listTextures().map((texture) => dropLargest(texture.getImage(), 4)).sort((a, b) => a.length - b.length);
for (const texture of root.listTextures()) texture.setImage(tiny);
for (const primitive of root.listMeshes().flatMap((mesh) => mesh.listPrimitives())) keepTriangles(primitive, primitive.getIndices().getArray().slice(0, 3));
await write('shaders');

// The site does not draw these shapes until the inner cover or its shield opens (machine-state.js).
function markCovered(place) {
  for (const primitive of place.listMeshes().flatMap((mesh) => mesh.listPrimitives())) {
    const { covered: old, ...extras } = primitive.getExtras();
    primitive.setExtras(covered.has(extras.shape) ? { ...extras, covered: true } : extras);
  }
}

async function write(name = 'first') {
  for (const accessor of root.listAccessors()) if (accessor.listParents().every((parent) => parent === root)) accessor.dispose();
  const bytes = await io.writeBinary(document);
  writeFileSync(asset(name), bytes);
  const pictures = root.listTextures().reduce((sum, texture) => sum + texture.getImage().length, 0);
  const triangles = shapes.reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0);
  console.log(`enigma-${name}.glb ${(bytes.length / 1e6).toFixed(2)} MB, pictures ${(pictures / 1e6).toFixed(2)} MB, shapes ${triangles} triangles without copies`);
}

// Marks the triangles marked with 1 and their neighbours. Points at the same place count as one.
function inSight(primitive, marks) {
  const index = primitive.getIndices().getArray();
  const points = primitive.getAttribute('POSITION').getArray();
  const names = new Map();
  const place = Array.from(index, (point) => {
    const key = points.subarray(point * 3, point * 3 + 3).join();
    if (!names.has(key)) names.set(key, names.size);
    return names.get(key);
  });
  const stays = Uint8Array.from(marks);
  for (let round = 0; round < MARGIN; round++) {
    const near = new Uint8Array(names.size);
    place.forEach((name, i) => { if (stays[Math.floor(i / 3)]) near[name] = 1; });
    place.forEach((name, i) => { if (near[name]) stays[Math.floor(i / 3)] = 1; });
  }
  if (!stays.includes(1)) stays[0] = 1; // a file may not hold an empty shape
  return stays;
}

// Gives the primitive these triangles and leaves out the points none of them uses.
function keepTriangles(primitive, triangles) {
  const place = new Map();
  for (const point of triangles) if (!place.has(point)) place.set(point, place.size);
  const index = (place.size < 65535 ? Uint16Array : Uint32Array).from(triangles, (point) => place.get(point));
  primitive.setIndices(primitive.getIndices().clone().setArray(index));
  for (const semantic of primitive.listSemantics()) {
    const old = primitive.getAttribute(semantic);
    const size = old.getElementSize();
    const from = old.getArray();
    const to = new from.constructor(place.size * size);
    for (const [point, i] of place) to.set(from.subarray(point * size, (point + 1) * size), i * size);
    primitive.setAttribute(semantic, old.clone().setArray(to));
  }
}

// Cuts the largest copies out of a KTX2 file. The header is described at
// https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html
function dropLargest(image, side) {
  const HEADER = 80;
  const view = new DataView(image.buffer, image.byteOffset, image.length);
  const number = (at) => view.getUint32(at, true);
  const long = (at) => Number(view.getBigUint64(at, true));
  const [width, height, count] = [number(20), number(24), number(40)];
  let drop = 0;
  while (Math.max(width, height) >> drop > side) drop += 1;
  if (!drop) return image;
  const ETC1S = number(44) === 1;
  const sizes = Array.from({ length: count }, (_, i) => ({ at: long(HEADER + i * 24), length: long(HEADER + i * 24 + 8), plain: long(HEADER + i * 24 + 16) })).slice(drop);
  const part = (at, length) => image.slice(at, at + length);
  const format = part(number(48), number(52));
  const notes = part(number(56), number(60));
  let shared = part(long(64), long(72));
  // ETC1S: the shared part lists every copy, 20 bytes each, the largest first.
  if (ETC1S) shared = Buffer.concat([shared.subarray(0, 20), shared.subarray(20 + drop * 20)]);

  const pieces = [Buffer.from(image.slice(0, HEADER)), Buffer.alloc(sizes.length * 24)];
  let end = HEADER + sizes.length * 24;
  const add = (bytes, step = 1) => {
    const gap = (step - (end % step)) % step;
    pieces.push(Buffer.alloc(gap), bytes);
    end += gap + bytes.length;
    return end - bytes.length;
  };
  const [header, index] = pieces;
  header.writeUInt32LE(width >> drop, 20);
  header.writeUInt32LE(height >> drop, 24);
  header.writeUInt32LE(sizes.length, 40);
  header.writeUInt32LE(add(format, 4), 48);
  header.writeUInt32LE(notes.length ? add(notes, 4) : 0, 56);
  header.writeBigUInt64LE(BigInt(shared.length ? add(shared, 8) : 0), 64);
  header.writeBigUInt64LE(BigInt(shared.length), 72);
  for (let i = sizes.length - 1; i >= 0; i--) { // the smallest copy comes first
    index.writeBigUInt64LE(BigInt(add(part(sizes[i].at, sizes[i].length))), i * 24);
    index.writeBigUInt64LE(BigInt(sizes[i].length), i * 24 + 8);
    index.writeBigUInt64LE(BigInt(sizes[i].plain), i * 24 + 16);
  }
  return new Uint8Array(Buffer.concat(pieces));
}

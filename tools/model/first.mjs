// Makes the file that opens the case, site/assets/enigma-first.glb, out of enigma-desktop.glb:
//   node first.mjs        (after levels.mjs)
// It is the same machine as far as the first view can show: the finest level of every shape instead of
// the full one, and the pictures without their largest copies, which the graphics card does not read from
// that distance. The copies that stay are the same bytes. The full file replaces it while nobody notices.
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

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
const isLevel = new Set([...levels.values()].flat().map(({ primitive }) => primitive));
let triangles = 0;
for (const mesh of root.listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    if (isLevel.has(primitive)) continue;
    const [finest, ...rougher] = (levels.get(primitive.getExtras().shape) ?? []).sort((a, b) => a.error - b.error).map((level) => level.primitive);
    if (!finest) continue;
    primitive.setIndices(finest.getIndices());
    triangles += finest.getIndices().getCount() / 3;
    for (const semantic of finest.listSemantics()) finest.setAttribute(semantic, null);
    isLevel.delete(finest);
    finest.dispose();
    keepUsedPoints([primitive, ...rougher]);
  }
}
for (const mesh of root.listMeshes()) if (!mesh.listPrimitives().length) { mesh.listParents().forEach((parent) => parent.propertyType === 'Node' && parent.dispose()); mesh.dispose(); }
for (const accessor of root.listAccessors()) if (accessor.listParents().every((parent) => parent === root)) accessor.dispose();

const bytes = await io.writeBinary(document);
writeFileSync(asset('first'), bytes);
const pictures = root.listTextures().reduce((sum, texture) => sum + texture.getImage().length, 0);
console.log(`enigma-first.glb ${(bytes.length / 1e6).toFixed(2)} MB, pictures ${(pictures / 1e6).toFixed(2)} MB, shapes ${triangles} triangles without copies`);

// The primitives share their points. The points none of them draws are left out.
function keepUsedPoints(primitives) {
  const count = primitives[0].getAttribute('POSITION').getCount();
  const place = new Uint32Array(count).fill(count);
  const kept = [];
  for (const primitive of primitives) {
    for (const point of primitive.getIndices().getArray()) if (place[point] === count) place[point] = kept.push(point) - 1;
  }
  const attributes = new Map(primitives[0].listSemantics().map((semantic) => {
    const old = primitives[0].getAttribute(semantic);
    const size = old.getElementSize();
    const from = old.getArray();
    const to = new from.constructor(kept.length * size);
    kept.forEach((point, i) => to.set(from.subarray(point * size, (point + 1) * size), i * size));
    return [semantic, old.clone().setArray(to)];
  }));
  for (const primitive of primitives) {
    const old = primitive.getIndices();
    const index = (kept.length < 65535 ? Uint16Array : Uint32Array).from(old.getArray(), (point) => place[point]);
    primitive.setIndices(old.clone().setArray(index));
    for (const [semantic, accessor] of attributes) primitive.setAttribute(semantic, accessor);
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

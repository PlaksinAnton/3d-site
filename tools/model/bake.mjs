// Bakes one shared picture of wear for all shapes with Blender: R open to light, G near a worn edge, B dirt in corners.
// Gives mask.png in a folder of out/ and, for every shape, its places on that picture.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { BODY } from './source.mjs';

const CLEAR = ['glass', 'bulb', 'filter'];

export async function bakeWear({ source, pieces }, size) {
  const document = new Document(), buffer = document.createBuffer(), scene = document.createScene();
  const groups = {};
  const groupNode = (name) => {
    if (groups[name]) return groups[name];
    const node = document.createNode(`group:${name}`), at = source.groups[name];
    if (at) node.setTranslation(at.translation.map((v) => v * 1000)).setRotation(at.rotation);
    groups[name] = node;
    (at?.parent ? groupNode(at.parent) : scene).addChild(node);
    return node;
  };
  for (const piece of pieces) {
    if (CLEAR.includes(piece.surface)) continue;
    const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const { position, normal, index } = piece.shape;
    const mesh = document.createMesh(piece.name).addPrimitive(document.createPrimitive().setIndices(accessor('SCALAR', index))
      .setAttribute('POSITION', accessor('VEC3', position)).setAttribute('NORMAL', accessor('VEC3', normal)));
    piece.places.forEach(({ group, matrix }, i) => groupNode(group).addChild(document.createNode(`${piece.name}|${i}`).setMesh(mesh).setMatrix(matrix)));
  }
  const bytes = await new NodeIO().writeBinary(document);
  const script = new URL('bake.py', import.meta.url).pathname;
  const mark = createHash('sha1').update(bytes).update(readFileSync(script)).update(String(size)).digest('hex');
  const OUT = new URL(`out/bake-${mark.slice(0, 12)}/`, import.meta.url).pathname; // baking is slow, so results are kept
  if (!existsSync(`${OUT}mask.png`)) {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}scene.glb`, bytes);
    execFileSync('python3', [script, OUT, String(size), BODY], { stdio: ['ignore', 'ignore', 'inherit'] });
  }
  const table = JSON.parse(readFileSync(`${OUT}places.json`)), all = readFileSync(`${OUT}places.bin`);
  const flat = new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length));
  for (const piece of pieces) {
    if (CLEAR.includes(piece.surface)) continue;
    const [first, corners] = table[piece.name];
    if (corners !== piece.shape.index.length) throw new Error(`${piece.name}: ${corners} corners came back instead of ${piece.shape.index.length}`);
    piece.shape = { ...unshare(piece.shape), wear: flat.slice(first * 2, (first + corners) * 2) };
  }
  return `${OUT}mask.png`;
}

// Every corner gets a point of its own, because a point may lie in several places of the picture.
function unshare({ position, normal, uv, index }) {
  const pick = (array, n) => { const out = new Float32Array(index.length * n); index.forEach((v, i) => out.set(array.subarray(v * n, v * n + n), i * n)); return out; };
  return { position: pick(position, 3), normal: pick(normal, 3), uv: pick(uv, 2), index: Uint32Array.from(index, (_, i) => i) };
}

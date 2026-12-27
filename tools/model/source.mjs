// Reads the source GLB and cuts it into parts: pieces of surface that touch each other.
// A part belongs to a group, the nearest node that moves on its own (or Body).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco from 'draco3dgltf';

export const SOURCE = new URL('../../model/Enigma_I_web.glb', import.meta.url).pathname;
export const MOVING = ['Case_Lid', 'Case_Flap', 'Cover', 'Rotor_Left', 'Rotor_Middle', 'Rotor_Right',
  'Cable_1', 'Cable_2', 'Cable_3', 'Cable_4', 'Cable_5', 'Cable_6'];
export const BODY = 'Body';

const transform = (m, [x, y, z], w) => [
  m[0] * x + m[4] * y + m[8] * z + m[12] * w,
  m[1] * x + m[5] * y + m[9] * z + m[13] * w,
  m[2] * x + m[6] * y + m[10] * z + m[14] * w,
];

function invertRigid(m) {
  const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
  const t = transform(r, [-m[12], -m[13], -m[14]], 0);
  return [...r.slice(0, 12), ...t, 1];
}

function multiply(a, b) {
  const out = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out.push(a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]);
  }
  return out;
}

export async function readSource() {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() });
  const document = await io.read(SOURCE);
  const root = document.getRoot();
  const enigma = root.listNodes().find((node) => node.getName() === 'Enigma');
  const parts = [];

  const visit = (node, groupNode) => {
    const name = node.getName();
    if (MOVING.includes(name)) groupNode = node;
    const group = MOVING.includes(groupNode.getName()) ? groupNode.getName() : BODY;
    const local = multiply(invertRigid(groupNode.getWorldMatrix()), node.getWorldMatrix());
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      cut(primitive).forEach((piece, i) => {
        const material = primitive.getMaterial().getName();
        for (const [key, w] of [['position', 1], ['normal', 0]]) {
          for (let v = 0; v < piece[key].length; v += 3) piece[key].set(transform(local, piece[key].subarray(v, v + 3), w), v);
        }
        parts.push({ id: `${name}/${material}/${i}`, node: name, group, material, ...piece });
      });
    }
    for (const child of node.listChildren()) visit(child, groupNode);
  };
  visit(enigma, enigma);

  const groups = Object.fromEntries(MOVING.map((name) => {
    const node = root.listNodes().find((n) => n.getName() === name);
    return [name, { translation: node.getTranslation(), rotation: node.getRotation() }];
  }));
  return { document, parts, groups, rootTranslation: enigma.getTranslation() };
}

// Vertices with equal coordinates count as touching.
function cut(primitive) {
  const read = (semantic) => {
    const accessor = primitive.getAttribute(semantic);
    const size = accessor.getElementSize();
    const out = new Float32Array(accessor.getCount() * size);
    for (let i = 0, e = []; i < accessor.getCount(); i++) out.set(accessor.getElement(i, e), i * size);
    return out;
  };
  const position = read('POSITION'), normal = read('NORMAL'), uv = read('TEXCOORD_0');
  const index = primitive.getIndices().getArray();
  const parent = new Int32Array(position.length / 3).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
  const seen = new Map();
  for (let i = 0; i < parent.length; i++) {
    const key = [0, 1, 2].map((k) => Math.round(position[i * 3 + k] * 2e5)).join();
    if (seen.has(key)) parent[i] = seen.get(key); else seen.set(key, i);
  }
  for (let t = 0; t < index.length; t += 3) for (const o of [1, 2]) parent[find(index[t + o])] = find(index[t]);

  const pieces = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const id = find(index[t]);
    if (!pieces.has(id)) pieces.set(id, []);
    pieces.get(id).push(index[t], index[t + 1], index[t + 2]);
  }
  return [...pieces.values()].map((list) => {
    const remap = new Map();
    for (const v of list) if (!remap.has(v)) remap.set(v, remap.size);
    const old = [...remap.keys()];
    const pick = (array, size) => Float32Array.from(old.flatMap((v) => [...array.subarray(v * size, v * size + size)]));
    return { position: pick(position, 3), normal: pick(normal, 3), uv: pick(uv, 2), index: Uint32Array.from(list, (v) => remap.get(v)) };
  });
}

export function bounds(position) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    min[i % 3] = Math.min(min[i % 3], position[i]);
    max[i % 3] = Math.max(max[i % 3], position[i]);
  }
  return { min, max };
}

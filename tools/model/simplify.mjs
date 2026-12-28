// Fewer triangles, part by part. The limit is a real distance in millimetres.
//
// The source has a seam at almost every bevel, and a simplifier that must keep seams can remove very
// little. So the shape is simplified alone and its shading is made anew. Texture places come later (redesign.mjs).
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const mm = 1000;
const CREASE = Math.cos((40 * Math.PI) / 180); // sharper edges stay hard

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const at = (array, i, size = 3) => Array.from(array.subarray(i * size, i * size + size));

// Same places become one vertex, whatever their shading and texture place.
function weld({ position, index }) {
  const known = new Map(), points = [];
  const remap = Array.from({ length: position.length / 3 }, (_, v) => {
    const p = at(position, v).map((c) => c * mm), key = p.map((c) => Math.round(c * 200)).join();
    if (!known.has(key)) { known.set(key, points.length); points.push(p); }
    return known.get(key);
  });
  const triangles = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [remap[index[t]], remap[index[t + 1]], remap[index[t + 2]]];
    if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
  }
  return { points, triangles: Uint32Array.from(triangles) };
}

export function simplify(part, error) {
  if (!part.index.length) return part;
  const { points, triangles } = weld(part);
  const [index] = MeshoptSimplifier.simplify(triangles, Float32Array.from(points.flat()), 3, 0, error, ['ErrorAbsolute']);
  const count = index.length / 3;
  const faces = Array.from({ length: count }, (_, t) => {
    const p = [0, 1, 2].map((k) => points[index[t * 3 + k]]);
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    return { p, area: Math.hypot(...n), normal: unit(n) };
  });

  // Large faces count for more, so flat panels stay flat right up to their bevels.
  const around = new Map();
  index.forEach((v, i) => { if (!around.has(v)) around.set(v, []); around.get(v).push(faces[Math.floor(i / 3)]); });
  const normal = new Float32Array(count * 9), position = new Float32Array(count * 9);
  faces.forEach((face, t) => {
    for (let k = 0; k < 3; k++) {
      const sum = [0, 0, 0];
      for (const other of around.get(index[t * 3 + k])) {
        if (dot(other.normal, face.normal) >= CREASE) for (let c = 0; c < 3; c++) sum[c] += other.normal[c] * other.area;
      }
      position.set(face.p[k].map((c) => c / mm), t * 9 + k * 3);
      normal.set(unit(sum), t * 9 + k * 3);
    }
  });
  return { ...part, position, normal, index: Uint32Array.from({ length: count * 3 }, (_, i) => i) };
}

// One mesh out of many parts. Unused vertices are left behind, equal ones are shared.
export function join(parts) {
  const names = ['position', 'normal', 'uv', ...['wear', 'color'].filter((name) => parts[0][name])];
  const sizes = { position: 3, normal: 3, uv: 2, wear: 2, color: 3 };
  const steps = { position: 2000, normal: 200, uv: 8192, wear: 16384, color: 4096 }; // positions in mm
  const out = Object.fromEntries(names.map((name) => [name, []]));
  const index = [], known = new Map();
  for (const part of parts) for (const v of part.index) {
    const values = names.map((name) => part[name].subarray(v * sizes[name], (v + 1) * sizes[name]));
    const key = values.map((a, i) => Array.from(a, (c) => Math.round(c * steps[names[i]])).join()).join('|');
    if (!known.has(key)) { known.set(key, known.size); names.forEach((name, i) => out[name].push(...values[i])); }
    index.push(known.get(key));
  }
  return { ...Object.fromEntries(names.map((name) => [name, Float32Array.from(out[name])])), index: Uint32Array.from(index) };
}

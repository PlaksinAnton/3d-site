// Fewer triangles, part by part. The limit is a real distance in millimetres.
//
// The source has a seam at almost every bevel, and a simplifier that must keep seams can remove
// very little. So the shape is simplified without texture places and shading, and both are made anew:
// shading from the new shape, texture places from the flat projection each piece of the atlas was made with.
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const mm = 1000;
const CREASE = Math.cos((40 * Math.PI) / 180); // sharper edges stay hard
const FLAT_CHART = 3 / 4096; // a chart whose projection misses by more is looked up point by point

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

export function simplify(part, error, { prune = false, textured = true } = {}) {
  if (!part.index.length) return part;
  const { points, triangles } = weld(part);
  const [index] = MeshoptSimplifier.simplify(triangles, Float32Array.from(points.flat()), 3, 0, error,
    prune ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute']);
  const count = index.length / 3;
  const faces = Array.from({ length: count }, (_, t) => {
    const p = [0, 1, 2].map((k) => points[index[t * 3 + k]]);
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    return { p, area: Math.hypot(...n), normal: unit(n) };
  });

  // Large faces count for more, so flat panels stay flat right up to their bevels.
  const around = new Map();
  index.forEach((v, i) => { if (!around.has(v)) around.set(v, []); around.get(v).push(faces[Math.floor(i / 3)]); });
  const normal = new Float32Array(count * 9), position = new Float32Array(count * 9), uv = new Float32Array(count * 6);
  const place = textured ? textureOf(part) : null;
  faces.forEach((face, t) => {
    const lookup = place?.(face);
    for (let k = 0; k < 3; k++) {
      const sum = [0, 0, 0];
      for (const other of around.get(index[t * 3 + k])) {
        if (dot(other.normal, face.normal) >= CREASE) for (let c = 0; c < 3; c++) sum[c] += other.normal[c] * other.area;
      }
      position.set(face.p[k].map((c) => c / mm), t * 9 + k * 3);
      normal.set(unit(sum), t * 9 + k * 3);
      if (lookup) uv.set(lookup(face.p[k]), t * 6 + k * 2);
    }
  });
  return { ...part, position, normal, uv, index: Uint32Array.from({ length: count * 3 }, (_, i) => i) };
}

// Finds for a new face the piece of the atlas it came from, and returns a function from place to texture place.
function textureOf(part) {
  const { position, uv, index } = part;
  if (uv.every((v, i) => v === uv[i % 2])) return () => () => [uv[0], uv[1]];

  const parent = Int32Array.from({ length: position.length / 3 }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
  const known = new Map();
  for (let v = 0; v < parent.length; v++) {
    const key = [...at(position, v).map((c) => Math.round(c * 2e5)), ...at(uv, v, 2).map((c) => Math.round(c * 16384))].join();
    if (known.has(key)) parent[v] = known.get(key); else known.set(key, v);
  }
  for (let t = 0; t < index.length; t += 3) for (const o of [1, 2]) parent[find(index[t + o])] = find(index[t]);

  const old = [], charts = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], p = v.map((i) => at(position, i).map((c) => c * mm));
    const id = find(v[0]);
    if (!charts.has(id)) charts.set(id, []);
    const triangle = { p, uv: v.map((i) => at(uv, i, 2)), normal: unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))), chart: charts.get(id) };
    triangle.chart.push(triangle);
    old.push(triangle);
  }
  for (const chart of charts.values()) chart.map = project(chart);

  return (face) => {
    const middle = [0, 1, 2].map((c) => (face.p[0][c] + face.p[1][c] + face.p[2][c]) / 3);
    let best = null, least = Infinity;
    for (const triangle of old) {
      const turn = 1 - dot(triangle.normal, face.normal);
      if (turn * 2 >= least) continue;
      const cost = distance(middle, triangle.p) + turn * 2;
      if (cost < least) { least = cost; best = triangle; }
    }
    return best.chart.map ?? project([best]);
  };
}

// uv = A p + b by least squares. Returns null if the piece was not made by a flat projection.
function project(triangles) {
  const pairs = triangles.flatMap(({ p, uv }) => p.map((q, k) => [q, uv[k]]));
  const mean = [0, 1, 2].map((c) => pairs.reduce((s, [p]) => s + p[c], 0) / pairs.length);
  const middle = [0, 1].map((c) => pairs.reduce((s, [, u]) => s + u[c], 0) / pairs.length);
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0], r = [[0, 0, 0], [0, 0, 0]];
  for (const [p, u] of pairs) {
    const d = sub(p, mean);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) m[i * 3 + j] += d[i] * d[j];
      for (let k = 0; k < 2; k++) r[k][i] += d[i] * (u[k] - middle[k]);
    }
  }
  const soft = (m[0] + m[4] + m[8]) * 1e-7 + 1e-12;
  for (const i of [0, 4, 8]) m[i] += soft; // a flat piece says nothing about its own normal
  const rows = [m.slice(0, 3), m.slice(3, 6), m.slice(6, 9)];
  const c0 = cross(rows[1], rows[2]), c1 = cross(rows[2], rows[0]), c2 = cross(rows[0], rows[1]);
  const det = dot(rows[0], c0);
  const a = r.map((v) => [0, 1, 2].map((i) => (c0[i] * v[0] + c1[i] * v[1] + c2[i] * v[2]) / det));
  const map = (p) => { const d = sub(p, mean); return [middle[0] + dot(a[0], d), middle[1] + dot(a[1], d)]; };
  if (triangles.length > 1 && pairs.some(([p, u]) => { const [x, y] = map(p); return Math.hypot(x - u[0], y - u[1]) > FLAT_CHART; })) return null;
  return map;
}

function distance(p, [a, b, c]) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return Math.hypot(...ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return Math.hypot(...bp);
  const along = (o, d, t) => Math.hypot(...sub(p, [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]));
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return along(a, ab, d1 / (d1 - d3 || 1));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return Math.hypot(...cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return along(a, ac, d2 / (d2 - d6 || 1));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6) || 1));
  return Math.abs(dot(ap, unit(cross(ab, ac))));
}

// For the cables: their braid repeats along the tube, so texture places are kept, not remade.
export function simplifyTube(part, error) {
  const whole = { ...part, ...join([part]) }, count = whole.position.length / 3;
  const extra = new Float32Array(count * 5);
  for (let v = 0; v < count; v++) {
    extra.set(whole.normal.subarray(v * 3, v * 3 + 3), v * 5);
    extra.set(whole.uv.subarray(v * 2, v * 2 + 2), v * 5 + 3);
  }
  const n = error, t = error * 10;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(whole.index, whole.position.map((v) => v * mm), 3, extra, 5,
    [n, n, n, t, t], null, 0, error, ['ErrorAbsolute', 'Permissive']);
  return { ...whole, index };
}

export function dropTriangles(part, runs) {
  if (!runs) return part;
  const keep = new Uint8Array(part.index.length / 3).fill(1);
  for (const [first, length] of runs) keep.fill(0, first, first + length);
  return { ...part, index: part.index.filter((_, i) => keep[Math.floor(i / 3)]) };
}

// One mesh out of many parts. Unused vertices are left behind, equal ones are shared.
export function join(parts) {
  const names = ['position', 'normal', 'uv', ...(parts[0].color ? ['color'] : [])];
  const sizes = { position: 3, normal: 3, uv: 2, color: 3 };
  const steps = { position: 2e6, normal: 200, uv: 65536, color: 255 };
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

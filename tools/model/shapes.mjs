// Clean round and cut shapes, in millimetres. Every shape comes with shading that stays smooth over
// its bevels and with places on a repeating texture: uv counts tiles, `tile` is the size of one in mm.
import { ShapeUtils, Vector2 } from 'three';

const { PI, cos, sin, hypot, round, max, abs } = Math;

// Rounds the corners of a line. Points are [x, y, radius]. Returns points with their outward normals,
// so flat stretches stay flat and corners turn smoothly; `smooth` takes the points as a curve. A closed outline runs counterclockwise.
export function fillet(points, { closed = false, steps = 3, smooth = false } = {}) {
  const n = points.length, out = [];
  const dir = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  const add = (x, y, [dx, dy]) => out.push({ x, y, nx: dy, ny: -dx });
  for (let i = 0; i < n; i++) {
    const p = points[i], before = points[(i + n - 1) % n], after = points[(i + 1) % n];
    if (smooth) { add(p[0], p[1], dir(before, after)); continue; }
    if (!closed && i === 0) { add(p[0], p[1], dir(p, after)); continue; }
    if (!closed && i === n - 1) { add(p[0], p[1], dir(before, p)); continue; }
    const a = dir(before, p), b = dir(p, after), wanted = p[2] ?? 0;
    const turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
    if (!wanted || abs(turn) < 0.02) {
      // A small turn without a rounding of its own is a point of a curve.
      if (closed && abs(turn) < 0.45) { add(p[0], p[1], dir([p[0] - a[0], p[1] - a[1]], [p[0] + b[0], p[1] + b[1]])); continue; }
      add(p[0], p[1], a);
      if (abs(turn) >= 0.02) add(p[0], p[1], b);
      continue;
    }
    const cut = Math.min(wanted * Math.tan(abs(turn) / 2), a[2] * 0.49, b[2] * 0.49), r = cut / Math.tan(abs(turn) / 2);
    const side = Math.sign(turn), cx = p[0] - a[0] * cut - a[1] * r * side, cy = p[1] - a[1] * cut + a[0] * r * side;
    for (let s = 0; s <= steps; s++) {
      const angle = (turn * s) / steps, dx = a[0] * cos(angle) - a[1] * sin(angle), dy = a[0] * sin(angle) + a[1] * cos(angle);
      out.push({ x: cx + dy * r * side, y: cy - dx * r * side, nx: dy, ny: -dx });
    }
  }
  return out;
}

// Turns a line around the y axis, like on a lathe. Points are [radius, y, rounding], drawn from below upwards
// on the outside. grain: 'turned' runs the texture around the axis, 'flat' lays it straight on level faces.
export function lathe(points, { segments = 64, tile = 40, grain = 'turned', steps = 3 } = {}) {
  const line = fillet(points, { steps });
  const reach = max(...line.map((p) => p.x)), turns = max(1, round((2 * PI * reach) / tile));
  const out = blank();
  let along = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], length = hypot(b.x - a.x, b.y - a.y);
    if (length < 1e-6) continue;
    const level = grain === 'flat' && abs(a.ny + b.ny) > 1.4, first = out.position.length / 3;
    for (const [p, v] of [[a, along], [b, along + length]]) for (let s = 0; s <= segments; s++) {
      const angle = (s / segments) * 2 * PI, c = cos(angle), d = -sin(angle);
      out.position.push(p.x * c, p.y, p.x * d);
      out.normal.push(p.nx * c, p.ny, p.nx * d);
      out.uv.push(...(level ? [(p.x * c) / tile, (p.x * d) / tile] : [(s / segments) * turns, v / tile]));
    }
    for (let s = 0; s < segments; s++) {
      const p = first + s, q = p + segments + 1;
      if (a.x > 1e-6) out.index.push(p, p + 1, q + 1);
      if (b.x > 1e-6) out.index.push(p, q + 1, q);
    }
    along += length;
  }
  return finish(out);
}

// Cuts a flat outline out of a plate that lies from y = 0 to y = height, with rounded rims.
// Outline points are [x, z, rounding] with z towards the viewer, counterclockwise seen from above; the outlines
// of `holes` are written the same way.
export function plate(outline, height, { bevel = 0.2, tile = 40, cap = true, bottom = true, steps = 2, smooth = false, holes = [] } = {}) {
  const flat = (line) => line.map(([x, z, r]) => [x, -z, r]);
  const edges = [fillet(flat(outline), { closed: true, steps: 3, smooth }),
    ...holes.map((line) => fillet(flat(line).reverse(), { closed: true, steps: 6, smooth: line[0].length < 3 }))];
  const out = blank(), rows = [];
  for (let s = 0; s <= steps && bottom; s++) { const a = (s / steps) * (PI / 2); rows.push([bevel * (1 - sin(a)), bevel * (1 - cos(a)), sin(a), -cos(a)]); }
  if (!bottom) rows.push([0, 0, 1, 0]);
  for (let s = 0; s <= steps; s++) { const a = (s / steps) * (PI / 2); rows.push([bevel * (1 - cos(a)), height - bevel * (1 - sin(a)), cos(a), sin(a)]); }
  for (const edge of edges) {
    const n = edge.length, start = out.position.length / 3, lengths = [0];
    for (let i = 0; i < n; i++) { const a = edge[i], b = edge[(i + 1) % n]; lengths.push(lengths[i] + hypot(b.x - a.x, b.y - a.y)); }
    for (const [inset, y, side, up] of rows) for (let i = 0; i <= n; i++) {
      const p = edge[i % n];
      out.position.push(p.x - p.nx * inset, y, -(p.y - p.ny * inset));
      out.normal.push(p.nx * side, up, -p.ny * side);
      out.uv.push(lengths[i] / tile, y / tile);
    }
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) {
      const p = start + r * (n + 1) + i, q = p + n + 1;
      if (lengths[i + 1] - lengths[i] > 1e-6) out.index.push(p, p + 1, q + 1, p, q + 1, q);
    }
  }
  // Corners give two points on one spot; the cutter wants each spot once.
  const rims = edges.map((edge) => edge.map((p) => new Vector2(p.x - p.nx * bevel, p.y - p.ny * bevel))
    .filter((p, i, all) => p.distanceTo(all[(i + 1) % all.length]) > 1e-4));
  const faces = ShapeUtils.triangulateShape(rims[0], rims.slice(1)), rim = rims.flat();
  for (const up of [...(cap ? [1] : []), ...(bottom ? [-1] : [])]) {
    const first = out.position.length / 3;
    for (const p of rim) {
      out.position.push(p.x, up > 0 ? height : 0, -p.y);
      out.normal.push(0, up, 0);
      out.uv.push(p.x / tile, p.y / tile);
    }
    for (const [a, b, c] of faces) out.index.push(...(up > 0 ? [a, b, c] : [a, c, b]).map((v) => v + first));
  }
  return finish(out);
}

export const circle = (radius, segments, from = 0, to = 2 * PI) =>
  Array.from({ length: segments }, (_, i) => { const a = from + ((to - from) * i) / segments; return [radius * cos(a), -radius * sin(a)]; });

// A tube along a line of points, for wires that bend. The radius is a number or a function of the point's index.
export function tube(path, radius, { sides = 10, tile, around = 1, twist = 0 } = {}) {
  const out = blank(), n = path.length;
  const sub = (a, b) => a.map((v, k) => v - b[k]), unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let across = null, along = 0;
  path.forEach((p, i) => {
    const forward = unit(sub(path[Math.min(n - 1, i + 1)], path[max(0, i - 1)]));
    across = unit(across ? across.map((v, k) => v - forward[k] * dot(across, forward)) : cross(forward, abs(forward[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const up = cross(forward, across);
    if (i) along += hypot(...sub(p, path[i - 1]));
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * 2 * PI + twist, d = across.map((v, k) => v * cos(a) + up[k] * sin(a));
      out.position.push(...p.map((v, k) => v + d[k] * (radius.call ? radius(i) : radius)));
      out.normal.push(...d);
      out.uv.push((s / sides) * around, along / tile);
    }
    if (i) for (let s = 0; s < sides; s++) {
      const q = i * (sides + 1) + s, b = q - sides - 1;
      out.index.push(b, b + 1, q + 1, b, q + 1, q);
    }
  });
  return finish(out);
}

const blank = () => ({ position: [], normal: [], uv: [], index: [] });
const finish = (s) => ({ position: Float32Array.from(s.position), normal: Float32Array.from(s.normal), uv: Float32Array.from(s.uv), index: Uint32Array.from(s.index) });

// Column-major 4x4 matrices, as in glTF.
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const scale = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export function turn(axis, a) {
  const c = cos(a), s = sin(a);
  return { x: [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1], y: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1], z: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }[axis];
}
export function times(...all) {
  return all.reduce((a, b) => {
    const out = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out.push(a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]);
    return out;
  });
}
// Moves a shape. Sizes may change only evenly.
export function placed(shape, m) {
  const position = shape.position.slice(), normal = shape.normal.slice(), k = hypot(m[0], m[1], m[2]);
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = shape.position.subarray(i, i + 3), [a, b, c] = shape.normal.subarray(i, i + 3);
    for (const r of [0, 1, 2]) {
      position[i + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
      normal[i + r] = (m[r] * a + m[4 + r] * b + m[8 + r] * c) / k;
    }
  }
  return { ...shape, position, normal };
}
export function merge(shapes) {
  const out = blank();
  let first = 0;
  const parts = { position: [], normal: [], uv: [] };
  for (const s of shapes) {
    for (const key of Object.keys(parts)) parts[key].push(s[key]);
    out.index.push(Uint32Array.from(s.index, (v) => v + first));
    first += s.position.length / 3;
  }
  const glue = (Type, list) => { const all = new Type(list.reduce((n, a) => n + a.length, 0)); let at = 0; for (const a of list) { all.set(a, at); at += a.length; } return all; };
  return { position: glue(Float32Array, parts.position), normal: glue(Float32Array, parts.normal), uv: glue(Float32Array, parts.uv), index: glue(Uint32Array, out.index) };
}

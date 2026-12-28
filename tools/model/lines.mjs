// Lines of points for wires: even steps, soft corners, no needless points.
const { cos, hypot, exp, ceil, min } = Math;

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = hypot(...a); return a.map((v) => v / l); };

// Even steps along a line of points.
export function evenly(line, step) {
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + hypot(...add(line[i], line[i - 1], -1)));
  const count = ceil(along.at(-1) / step), out = [];
  for (let s = 0, i = 1; s <= count; s++) {
    const want = (along.at(-1) * s) / count;
    while (i < line.length - 1 && along[i] < want) i++;
    out.push(add(line[i - 1], add(line[i], line[i - 1], -1), (want - along[i - 1]) / (along[i] - along[i - 1] || 1)));
  }
  return out;
}

// Rounds the corners of a line as a stiff wire would: each point becomes the mean of its surroundings.
export function soften(line, width, step = 0.3) {
  const points = evenly(line, step), reach = ceil((width * 3) / step), n = points.length - 1;
  const weights = Array.from({ length: reach + 1 }, (_, i) => exp(-((i * step) ** 2) / (2 * width * width)));
  return points.map((p, i) => {
    const near = min(reach, i, n - i);
    let sum = p.slice(), total = 1;
    for (let k = 1; k <= near; k++) { sum = add(add(sum, points[i - k], weights[k]), points[i + k], weights[k]); total += 2 * weights[k]; }
    return sum.map((v) => v / total);
  });
}

// Leaves out points where the line is straight.
export function thin(line, angle = 0.1, longest = 14) {
  const out = [line[0]];
  let last = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const before = unit(add(line[last + 1], line[last], -1)), here = unit(add(line[i + 1], line[i], -1));
    if (dot(before, here) < cos(angle) || hypot(...add(line[i], line[last], -1)) > longest) { out.push(line[i]); last = i; }
  }
  return [...out, line.at(-1)];
}


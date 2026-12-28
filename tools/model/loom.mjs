// The wires behind the rotors, laid as on the real machine: they leave the back of the entry disc, run round it
// in the gap before the bracket, join into one laced loom, follow the floor and end at the jacks of the front.
// Every wire keeps a lane of its own from end to end, so none crosses another or a part of the machine.
import { tube } from './shapes.mjs';

const { PI, cos, sin, asin, hypot, round, max, min, abs, exp, ceil } = Math;

export const WIRE = 0.55; // radius, mm
const LAYERS = [60.35, 61.6, 62.85]; // x of the lanes; the disc ends at 59 and the bracket begins at 64
const STEP = 1.3; // from lane to lane
const AXIS = [63, -75], CONTACTS = 26; // y and z of the spindle; radius of the circle of contacts
const EXIT = 0.12 + 8.5 * ((2 * PI) / 26); // the loom leaves the disc here, between two contacts
const TRUNK = 112, FRONT = 130; // z of the loom behind the jacks and of the board that carries them
const ROWS = [[24.6, 9, 2], [50.6, 8, 0], [61, 9, -2]]; // height, count and sideways step of the rows of jacks

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = hypot(...a); return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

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

const round_ = (r, a, x) => [x, AXIS[0] + r * cos(a), AXIS[1] + r * sin(a)];
const outward = [0, cos(EXIT), sin(EXIT)], upward = [0, sin(EXIT), -cos(EXIT)];

// The middle of the loom with two directions across it: the wide way and the way through the layers.
function middle() {
  const start = round_(37, EXIT, LAYERS[1]), low = 20.4;
  const reach = (start[1] - low) / -outward[1];
  const foot = add(start, outward, reach);
  const points = soften([start, foot, [LAYERS[1], low, 6], [111, low, 88], [111, low, TRUNK], [-104, low, TRUNK]], 4.5);
  let across = upward;
  return points.map((p, i) => {
    const forward = unit(add(points[min(i + 1, points.length - 1)], points[max(i - 1, 0)], -1));
    across = unit(add(across, forward, -dot(across, forward)));
    return { p, across, deep: cross(across, forward) };
  });
}

// Returns the lines of the 26 wires and the shapes of the cords that hold them together.
export function loom() {
  const frames = middle(), seat = ({ p, across, deep }, u, v) => add(add(p, across, u), deep, v);
  const wires = [];
  for (const side of [1, -1]) {
    // From the farthest contact to the nearest: the farther, the more outside its lane.
    for (let i = 0; i < 13; i++) {
      const lane = Math.floor(i / 3), layer = i % 3, a = EXIT - side * (12.5 - i) * ((2 * PI) / 26), r = 35.6 - lane * STEP, u = side * (4.5 - lane) * STEP;
      const turn = EXIT - side * asin((side * u) / r), arc = [];
      const count = max(4, ceil(abs(turn - a) / 0.03));
      // It swings out to its lane in one easy bend.
      for (let k = 0; k <= count; k++) {
        const passed = (abs(turn - a) * k) / count, t = min(1, passed / min(0.22, abs(turn - a))), ease = t * t * (3 - 2 * t);
        arc.push(round_(CONTACTS + (r - CONTACTS) * ease, a + ((turn - a) * k) / count, LAYERS[layer]));
      }
      wires.push({ a, u, v: LAYERS[layer] - LAYERS[1], layer, head: [round_(CONTACTS, a, 58.4), round_(CONTACTS, a, LAYERS[layer]), ...arc] });
    }
  }
  // The layer next to the front leaves the loom first, and it leaves to the right.
  const deepSign = frames[0].deep[0] > 0 ? 1 : -1;
  const jacks = ROWS.flatMap(([y, count, side]) => Array.from({ length: count }, (_, i) => ({ x: 24 * ((count - 1) / 2 - i) + side, y }))).sort((a, b) => b.x - a.x);
  wires.sort((a, b) => b.layer - a.layer || a.u - b.u).forEach((wire, i) => {
    const { x, y } = jacks[i], body = [];
    let arrived = false;
    for (const frame of frames) {
      const q = seat(frame, wire.u, wire.v * deepSign);
      if (frame.p[2] > TRUNK - 1 && q[0] <= x) { body.push([x, q[1], q[2]]); arrived = true; break; }
      body.push(q);
    }
    if (!arrived) throw new Error('A wire does not reach its jack');
    const height = body.at(-1)[1];
    wire.line = soften([...wire.head, ...body, [x, height, 121], [x, y, 121], [x, y, FRONT]], 1.3);
  });

  // Waxed cord, two turns side by side, round the wires that are there.
  const cords = [], cord = 0.2, gap = WIRE + cord * 0.8;
  const tie = (frame, from, to) => {
    const half = LAYERS[2] - LAYERS[1];
    const loop = [[to, half], [from, half], [from, -half], [to, -half]].flatMap(([u, v], s) =>
      Array.from({ length: 6 }, (_, k) => { const a = (s + k / 5) * (PI / 2); return [u + gap * cos(a), v + gap * sin(a)]; }));
    loop.push(loop[0]);
    const forward = cross(frame.across, frame.deep);
    for (const shift of [-cord * 0.95, cord * 0.95]) cords.push(tube(loop.map(([u, v]) => add(seat(frame, u, v), forward, shift)), cord, { sides: 6, tile: 4 }));
  };
  for (const side of [1, -1]) for (const step of [3, 5, 7, 9, 11]) {
    const a = EXIT - side * (12 - step - 0.02) * ((2 * PI) / 26) , lane = Math.floor((step) / 3);
    tie({ p: round_(0, a, LAYERS[1]), across: [0, cos(a), sin(a)], deep: [1, 0, 0] }, 35.6 - lane * STEP, 35.6);
  }
  for (let s = 6; s < frames.length - 20; s += 16 / 0.3) {
    const frame = frames[round(s)];
    if (frame.p[2] > TRUNK - 6) break;
    tie(frame, -4.5 * STEP, 4.5 * STEP);
  }
  return { wires: wires.map(({ a, line }) => ({ a, line })), cords };
}

// Woven cover: `around` patterns round the wire keep its squares square.
export const wireShape = (line, sides) => tube(thin(line), WIRE, { sides, tile: 2 * PI * WIRE, around: 1 });

// What the shapes of the machine share: colours, screws, flat parts, springs, cords.
import { circle, lathe, merge, move, placed, plate, times, tube, turn } from './shapes.mjs';

const { PI, cos, sin, round, hypot } = Math;
// The rotors stand 28 mm apart, almost touching, as measured on photographs. x of their middles; on each of them
// x of the ring of numbers and of the thumbwheel. The source has them 38 mm apart, with the ring on the right.
// The rows of the keys and of the lamps, from the rotors to the front. On photographs each row stands a third of a step
// further left than the row behind it: only the plugboard has its rows straight below each other.
export const ROW_X = [4, 0, -4], KEY_Z = [66, 88.5, 111], LAMP_Z = [-10.5, 12, 34.5];
export const SWITCH_AT = 2.45; // the switch stands at hell, bright: the lamps light up
export const TEST_X = 100.5; // the places for testing a cable and a lamp, beside the middle row
export const ROTOR_X = { Left: -50.4, Middle: -22.4, Right: 5.6 }, NUMBERS_AT = -6.75, WHEEL_AT = 8.4;
export const SIDES = [-102.5, 39.5]; // the inner faces of the two walls that hold them

// Size of one texture tile in millimetres.
export const TILE = { paint: 100, metal: 40, satin: 40, bakelite: 50, wood: 320, end: 64, cable: 11 };

// Colours are linear and multiply the texture, whose own mean is about 0.8 for metal and bakelite.
export const TINT = {
  nickel: [0.80, 0.765, 0.70], steel: [0.60, 0.585, 0.56], brass: [0.86, 0.60, 0.27], tungsten: [0.25, 0.24, 0.23],
  black: [0.030, 0.026, 0.023], brown: [0.060, 0.031, 0.017], leather: [0.13, 0.055, 0.024], thread: [0.55, 0.44, 0.24],
  red: [0.33, 0.016, 0.011], cream: [0.84, 0.76, 0.58], film: [0.075, 0.062, 0.043], rubber: [0.020, 0.019, 0.018],
  aluminium: [0.80, 0.80, 0.79], silver: [0.80, 0.77, 0.70], milk: [0.56, 0.57, 0.55], board: [0.066, 0.024, 0.015], sheet: [0.026, 0.026, 0.031],
  plate: [0.46, 0.44, 0.41], zinc: [0.17, 0.175, 0.165], // dull sheet nickel and zinc: as bare metal they mirror the dark room and turn black
  paper: [0.82, 0.77, 0.63], cord: [0.10, 0.075, 0.05],
  gun: [0.2, 0.19, 0.17], enamel: [0.027, 0.028, 0.029], olive: [0.30, 0.275, 0.215], ink: [0.022, 0.021, 0.020], cloth: [0.17, 0.062, 0.026], fibre: [0.17, 0.035, 0.022], wireRed: [0.30, 0.028, 0.018], wireGrey: [0.34, 0.29, 0.20],
};
const SURFACE = { enamel: 'enamel', cloth: 'wire', cord: 'wire', wireRed: 'wire', nickel: 'metal', steel: 'metal', brass: 'metal', tungsten: 'metal', aluminium: 'satin', silver: 'satin' }; // the rest is bakelite

export const lookOf = (name) => ({ surface: SURFACE[name] ?? 'bakelite', tint: TINT[name] });
let seed = 7, steps = 3, dense = 1;
export const fineness = () => dense;
export function setDetail(fine) { seed = 7; steps = fine; dense = fine > 3 ? 2 : 1; } // small parts and rotors are finer in the finest version
export const setSteps = (n) => { steps = n; }; // faces per bevel alone
export const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Bevels get as many faces as the version of the model allows.
export const turned = (line, { segments, ...options }) => lathe(line, { steps, segments: round(segments * (segments > 40 ? 1 : dense)), ...options });

// Slotted screw. The origin is the surface it sits on, y points outwards.
export function screw(radius, height) {
  const slot = radius * 0.17, depth = Math.min(height * 0.6, 0.9), rise = height - depth, bevel = Math.min(0.22, height * 0.3);
  const a = Math.asin(slot / radius), segments = radius > 3 ? 15 : 11;
  const half = [...circle(radius, segments, a, PI - a), [-radius * cos(a), -slot]];
  const lower = turned([[radius, 0], [radius, rise]], { segments: 32, tile: TILE.metal });
  const top = placed(plate(half, depth, { bevel, bottom: false, tile: TILE.metal, steps: 1 }), move(0, rise, 0));
  return merge([lower, turned([[radius, rise], [0, rise]], { segments: 32, tile: TILE.metal, grain: 'flat' }), top, placed(top, turn('y', PI))]);
}


export const DOWN = turn('z', -PI / 2); // y becomes x
export const FRONT = turn('x', PI / 2); // y becomes z

// A screw at a point, looking along one of the axes: '+y', '-y', '+x', '-x', '+z', '-z'.
const LOOKS = { '+y': turn('y', 0), '-y': turn('x', PI), '+x': turn('z', -PI / 2), '-x': turn('z', PI / 2), '+z': turn('x', PI / 2), '-z': turn('x', -PI / 2) };
export const screwAt = (at, look, radius = 2, height = 0.8) => placed(screw(radius, height), times(move(...at), LOOKS[look], turn('y', random() * 6.28)));

const ordered = (outline) => {
  const area = outline.reduce((s, [a, b], i) => { const [c, d] = outline[(i + 1) % outline.length]; return s + a * d - c * b; }, 0);
  return area > 0 ? outline.toReversed() : outline;
};
// Flat parts from points [across, along, rounding], each with its thickness along one axis.
export const lying = (points, y, height, options) => placed(plate(ordered(points), height, { tile: TILE.metal, ...options, holes: (options?.holes ?? []).map(ordered) }), move(0, y, 0)); // points are [x, z]
export const acrossX = (points, x, width, options) => placed(plate(ordered(points.map(([z, y, r]) => [-y, z, r])), width, // points are [z, y]
  { tile: TILE.metal, bevel: 0.3, ...options, holes: (options?.holes ?? []).map((hole) => ordered(hole.map(([z, y, r]) => [-y, z, r]))) }), times(move(x, 0, 0), DOWN));
export const facing = (points, z, depth, options) => placed(plate(ordered(points.map(([x, y, r]) => [x, -y, r])), depth, // points are [x, y]
  { tile: TILE.metal, bevel: 0.3, ...options, holes: (options?.holes ?? []).map((hole) => ordered(hole.map(([x, y, r]) => [x, -y, r]))) }), times(move(0, 0, z), FRONT));
export const rect = (a, b, c, d, r = 0.5) => [[a, b, r], [a, d, r], [c, d, r], [c, b, r]];
// The rounded strap between two points.
export function strap([ax, ay], [bx, by], width, n = 10) {
  const a = Math.atan2(by - ay, bx - ax), half = width / 2, arc = (x, y, from) => Array.from({ length: n + 1 }, (_, i) => [x + half * cos(from + (PI * i) / n), y + half * sin(from + (PI * i) / n)]);
  return [...arc(bx, by, a - PI / 2), ...arc(ax, ay, a + PI / 2)];
}
// Turned round x: the line is [radius, x, rounding].
export const roundX = (line, [y, z], x = 0, segments = 32) => placed(turned(line, { segments, tile: TILE.metal }), times(move(x, y, z), DOWN));
export const shaftX = (at, r, from, to, segments = 24) => roundX([[0, 0], [r, 0, 0.3], [r, to - from, 0.3], [0, to - from]], at, from, segments);
export const sleeveX = (at, hole, r, from, width, segments = 32) => roundX([[hole, 0], [r, 0, 0.4], [r, width, 0.4], [hole, width]], at, from, segments);
export const post = ([x, z], from, to, r = 2.8, segments = 16) => placed(turned([[0, from], [r, from, 0.3], [r, to, 0.3], [0, to]], { segments, tile: TILE.metal }), move(x, 0, z));

export function spring(from, to, radius, turns, wire = 0.5, sides = 6) {
  const steps_ = turns * 14; // along x round the origin
  return tube(Array.from({ length: steps_ + 1 }, (_, i) => {
    const a = (i / 14) * 2 * PI;
    return [from + wire + (to - from - 2 * wire) * (i / steps_), radius * cos(a), radius * sin(a)];
  }), wire, { sides, tile: 40, around: 0.1 });
}

// An even curve through a few points.
export function curve(points, step = 2) {
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    const n = Math.max(2, round(hypot(...b.map((v, k) => c[k] - v)) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  return [...out, points.at(-1)];
}

// Wires bound with a ribbon: every turn of the ribbon stands out a little.
export function boundCord(points, radius, sides = 14) {
  const pitch = 3.4, line = curve(points, pitch / 6);
  return tube(line, (i) => radius * (0.94 + 0.09 * ((i % 6) / 5)), { sides, tile: 11, around: 2, twist: 0 });
}

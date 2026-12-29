// The inner cover with everything on it, after photographs of the late Enigma I A13852 (Crypto Museum, 300002).
// All values in mm in the space of the node Cover: x to the right, y up, z from its hinge towards the viewer.
import { WINDOW } from '../../site/js/stroke.js';
import { LAMP_Z, NUMBERS_AT, ROTOR_X, ROW_X, SWITCH_AT, WHEEL_AT, TILE, acrossX, lookOf, lying, post, rect, screwAt, shaftX, strap, turned, sleeveX, DOWN } from './kit.mjs';
import { circle, merge, move, placed, times, turn } from './shapes.mjs';

const { PI, abs, asin, cos, hypot, sin } = Math;
export const LAMPS = [9, 8, 9].flatMap((count, row) => Array.from({ length: count }, (_, i) => [24 * (i - (count - 1) / 2) + ROW_X[row], LAMP_Z[row] + 158]));
const WHEELS = Object.values(ROTOR_X).map((x) => x + WHEEL_AT), WINDOWS = Object.values(ROTOR_X).map((x) => x + NUMBERS_AT), TOP = 2.6; // the upper face
const HALF = 127.6, BOLT = [120.5, LAMP_Z[2] + 158], CLIP = [107, LAMP_Z[1] + 158];
const DIAL = [60, 118], NUTS = [[102, 108], [102, 126]];
export const SHIELD = { at: [0, 4.4, 40], x: [-71, 26], depth: 88 };
export const COVER_GROUPS = {
  Cover_Inside: { parent: 'Cover', at: [0, 0, 0] },
  Rotor_Shield: { parent: 'Cover', at: SHIELD.at },
};

const ringAt = ([x, z], r, n) => circle(r, n).map(([a, b]) => [x + a, z + b]);
const AHEAD = 37.9 * Math.sin(WINDOW); // the windows lie before the top of the rotors
const window_ = (x, z, w = 9, d = 12, r = 0.6) => rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, r);

// A knurled knob or nut. The origin is its foot.
function knurled(radius, height, segments = 72) {
  const edge = Array.from({ length: segments }, (_, i) => { const a = (i * 2 * PI) / segments, r = radius - (i % 2) * 0.32; return [r * cos(a), -r * sin(a)]; });
  return merge([
    lying(edge, 0.4, height - 1.1, { bevel: 0.25, steps: 1 }),
    turned([[radius - 0.6, 0], [radius - 0.6, height - 0.8], [radius - 0.5, height, 0.5], [0, height]], { segments: 40, tile: TILE.metal, grain: 'flat' }),
  ]);
}
// A round spring clip on a lug that turns on a screw: these hold the shield and the green filter.
function clip(pivot, knob) {
  return [
    ['steel', lying(strap(pivot, knob, 9.5), TOP, 0.9, { bevel: 0.2 })],
    ['steel', screwAt([pivot[0], TOP + 0.9, pivot[1]], '+y', 2.6, 0.9)],
    ['nickel', placed(knurled(4.6, 6.6, 56), move(knob[0], TOP + 0.9, knob[1]))],
  ];
}

export function cover(segments) {
  const out = [], put = (group, look, name, ...shapes) => out.push({ group, look, name, shape: merge(shapes) });
  const nickel = [], steel = [];

  // One sheet over everything, the battery too, with its edges bent down.
  put('Cover', 'paint', 'Cover_Plate', lying(rect(-HALF, 1, HALF, 215, 1.2), 0, TOP, {
    bevel: 0.7, tile: TILE.paint, steps: 3,
    holes: [...LAMPS.map((p) => ringAt(p, 7.22, Math.min(segments, 72))), ...[-1, 1].map((s) => ringAt([s * BOLT[0], BOLT[1]], 3.4, 32)), ringAt(DIAL, 3.2, 24),
      ...WINDOWS.map((x) => window_(x, 83 + AHEAD, 9, 13, 0.8)), ...WHEELS.map((x) => window_(x, 83, 6, 70, 2))],
  }), ...[-1, 1].map((s) => lying(rect(s * 126.3 - 1.3, 2, s * 126.3 + 1.3, 214, 0.6), -1.7, 2, { tile: TILE.paint, bevel: 0.3 })));
  // The screws of the hinge and of the lamp mask.
  for (const x of [-105, -63, -21, 21, 63, 105]) steel.push(screwAt([x, TOP, 6.5], '+y', 2, 0.6));
  for (const [x, z] of [[-28, 158.7], [28, 181.3], [-110, 139.5], [110, 139.5], [-110, 199.5], [110, 199.5], ...[-123, -91, -31, 31, 91, 123].map((x) => [x, 210.5])]) steel.push(screwAt([x, TOP, z], '+y', 1.7, 0.5));

  // The two screws that hold the cover down, each with a red ring.
  const red = [];
  for (const s of [-1, 1]) {
    const here = move(s * BOLT[0], TOP, BOLT[1]);
    nickel.push(placed(turned([[6.9, 0], [6.9, 0.8, 0.3], [5, 0.9]], { segments: 48, tile: TILE.metal }), here), placed(knurled(5.8, 5.2), here));
    red.push(placed(turned([[4.3, 5.05], [4.3, 5.35, 0.1], [2.9, 5.35, 0.1], [2.9, 5.05]], { segments: 48, tile: TILE.bakelite }), here));
    nickel.push(placed(turned([[0, -15], [3, -15, 0.5], [3, 1]], { segments: 24, tile: TILE.metal }), move(s * BOLT[0], 0, BOLT[1])));
  }
  put('Cover', 'fibre', 'Cover_Rings', ...red);

  // Clips: two for the shield, two for the filter.
  for (const [look, shape] of [...clip([-81, 133.5], [-70, 126]), ...clip([36, 133.5], [25, 126]), ...[-1, 1].flatMap((s) => clip([s * (CLIP[0] + 12), CLIP[1]], [s * CLIP[0], CLIP[1]]))]) (look === 'steel' ? steel : nickel).push(shape);

  // The switch: a nickel arc with the names of its places, and a black pointer.
  const arc = (from, to, r, n) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [DIAL[0] + r * cos(a), DIAL[1] - r * sin(a)]; });
  const [a0, a1] = [-0.42, 3.42], ends = (a, from) => Array.from({ length: 13 }, (_, i) => { const b = from + (PI * i) / 12; return [DIAL[0] + 23.6 * cos(a) + 4.9 * cos(b), DIAL[1] - 23.6 * sin(a) - 4.9 * sin(b)]; });
  put('Cover', 'plate', 'Power_Dial', lying([...arc(a0, a1, 28.5, 64), ...ends(a1, a1).slice(1, -1), ...arc(a1, a0, 18.7, 64), ...ends(a0, a0 + PI).slice(1, -1)], TOP, 0.7, { bevel: 0.2, smooth: true }));
  for (const a of [a0 + 0.03, a1 - 0.03]) steel.push(screwAt([DIAL[0] + 23.6 * cos(a), TOP + 0.7, DIAL[1] - 23.6 * sin(a)], '+y', 1.9, 0.5));
  const pointer = [[-14, -4.8, 1.2], [-14, 4.8, 1.2], [7, 4.8, 1], [16.6, 0, 0.7], [7, -4.8, 1]];
  put('Cover', 'black', 'Power_Pointer', placed(merge([lying(pointer, 1.4, 6.4, { bevel: 0.9, steps: 3, tile: TILE.bakelite }), placed(turned([[6.4, 0], [6.4, 1.6, 0.3], [0, 1.6]], { segments: 40, tile: TILE.bakelite }), move(0, 0, 0))]), times(move(DIAL[0], TOP, DIAL[1]), turn('y', SWITCH_AT))));
  nickel.push(placed(turned([[2.2, 0], [2.2, 0.5, 0.3], [0, 0.6]], { segments: 24, tile: TILE.metal }), move(DIAL[0], TOP + 7.8, DIAL[1])));

  // Terminals for a battery outside, one behind the other.
  for (const [x, z] of NUTS) {
    nickel.push(placed(knurled(5.4, 4.6, 64), move(x, TOP + 0.3, z)), placed(turned([[1.7, 0], [1.7, 7.2, 0.5], [2.1, 8, 0.7], [1.5, 9.6, 0.8], [0, 9.8]], { segments: 24, tile: TILE.metal }), move(x, TOP, z)));
    steel.push(screwAt([x - 7.6, TOP, z + 4.6], '+y', 1.7, 0.5));
  }
  put('Cover', 'nickel', 'Cover_Nickel', ...nickel);
  put('Cover', 'steel', 'Cover_Steel', ...steel);

  // The long hinge at the back. One half of its tubes belongs to the case.
  const tube = [turned([[0.6, 0], [2.1, 0, 0.2], [2.1, 13.7, 0.2], [0.6, 13.7]], { segments: 16, tile: TILE.metal })], parts = [[], []];
  for (let i = 0; i < 17; i++) parts[i % 2].push(placed(tube[0], times(move(-119 + i * 14, 0.2, -0.4), DOWN)));
  put('Cover', 'steel', 'Cover_Hinge', ...parts[0], lying(rect(-119, 0, 119, 11, 0.4), -0.9, 0.9, { bevel: 0.2 }));
  out.push({ group: 'Body', look: 'steel', name: 'Cover_Hinge_Fixed', shape: placed(merge([...parts[1], lying(rect(-119, -2.9, 119, -1.6, 0.2), -6, 6, { bevel: 0.2 })]), move(0, 101, -158)) });

  shield(put);
  underside(put, segments);
  return out;
}

// A small door over the thumbwheels with a hump for each, so that no dust gets in and no wheel is turned by chance.
// It has the windows of the numbers. Its own space: the origin is the axis of its hinge.
function shield(put) {
  const [x0, x1] = SHIELD.x, sheet = [], frames = [], screws = [], black = [], glass = [];
  const axis = [63 - 101 - SHIELD.at[1], -75 + 158 - SHIELD.at[2]], base = -1.7, thick = 1.9; // the axis of the rotors as y, z
  const wheels = WHEELS, windows = WINDOWS;
  sheet.push(lying(rect(x0, 2.4, x1, SHIELD.depth, 1), base, thick, { bevel: 0.7, steps: 3, tile: TILE.bakelite, holes: [...windows.map((x) => window_(x, axis[1] + AHEAD, 9, 13, 0.6)), ...wheels.map((x) => window_(x, axis[1], 7, 66, 1.5))] }));
  // The bare edge of the sheet, where the black has worn off, stands out by a hair.
  const bare = lying(rect(x0 - 0.35, 2.05, x1 + 0.35, SHIELD.depth + 0.35, 1.2), base, 0.95, { bevel: 0.25, holes: [rect(x0 + 0.6, 3, x1 - 0.6, SHIELD.depth - 0.6, 0.5)] });
  // A hump: a bent strip over the wheel between two cheeks.
  const [outer, inner, floor] = [53.4, 51.9, base + 0.6], half = (r) => Math.acos((floor - axis[0]) / r);
  const line = (r, n, to = half(r)) => Array.from({ length: n + 1 }, (_, i) => { const a = -to + (2 * to * i) / n; return [axis[1] + r * sin(a), axis[0] + r * cos(a)]; });
  for (const x of wheels) {
    black.push(acrossX([...line(outer, 40), ...line(inner, 40).reverse()], x - 5, 10, { bevel: 0.7, steps: 3, tile: TILE.bakelite }));
    for (const s of [x - 5, x + 3.9]) black.push(acrossX(line(outer - 0.4, 40), s, 1.1, { bevel: 0.3, tile: TILE.bakelite }));
  }
  for (const x of windows) {
    const z = axis[1] + AHEAD;
    frames.push(lying([[x - 6.3, z - 8.2, 0.6], [x - 6.3, z + 8.2, 0.6], [x - 3, z + 8.2, 0.5], [x - 3, z + 13.4, 2.6], [x + 3, z + 13.4, 2.6], [x + 3, z + 8.2, 0.5], [x + 6.3, z + 8.2, 0.6], [x + 6.3, z - 8.2, 0.6], [x + 3, z - 8.2, 0.5], [x + 3, z - 13.4, 2.6], [x - 3, z - 13.4, 2.6], [x - 3, z - 8.2, 0.5]],
      base + thick, 0.7, { bevel: 0.18, holes: [window_(x, z, 8, 11, 0.6)] }));
    for (const s of [-10.8, 10.8]) screws.push(screwAt([x, base + thick + 0.7, z + s], '+y', 2, 0.8));
    glass.push(lying(window_(x, z, 9, 13, 0.4), base + 0.5, 0.4, { bevel: 0.05 }));
  }
  put('Rotor_Shield', 'enamel', 'Rotor_Shield_Sheet', ...sheet, ...black);
  put('Rotor_Shield', 'plate', 'Rotor_Shield_Frames', ...frames, bare);
  put('Rotor_Shield', 'nickel', 'Rotor_Shield_Pin', shaftX([0, 0], 1.9, x0 + 1, x1 - 1, 20), lying(rect(x0 + 1, 0, x1 - 1, 6, 0.4), base + thick, 0.6, { bevel: 0.15 }));
  put('Rotor_Shield', 'steel', 'Rotor_Shield_Screws', ...screws);
  put('Rotor_Shield', 'glass', 'Rotor_Shield_Glass', ...glass);
  put('Cover', 'nickel', 'Rotor_Shield_Leaf', lying(rect(x0 + 1, SHIELD.at[2] - 11, x1 - 1, SHIELD.at[2] - 0.5, 0.5), TOP, 0.7, { bevel: 0.15 }));
}

// Seen when the cover is up: the film with the letters is held by a black mask with a collar round each lamp.
function underside(put, segments) {
  const width = 111, from = 136.7, to = 203.3;
  put('Cover', 'sheet', 'Letter_Film', lying(rect(-width, from, width, to, 1), -0.5, 0.4, { bevel: 0.1, tile: TILE.bakelite }));
  put('Cover_Inside', 'cream', 'Film_Back', lying(rect(-width, from, width, to, 1), -0.8, 0.3, { bevel: 0.05, tile: TILE.bakelite }));
  put('Cover_Inside', 'paint', 'Lamp_Mask', lying(rect(-width, from, width, to, 1), -2, 1.2, { bevel: 0.2, steps: 1, tile: TILE.paint, holes: LAMPS.map((p) => ringAt(p, 8.9, 24)) }));
  // Below the switch a disc that turns its contact, and the ends of screws.
  const disc = placed(turned([[0, -5], [9, -5, 0.4], [9, -3.4, 0.4], [3, -3.2, 0.3], [3, 0.5]], { segments: 40, tile: TILE.metal, grain: 'flat' }), move(DIAL[0], 0, DIAL[1]));
  const ends = [[-109, 139.1], [109, 139.1], [-109, 200.9], [109, 200.9], [-28, 158.7], [28, 181.3]].map(([x, z]) => [x, z, -2]).concat([[-81, 133.5, 0], [36, 133.5, 0], [-CLIP[0] - 12, CLIP[1], 0], [CLIP[0] + 12, CLIP[1], 0], ...NUTS.map((p) => [...p, 0])]);
  const nut = turned([[0, -1.7], [2.2, -1.7, 0.3], [2.4, 0.2]], { segments: 6, tile: TILE.metal });
  put('Cover_Inside', 'steel', 'Cover_Inside_Steel', disc, ...ends.map(([x, z, y]) => placed(nut, move(x, y, z))));
  // The warning about the size of the lamps.
  put('Cover_Inside', 'cream', 'Lamp_Note', lying(rect(4, 14.5, 74, 33.5, 0.8), -0.7, 0.75, { bevel: 0.12, tile: TILE.bakelite }));
  put('Cover_Inside', 'nickel', 'Lamp_Note_Rivets', ...[7, 71].map((x) => placed(turned([[0, -1.3], [1.1, -1.2, 0.5], [1.4, -0.6]], { segments: 16, tile: TILE.metal }), move(x, 0, 24))));
}
export const lampCollar = (segments) => [{ ...lookOf('black'), shape: turned([[8.5, 0], [8.5, -5.2, 0.4], [9.5, -5.2, 0.5], [9.9, 0]], { segments, tile: TILE.bakelite }) }];
export { DIAL };

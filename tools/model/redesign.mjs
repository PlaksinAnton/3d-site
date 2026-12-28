// The machine as the site shows it: which parts of the source stay, which are drawn anew, and what
// everything is made of. Gives a list of shapes; a shape that repeats is listed once with all its places.
import { BODY, bounds, readSource } from './source.mjs';
import { isText } from './labels.mjs';
import { drape } from './drape.mjs';
import { WIRE, loom, soften, wireShape } from './loom.mjs';
import { stepping } from './stepping.mjs';
import { simplify } from './simplify.mjs';
import { IDENTITY, circle, lathe, merge, move, placed, plate, scale, times, tube, turn } from './shapes.mjs';

const { PI, cos, sin, hypot, round, abs } = Math;
const mm = 1000;

// Size of one texture tile in millimetres.
export const TILE = { paint: 100, metal: 40, satin: 40, bakelite: 50, wood: 320, end: 64, cable: 11 };

// Colours are linear and multiply the texture, whose own mean is about 0.8 for metal and bakelite.
const TINT = {
  nickel: [0.80, 0.765, 0.70], steel: [0.60, 0.585, 0.56], brass: [0.86, 0.60, 0.27], tungsten: [0.25, 0.24, 0.23],
  black: [0.030, 0.026, 0.023], brown: [0.060, 0.031, 0.017], leather: [0.13, 0.055, 0.024], thread: [0.55, 0.44, 0.24],
  red: [0.33, 0.016, 0.011], cream: [0.84, 0.76, 0.58], film: [0.075, 0.062, 0.043], rubber: [0.020, 0.019, 0.018],
  aluminium: [0.80, 0.80, 0.79], silver: [0.80, 0.77, 0.70], milk: [0.56, 0.57, 0.55], board: [0.066, 0.024, 0.015], sheet: [0.026, 0.026, 0.031],
  fibre: [0.17, 0.035, 0.022], wireRed: [0.30, 0.028, 0.018], wireGrey: [0.34, 0.29, 0.20],
};
const SURFACE = { nickel: 'metal', steel: 'metal', brass: 'metal', tungsten: 'metal', aluminium: 'satin', silver: 'satin' }; // the rest is bakelite

const lookOf = (name) => ({ surface: SURFACE[name] ?? 'bakelite', tint: TINT[name] });
let seed = 7, steps = 3, dense = 1;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Bevels get as many faces as the version of the model allows.
const turned = (line, { segments, ...options }) => lathe(line, { steps, segments: round(segments * (segments > 40 ? 1 : dense)), ...options });

// Where the ring of numbers and the thumbwheel sit on a rotor, in mm from its middle. The source has them the other
// way round, with the wheel at -10 and the numbers at 2.5.
const NUMBERS_AT = -7.6, WHEEL_AT = 7.6;

// ---------- New shapes ----------

// Round key: a nickel ring that holds a dark disc under a clear cover, on a steel stem. The origin is the top of the ring.
function key(segments) {
  const ring = turned([[2.6, -5.6, 0.3], [4.0, -5.6, 0.4], [5.2, -3.7, 0.8], [7.55, -3.2, 0.9], [8, -1.2, 0.8], [7.75, 0, 0.55], [7.05, 0, 0.3], [6.92, -1.1]], { segments, tile: TILE.metal });
  const stem = turned([[2.4, -40], [2.4, -5.0]], { segments: 24, tile: TILE.metal });
  const disc = turned([[6.95, -1.0], [0, -1.08]], { segments, tile: TILE.bakelite, grain: 'flat' });
  const cover = turned([[6.98, -0.45], [4.6, -0.2, 5], [0, -0.12]], { segments, grain: 'flat' });
  return [{ ...lookOf('nickel'), shape: ring }, { ...lookOf('steel'), shape: stem }, { ...lookOf('black'), shape: disc }, { surface: 'glass', shape: cover }];
}

// Clear film in a lamp window; the round hole belongs to the cover. The origin is the top of the cover.
const lampWindow = (segments) => [{ surface: 'glass', shape: turned([[7.2, -2.2], [0, -2.15]], { segments, grain: 'flat' }) }];

// The cover over rotors and lamps, with clean round holes. From left to right each rotor has a window for its
// number and then a slot for its thumbwheel.
const LAMP_ROWS = [[158, 9], [178, 8], [198, 9]]; // z and number of lamps
function cover(segments) {
  const box = (x, z, w, d, r) => [[x - w / 2, z - d / 2, r], [x - w / 2, z + d / 2, r], [x + w / 2, z + d / 2, r], [x + w / 2, z - d / 2, r]];
  const hole = (x, z, r) => circle(r, segments).map(([a, b]) => [x + a, z + b]);
  const lamps = LAMP_ROWS.flatMap(([z, count]) => Array.from({ length: count }, (_, i) => hole(-24 * ((count - 1) / 2) + 24 * i, z, 7.22)));
  return placed(plate([[-124, 1, 0.5], [-124, 215, 0.5], [124, 215, 0.5], [124, 86, 0.5], [70, 86, 0.5], [70, 1, 0.5]], 2.6, {
    bevel: 0.35, tile: TILE.paint, steps: 2,
    holes: [...lamps, ...[-112, 112].map((x) => hole(x, 178, 4.21)), hole(100, 118, 9.02),
      ...[-52, -14, 24].flatMap((x) => [box(x + NUMBERS_AT, 83, 10, 15, 1.6), box(x + WHEEL_AT, 83, 7.6, 70, 2)])],
  }), IDENTITY);
}

// Under the windows lies one film with the letters, cream coloured on its back. A black mask holds it from below,
// with a collar round each lamp, so that a lamp lights only its own letter.
const lampCollar = (segments) => [{ ...lookOf('black'), shape: turned([[8.5, 0], [8.5, -5.2, 0.4], [9.5, -5.2, 0.5], [9.9, 0]], { segments, tile: TILE.bakelite }) }];
function lampMask() {
  const width = 107, from = 147.2, to = 208.8, at = [];
  for (const [z, count] of LAMP_ROWS) for (let i = 0; i < count; i++) at.push([24 * (i - (count - 1) / 2), z]);
  const sheet = (w, a, b, r) => [[-w, a, r], [-w, b, r], [w, b, r], [w, a, r]];
  const nut = turned([[0, -1.5], [2.1, -1.5, 0.3], [2.3, 0]], { segments: 6, tile: TILE.metal });
  const nuts = [[-104, 149.6], [104, 149.6], [-104, 206.4], [104, 206.4]].map(([x, z]) => placed(nut, move(x, -2, z)));
  return [
    { ...lookOf('cream'), shape: placed(plate(sheet(width, from, to, 1), 0.4, { bevel: 0.1, tile: TILE.bakelite }), move(0, -0.8, 0)) },
    { surface: 'paint', shape: placed(plate(sheet(width, from, to, 1), 1.2, { bevel: 0.2, steps: 1, tile: TILE.paint, holes: at.map(([x, z]) => circle(8.9, 24).map(([a, b]) => [x + a, z + b])) }), move(0, -2, 0)) },
    { ...lookOf('steel'), shape: merge(nuts) },
  ];
}

// Flat-topped bulb, screwed in so deep that little of the brass shows. The origin is the top of the lamp board.
function bulb(segments) {
  const post = (x) => placed(turned([[0.16, 2.6], [0.16, 5.0, 0.1], [0, 5.0]], { segments: 6 }), move(x, 0, 0));
  return [
    { ...lookOf('brass'), shape: turned([[5.2, 0], [5.2, 0.6, 0.25], [4.5, 0.8, 0.2], [4.3, 1.8]], { segments, tile: TILE.metal }) },
    // Frosted glass outside, the hollow inside, and in it the stem with the filament.
    { ...lookOf('milk'), shape: turned([[4.2, 1.5], [4.5, 2.4, 0.8], [5.6, 3.9, 1.4], [5.75, 5.7, 1.2], [5.3, 6.3, 0.5], [4.9, 6.3, 0.2], [4.7, 5.5, 0.6], [3.9, 2.7]], { segments, tile: TILE.bakelite, grain: 'flat' }) },
    { ...lookOf('nickel'), shape: turned([[3.95, 2.8], [2.6, 2.3, 1.5], [0, 2.2]], { segments, tile: TILE.metal, grain: 'flat' }) },
    { ...lookOf('milk'), shape: turned([[1.2, 2.2], [0.8, 3.0, 0.4], [0, 3.2]], { segments: 16, tile: TILE.bakelite }) },
    { ...lookOf('tungsten'), shape: merge([post(-1.1), post(1.1)]) },
    { ...lookOf('tungsten'), shape: placed(tube(Array.from({ length: 49 }, (_, i) => [-1.1 + 2.2 * (i / 48), 0.22 * sin(i * 0.785), 0.22 * cos(i * 0.785) - 0.22]), 0.06, { sides: 4, tile: 4 }), move(0, 4.95, 0)) },
    { surface: 'bulb', shape: turned([[4.95, 6.2], [3.6, 6.7, 3], [0, 6.75]], { segments, grain: 'flat' }) },
  ];
}

// Brass jack of the plugboard, open in front. The origin is the front of the plate, y points outwards.
function jack(radius, segments) {
  const hole = radius * 0.62;
  return [
    { ...lookOf('brass'), shape: turned([[radius, -0.1], [radius, 0.6, 0.25], [radius - 0.55, 0.92, 0.25], [hole + 0.25, 0.92, 0.3], [hole, 0.3, 0.2], [hole, -5]], { segments, tile: TILE.metal, steps: 1 }) },
    { ...lookOf('rubber'), shape: turned([[hole, -4.6], [0, -4.6]], { segments: 16 }) },
  ];
}

// Slotted screw. The origin is the surface it sits on, y points outwards.
function screw(radius, height) {
  const slot = radius * 0.17, depth = Math.min(height * 0.6, 0.9), rise = height - depth, bevel = Math.min(0.22, height * 0.3);
  const a = Math.asin(slot / radius), segments = radius > 3 ? 15 : 11;
  const half = [...circle(radius, segments, a, PI - a), [-radius * cos(a), -slot]];
  const lower = turned([[radius, 0], [radius, rise]], { segments: 32, tile: TILE.metal });
  const top = placed(plate(half, depth, { bevel, bottom: false, tile: TILE.metal, steps: 1 }), move(0, rise, 0));
  return merge([lower, turned([[radius, rise], [0, rise]], { segments: 32, tile: TILE.metal, grain: 'flat' }), top, placed(top, turn('y', PI))]);
}

// Rotor as on a Wehrmacht machine. Its axis is x; shapes are drawn along y and laid down.
const DOWN = turn('z', -PI / 2); // y becomes x
function rotor() {
  const metal = [], dark = [], polished = [], silver = [];
  const lay = (shape, x = 0) => placed(shape, times(move(x, 0, 0), DOWN));
  // Thumbwheel: 26 round notches.
  const wheel = [];
  for (let i = 0; i < 26 * 10 * dense; i++) {
    const t = i / 260 / dense, a = t * 2 * PI + PI / 26, r = 49.3 + 1.2 * cos(26 * t * 2 * PI);
    wheel.push([r * cos(a), -r * sin(a)]);
  }
  polished.push(lay(plate(wheel, 5.2, { bevel: 0.45, tile: TILE.metal, steps: 2, smooth: true }), WHEEL_AT - 2.6));
  // Ratchet: 26 slanted teeth.
  const teeth = [];
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * PI) / 26 + (7 * PI) / 180, p = (r, b, e) => [r * cos(a - b), -r * sin(a - b), e];
    teeth.push(p(38.3, 0, 0.35), p(37.0, -0.09, 0), p(35.0, -0.205, 0.4));
  }
  dark.push(lay(plate(teeth.map(([x, z, e]) => [x, z, e]), 3, { bevel: 0.18, tile: TILE.bakelite, steps: 1 }), 10.2));
  // Bodies of resin, and the ring with the numbers: nickel silver with black figures.
  dark.push(lay(turned([[9, -16], [31.6, -16, 0.4], [32.0, -15.4, 0.3], [33.2, -15.4, 0.3], [34, -14.8, 0.6], [34, -13.8]], { segments: round(96 * dense), tile: TILE.bakelite, grain: 'flat' })));
  dark.push(lay(turned([[33, 13.1], [33, 15.5, 0.6], [32.2, 16, 0.4], [28.9, 16, 0.2], [28.7, 15.6, 0.2], [23.2, 15.6, 0.2], [23, 16, 0.2], [9, 16]], { segments: round(96 * dense), tile: TILE.bakelite, grain: 'flat' })));
  silver.push(lay(turned([[33.5, -14.4], [36.8, -14.4, 0.2], [37.3, -13.6, 0.2], [37.9, -13.4, 0.25], [37.9, -1.9, 0.25], [37.3, -1.7, 0.2], [37.0, -1.2]], { segments: round(128 * dense), tile: TILE.metal })));
  metal.push(lay(turned([[37, -1.85], [37.75, -1.6, 0.2], [37.75, -0.8, 0.2], [33, -0.7]], { segments: round(128 * dense), tile: TILE.metal })));
  // The drum between the ring and the wheel is bare metal, held by small screws.
  silver.push(lay(turned([[33.5, -0.8], [33.5, 5.1]], { segments: round(128 * dense), tile: TILE.metal })));
  for (const a of [1.35, 2.6, 4.0, 5.3]) metal.push(placed(screw(1.25, 0.45), times(turn('x', a), move(2.3, 33.45, 0), turn('y', a * 9))));
  // Brass bush through the middle.
  const brass = [lay(turned([[5, -18.4], [8.4, -18.4, 0.3], [9, -17.8, 0.3], [9, -16]], { segments: 48, tile: TILE.metal })), lay(turned([[9, 16], [9, 17.8, 0.3], [8.4, 18.4, 0.3], [5, 18.4, 0.2], [5, 14]], { segments: 48, tile: TILE.metal }))];
  // 26 spring pins on the right side, 26 flat contacts on the left.
  const pin = turned([[1.9, 0], [1.9, 0.25, 0.1], [1.3, 0.25], [1.3, 1.3, 0.55], [0.55, 1.95, 0.6], [0, 2.0]], { segments: 14, tile: TILE.metal, steps: 2 });
  const contact = turned([[2.1, 0], [2.1, 0.5, 0.2], [0.8, 0.6, 0.3], [0, 0.45]], { segments: 14, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * PI) / 26 + 0.12, y = 26 * cos(a), z = 26 * sin(a);
    brass.push(placed(pin, times(move(15.6, y, z), DOWN, turn('y', i))), placed(contact, times(move(-16, y, z), turn('z', PI / 2), turn('y', i))));
  }
  const small = screw(2.2, 0.7);
  for (const a of [0.9, 3.0, 5.1]) metal.push(placed(small, times(move(16, 16 * cos(a), 16 * sin(a)), DOWN, turn('y', a * 7))), placed(small, times(move(-16, 16 * cos(a), 16 * sin(a)), turn('z', PI / 2), turn('y', a * 5))));
  // Setting of the ring: a flat steel spring in a recess of the resin, with a red triangle that points at the number.
  const b = (36 * PI) / 180, seat = times(turn('x', b), move(-12.7, 33.52, 0));
  metal.push(placed(plate([[12.25, 2.1], [12.25, -2.1], [14.6, -2.1, 0.9], [15.35, -1.0, 0.7], [15.35, 1.0, 0.7], [14.6, 2.1, 0.9]].map(([x, z, r]) => [x, z, r]), 0.5, { bevel: 0.15, tile: TILE.metal, bottom: false }), seat));
  const mark = placed(plate([[12.5, 0], [14.7, 1.45], [14.7, -1.45]], 0.35, { bevel: 0.1, tile: TILE.bakelite, bottom: false, steps: 1 }), times(seat, move(0, 0.46, 0)));
  return [
    { ...lookOf('aluminium'), shape: merge(polished) }, { ...lookOf('silver'), shape: merge(silver) }, { ...lookOf('steel'), shape: merge(metal) }, { ...lookOf('brass'), shape: merge(brass) },
    { ...lookOf('black'), shape: merge(dark) }, { ...lookOf('red'), shape: mark },
  ];
}

const spindle = () => [
  { ...lookOf('steel'), shape: placed(turned([[4.9, -110], [4.9, 74]], { segments: 40, tile: TILE.metal }), DOWN) },
  { ...lookOf('nickel'), shape: placed(turned([[5, -116], [7.2, -116, 0.5], [8, -115.2, 0.5], [8, -108.8, 0.5], [7.2, -108, 0.4], [4.8, -108]], { segments: 48, tile: TILE.metal }), DOWN) },
];

function reflector() {
  const pins = [];
  const pin = turned([[2.0, 0], [2.0, 0.3, 0.1], [1.3, 0.3], [1.3, 1.2, 0.5], [0, 1.8]], { segments: 14, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) { const a = (i * 2 * PI) / 26 + 0.12; pins.push(placed(pin, times(move(-70.6, 26 * cos(a), 26 * sin(a)), DOWN))); }
  return [
    { ...lookOf('silver'), shape: placed(turned([[9, -99], [37.2, -99, 0.4], [38, -98.2, 0.6], [38, -73.4, 0.4], [37, -73]], { segments: round(128 * dense), tile: TILE.metal, grain: 'flat' }), DOWN) },
    { ...lookOf('black'), shape: placed(turned([[37, -73.4], [37, -71.4, 0.6], [36.2, -70.6, 0.4], [9, -70.6]], { segments: round(96 * dense), tile: TILE.bakelite, grain: 'flat' }), DOWN) },
    { ...lookOf('brass'), shape: merge(pins) },
  ];
}

function entryDisc() {
  const contacts = [];
  const contact = turned([[2.1, 0], [2.1, 0.6, 0.2], [0.8, 0.7, 0.3], [0, 0.55]], { segments: 14, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) { const a = (i * 2 * PI) / 26 + 0.12; contacts.push(placed(contact, times(move(45, 26 * cos(a), 26 * sin(a)), turn('z', PI / 2)))); }
  // Small brass eyelets on the back, where the wires come out.
  const eyelet = turned([[WIRE + 0.75, 0], [WIRE + 0.7, 0.3, 0.12], [WIRE + 0.1, 0.45, 0.1], [WIRE + 0.05, 0]], { segments: 16, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) { const a = (i * 2 * PI) / 26 + 0.12; contacts.push(placed(eyelet, times(move(59, 26 * cos(a), 26 * sin(a)), DOWN))); }
  return [
    { ...lookOf('black'), shape: placed(turned([[9, 45], [35, 45, 0.4], [36, 46, 0.6], [36, 58, 0.6], [35, 59, 0.4], [9, 59]], { segments: round(96 * dense), tile: TILE.bakelite, grain: 'flat' }), DOWN) },
    { ...lookOf('brass'), shape: merge(contacts) },
  ];
}

// ---------- The case ----------

// The front hangs on a piano hinge, as on the real machine: its pin runs along the inner lower edge of the board.
// Opened, the board lies on the table with its inside level with the plate on the floor of the case.
const HINGE = [0, 9, 161]; // mm

// Changes the source where the real case is built in another way: the hinge of the front, no feet,
// the numbers of a rotor to the left of its thumbwheel.
export function refit(source) {
  const flap = source.groups.Case_Flap, old = flap.translation.map((v) => v * mm);
  flap.translation = HINGE.map((v) => v / mm);
  const shifted = (part, x) => ({ ...part, position: part.position.map((v, i) => (i % 3 ? v : v + x / mm)) });
  source.parts = source.parts.map((part) => {
    const { min, max } = bounds(part.position), width = (max[0] - min[0]) * mm;
    if (/^Rotor_/.test(part.group) && isText(part)) return shifted(part, NUMBERS_AT - 2.5);
    if (part.node === 'Case_Base' && width < 3 && Math.min(Math.abs(min[0]), Math.abs(max[0])) * mm > 142) return shifted(part, min[0] > 0 ? -0.65 : 0.65); // catches of the lid touch their plates
    if (part.node === 'Keyboard_Plate' && width.toFixed(0) === '222') return { ...part, position: part.position.map((v, i) => (i % 3 ? v : v * 1.123)) }; // bars under the keys reach the walls
    if (part.node !== 'Cover') return part;
    if (isText(part) || /^(9.9|15.0)$/.test(width.toFixed(1))) return shifted(part, NUMBERS_AT - 2.5); // window, its frame and number
    return width.toFixed(1) === '11.6' ? shifted(part, WHEEL_AT + 10) : part; // raised rim of the slot
  }).filter((part) => {
    const size = sizeOf(part), { min } = bounds(part.position);
    if (part.node === 'Case_Base' && min[1] < -0.003) return false; // feet
    if (part.node === 'Chassis' && part.material === 'Enigma_Parts' && min[2] * mm < -14 && min[2] * mm > -40 && size[1] < 40) return false; // loose hooks before the rotors, see stepping.mjs
    if (part.group !== 'Case_Flap') return true;
    if (part.material === 'Enigma_Wood') return size[1] > 50; // no rails inside
    return part.material !== 'Enigma_Parts' || min[1] > 0.02; // the two short hinges outside
  }).map((part) => {
    const size = sizeOf(part), board = part.material === 'Enigma_Wood';
    const floor = board && part.node === 'Case_Base' && size[0] > 200 && size[2] > 200;
    if (part.group !== 'Case_Flap' && !floor) return part;
    const position = part.position.slice();
    for (let i = 0; i < position.length; i += 3) {
      if (floor) { if (position[i + 2] > 0) position[i + 2] -= 0.0018; continue; } // room for the pin
      const low = board && position[i + 1] < 0.05;
      position[i + 1] = low ? position[i + 1] + 0.0018 : position[i + 1] + (old[1] - HINGE[1]) / mm;
      position[i + 2] += (old[2] - HINGE[2]) / mm;
    }
    return { ...part, position };
  });
  source.rootTranslation = [source.rootTranslation[0], 0, source.rootTranslation[2]];
  return source;
}

// Both halves of the piano hinge. The pin is the origin, x runs along it.
function hinge() {
  const half = 129, step_ = 12, r = 1.5;
  const strip = (width, height, depth) => placed(plate([[-width, depth, 0.4], [width, depth, 0.4], [width, 0, 0.4], [-width, 0, 0.4]], height, { bevel: 0.2, tile: TILE.metal }), IDENTITY);
  const knuckle = turned([[0.6, 0], [r, 0, 0.2], [r, step_ - 0.3, 0.2], [0.6, step_ - 0.3]], { segments: 24, tile: TILE.metal });
  const tubes = [[], []];
  for (let i = 0, x = -half; x + step_ <= half + 0.01; x += step_, i++) tubes[i % 2].push(placed(knuckle, times(move(x, 0, 0), DOWN)));
  const pin = placed(turned([[0, -half - 0.6], [0.75, -half - 0.6, 0.2], [0.75, half + 0.6, 0.2], [0, half + 0.6]], { segments: 16, tile: TILE.metal }), DOWN);
  const head = screw(2.4, 0.45), heads = [];
  for (const x of [-112, -56, 0, 56, 112]) heads.push(placed(head, times(move(x, 0, -7.5), turn('y', x))));
  // The fixed leaf lies on the floor of the case; the other one is screwed under the lower edge of the front.
  return [
    { name: 'Case_Hinge_Fixed', group: BODY, ...lookOf('steel'), shape: merge([placed(strip(half, 0.9, 12.6), move(0, -0.95, -13.8)), pin, ...tubes[0], ...heads]) },
    { name: 'Case_Hinge_Moving', group: 'Case_Flap', ...lookOf('steel'), shape: merge([placed(strip(half, 0.8, 7.4), move(0, 0.95, 1.1)), ...tubes[1]]) },
  ];
}

// ---------- Parts that stay ----------

// What a part of the source is made of, from the colour and the metal value it has there.
function lookFrom([r, , b, metal], node, size) {
  if (metal > 120) return lookOf(b / r < 0.75 ? 'brass' : 'nickel');
  if (r > 140 && b < 80) return lookOf('red');
  if (/Case_Base/.test(node) && size[0] > 90) return lookOf('leather');
  if (/Case_Base/.test(node) && size[0] < 3) return lookOf('thread');
  if (r > 180) return lookOf('cream');
  return lookOf('black');
}

// Lays the tile straight on from six sides. The texture runs along the longest side of the part.
function wrap(shape, tile, shift = [0, 0], wanted = () => true) {
  const { min, max } = bounds(shape.position), size = max.map((v, k) => v - min[k]);
  const position = [], normal = [], uv = [];
  for (let t = 0; t < shape.index.length; t += 3) {
    const v = [shape.index[t], shape.index[t + 1], shape.index[t + 2]];
    const p = v.map((i) => shape.position.subarray(i * 3, i * 3 + 3)), n = v.map((i) => shape.normal.subarray(i * 3, i * 3 + 3));
    const u = [0, 1, 2].map((k) => p[1][k] - p[0][k]), w = [0, 1, 2].map((k) => p[2][k] - p[0][k]);
    const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]].map(abs);
    const out = face.indexOf(Math.max(...face));
    if (!wanted(out)) continue;
    const [a, b] = [0, 1, 2].filter((k) => k !== out).sort((i, j) => size[j] - size[i]);
    // Keep the picture unmirrored, or its relief would look pressed in.
    const sign = Math.sign([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]][out]) * ((b - a + 3) % 3 === 1 ? 1 : -1) || 1;
    for (const k of [0, 1, 2]) { position.push(...p[k]); normal.push(...n[k]); uv.push(p[k][a] / tile + shift[0], (sign * p[k][b]) / tile + shift[1] + out * 0.37); }
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), index: Uint32Array.from({ length: position.length / 3 }, (_, i) => i) };
}

const sizeOf = (part) => { const { min, max } = bounds(part.position); return max.map((v, k) => (v - min[k]) * mm); };
const middleOf = (part) => { const { min, max } = bounds(part.position); return max.map((v, k) => ((v + min[k]) / 2) * mm); };

// The sleeve of a plug, where its cable comes out, points down. In the lowest row it would stick into the floor
// of the case, and the source let the cable out through the side of the plug. There the sleeve looks to the viewer.
const isSleeve = (part) => part.group.startsWith('Cable_') && part.material === 'Enigma_Parts' && part.index.length === 336 * 3;
function sleeveOf(part, groups) {
  const [x, y, z] = middleOf(part), low = groups[part.group].translation[1] * mm + y - 3 < 8;
  if (!low) return { mouth: [x, y - 3, z], out: [0, -1, 0], place: IDENTITY };
  const middle = [x, y + 6.4, z + 8.7];
  return { mouth: [x, middle[1], middle[2] + 3], out: [0, 0, 1], place: times(move(...middle), turn('x', -PI / 2), move(-x, -y, -z)) };
}

// The line through the middle of a cable of the source. Its last rings are disordered in the source,
// so both ends are drawn anew into the sleeves of their plugs.
function cablePath(part, sleeves) {
  const rings = new Map(), sides = 14;
  // The first 14 points close the end; after that the skin repeats ring by ring, and equal places are one point.
  const seen = new Set(), points = [];
  for (let i = 0; i < part.position.length; i += 3) {
    const p = Array.from(part.position.subarray(i, i + 3), (v) => v * mm), k = p.map((v) => round(v * 100)).join();
    if (!seen.has(k)) { seen.add(k); points.push(p); }
  }
  for (let i = 0; i + sides <= points.length; i += sides) rings.set(i, [0, 1, 2].map((k) => points.slice(i, i + sides).reduce((s, p) => s + p[k], 0) / sides));
  const away = (a, b) => hypot(...a.map((v, k) => v - b[k])), old = [...rings.values()];
  if (old.some((p, i) => i && away(p, old[i - 1]) > 12)) throw new Error(`${part.id}: the rings of the cable were not found`);
  // A thick cable makes no sharp corners.
  const line = soften(old, 6);
  // Both ends: 7 mm inside the sleeve, a straight piece along its axis, then one easy bend into the old line.
  for (const straight of [5, 5]) {
    line.reverse(); // first the start, then the end
    const last = line.at(-1), { mouth, out } = sleeves.toSorted((a, b) => away(a.mouth, last) - away(b.mouth, last))[0];
    const free = mouth.map((v, k) => v + out[k] * straight);
    while (away(line.at(-1), free) < (out[2] ? 28 : 13)) line.pop();
    const from = line.at(-1), start = from.map((v, k) => v - line.at(-3)[k]), pull = away(from, free) * 1.1, speed = pull / hypot(...start);
    for (let i = 1; i <= 16; i++) {
      const t = i / 16, a = 2 * t ** 3 - 3 * t ** 2 + 1, b = t ** 3 - 2 * t ** 2 + t, c = -2 * t ** 3 + 3 * t ** 2, d = t ** 3 - t ** 2;
      line.push(from.map((v, k) => a * v + b * start[k] * speed + c * free[k] - d * out[k] * pull));
    }
    line.push(mouth.map((v, k) => v - out[k] * 7));
  }
  return soften(line, 2.6);
}

// detail: how far in mm a part that stays may leave the source; segments: around a key; bulbs: around a lamp.
// Returns [{ name, surface, tint, shape, places: [{ group, matrix }], copies }]. `copies` asks for real copies on the video card.
export async function machine({ detail = 0.03, segments = 64, bulbs = 32, fine = 3 } = {}) {
  seed = 7;
  steps = fine;
  dense = fine > 3 ? 2 : 1; // small parts and rotors in the finest version
  const source = refit(await readSource()), out = [];
  const colour = await colours(source);
  const add = (name, pieces, places, copies = false) => pieces.forEach((piece, i) => out.push({ name: `${name}_${i}`, ...piece, places, copies }));
  const at = (group, matrix) => ({ group, matrix });

  const parts = source.parts.filter((p) => !isText(p) && !/^Rotor_/.test(p.group));
  const slots = parts.filter((p) => p.material === 'Enigma_Parts' && p.index.length === 36);
  const cables = [], screws = new Map(), places = { key: [], window: [], collar: [], bulb: [], jackA: [], jackB: [] };

  for (const part of parts) {
    const size = sizeOf(part), middle = middleOf(part), triangles = part.index.length / 3, { node, group, material } = part;
    if (slots.includes(part) || material === 'Metal_Plain' || node === 'Wiring') continue;
    if (/^(Entry_Disc|Reflector|Spindle)$/.test(node)) continue;
    if (node === 'Letter_Film' && size[0] > 200) { add('LampMask', lampMask(), [at(group, IDENTITY)]); continue; }
    if (node === 'Cover' && size[0] > 240) {
      random(); random();
      out.push({ name: 'Cover_Plate', surface: 'paint', shape: cover(segments), places: [at(group, IDENTITY)] });
      continue;
    }
    if (/^Key_/.test(node)) {
      if (size[0] > 15) places.key.push(at(group, move(middle[0], middle[1] + size[1] / 2, middle[2])));
      continue;
    }
    if (/^Lamp_.$/.test(node)) { if (material === 'Glass_Bulb') places.bulb.push(at(group, times(move(middle[0], 83, middle[2]), turn('y', random() * 6)))); continue; }
    if (node === 'Lamp_Board' && size[0] < 12) continue;
    if (node === 'Cover' && triangles === 576) { places.window.push(at(group, move(middle[0], 2.6, middle[2]))); places.collar.push(at(group, move(middle[0], -1.9, middle[2]))); continue; }
    if (node === 'Cover' && material === 'Glass_Window' && triangles === 480) continue;
    if (node === 'Plugboard' && triangles === 468) { places[size[0] < 7.5 ? 'jackA' : 'jackB'].push(at(group, times(move(middle[0], middle[1], 141.5), turn('x', PI / 2)))); continue; }
    if (material === 'Enigma_Parts' && triangles === 224) {
      // A screw. Its slot lies on the outer face and tells which way it looks.
      const axis = size.indexOf(Math.min(...size));
      const slot = slots.filter((s) => s.node === node).map(middleOf).sort((a, b) => hypot(...a.map((v, k) => v - middle[k])) - hypot(...b.map((v, k) => v - middle[k])))[0];
      const outward = slot[axis] > middle[axis] ? 1 : -1, foot = middle.slice();
      foot[axis] -= (outward * size[axis]) / 2;
      const radius = round(Math.max(...size) * 5) / 10, height = Math.max(0.5, size[axis]), look = lookFrom(colour(part), node, size);
      const lay = { 0: turn('z', (-outward * PI) / 2), 1: turn('x', outward > 0 ? 0 : PI), 2: turn('x', (outward * PI) / 2) }[axis];
      const kind = `screw_${radius}_${height.toFixed(1)}_${look.tint === TINT.brass ? 'brass' : 'steel'}${group.startsWith('Cable') ? '_plug' : ''}`;
      if (!screws.has(kind)) screws.set(kind, { radius, height, look: { ...look, tint: look.tint === TINT.brass ? TINT.brass : TINT.steel }, places: [] });
      screws.get(kind).places.push(at(group, times(move(...foot), lay, turn('y', random() * 6.28))));
      continue;
    }
    if (material === 'Enigma_Cable') {
      cables.push({ name: node, group, line: cablePath(part, parts.filter((p) => p.group === group && isSleeve(p)).map((p) => sleeveOf(p, source.groups))) });
      continue;
    }
    const board = node === 'Lamp_Board' && size[0] > 200;
    const film = node === 'Letter_Film' && material === 'Enigma_Paint';
    const surface = board || film ? undefined : { Enigma_Wood: 'wood', Enigma_Paint: 'paint', Glass_Window: 'glass', Filter_Green: 'filter' }[material];
    const look = surface ? { surface } : board ? lookOf('board') : film ? lookOf('sheet') : lookFrom(colour(part), node, size);
    const slim = simplify(part, detail);
    const grown = { ...slim, position: slim.position.map((v) => v * mm) };
    const shape = isSleeve(part) ? placed({ ...grown, normal: grown.normal ?? new Float32Array(grown.position.length) }, sleeveOf(part, source.groups).place) : grown;
    if (!shape.index.length) continue;
    const shift = [random(), random()], name = part.id.replaceAll('/', '_'), here = [at(group, IDENTITY)];
    if (surface === 'wood') {
      // A board shows long fibres on its sides and cut ones, with yearly rings, wherever it ends.
      const grain = size.indexOf(Math.max(...size));
      out.push({ name, ...look, shape: wrap(shape, TILE.wood, shift, (axis) => axis !== grain), places: here });
      out.push({ name: `${name}_end`, surface: 'end', shape: wrap(shape, TILE.end, shift, (axis) => axis === grain), places: here });
    } else out.push({ name, ...look, shape: wrap(shape, TILE[look.surface] ?? 40, shift), places: here });
  }

  add('Key', key(segments), places.key, true);
  add('Window', lampWindow(segments), places.window, true);
  add('Collar', lampCollar(segments), places.collar, true);
  add('Bulb', bulb(bulbs), places.bulb, true);
  add('JackA', jack(3.5, segments / 2), places.jackA, true);
  add('JackB', jack(4, segments / 2), places.jackB, true);
  for (const [name, s] of screws) add(name, [{ ...s.look, shape: screw(s.radius, s.height) }], s.places);
  add('Rotor', rotor(), ['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'].map((g) => at(g, IDENTITY)));
  hinge().forEach((p) => add(p.name, [p], [at(p.group, p.group === BODY ? move(0, HINGE[1], HINGE[2]) : IDENTITY)]));
  const { paint, ...metal } = stepping(TILE), tones = { steel: 'nickel', grey: 'steel', dark: 'tungsten', black: 'rubber', fibre: 'fibre' };
  for (const [part, shapes] of Object.entries(metal)) add(`Stepping_${part}`, [{ ...lookOf(tones[part]), shape: merge(shapes) }], [at(BODY, IDENTITY)]);
  // The lamp board stands on four posts.
  const post = turned([[4.2, 13], [4.2, 14.2, 0.3], [2.8, 14.6, 0.3], [2.8, 80.1]], { segments: 12, tile: TILE.metal });
  add('LampPost', [{ ...lookOf('steel'), shape: merge([-114, 114].flatMap((x) => [-8, 48].map((z) => placed(post, move(x, 0, z))))) }], [at(BODY, IDENTITY)]);
  add('Stepping_frame', [{ surface: 'paint', shape: merge(paint) }], [at(BODY, IDENTITY)]);
  const axis = move(0, 63, -75);
  add('Spindle', spindle(), [at(BODY, axis)]);
  add('Reflector', reflector(), [at(BODY, axis)]);
  add('EntryDisc', entryDisc(), [at(BODY, axis)]);
  // The cables are laid together, because they cross.
  const shift = (group, k) => (p) => p.map((v, i) => v + k * source.groups[group].translation[i] * mm);
  const bodies = parts.filter((p) => p.group.startsWith('Cable_') && p.index.length === 188 * 3).map((p) => { const { min, max } = bounds(p.position); return [min, max].map((v) => shift(p.group, 1)(Array.from(v, (c) => c * mm))); });
  drape(cables.map(({ group, line }) => line.map(shift(group, 1))), 12, bodies).forEach((line, i) => {
    const { name, group } = cables[i];
    out.push({ name, surface: 'cable', shape: tube(line.map(shift(group, -1)), 1.75, { sides: 12 * dense, tile: TILE.cable, around: 1 }), places: [at(group, IDENTITY)] });
  });
  const { wires, cords } = loom();
  wires.forEach(({ line }, i) => add(`Wire_${i}`, [{ surface: 'wire', tint: TINT[i % 4 === 1 ? 'wireRed' : 'wireGrey'].map((v) => v * (0.85 + 0.3 * random())), shape: wireShape(line, 6 * dense) }], [at(BODY, IDENTITY)]));
  add('WireCord', [{ ...lookOf('leather'), shape: merge(cords) }], [at(BODY, IDENTITY)]);
  return { source, pieces: out };
}

async function colours(source) {
  const { readPixels } = await import('./textures.mjs');
  const image = (name) => readPixels(source.document.getRoot().listTextures().find((t) => t.getName() === name).getImage());
  const [color, orm] = await Promise.all([image('Enigma_Parts_BaseColor'), image('Enigma_Parts_ORM')]);
  return ({ uv }) => {
    const sum = [0, 0, 0, 0], n = uv.length / 2;
    for (let i = 0; i < n; i++) {
      const q = 3 * (Math.min(4095, Math.floor(uv[i * 2 + 1] * 4096)) * 4096 + Math.min(4095, Math.floor(uv[i * 2] * 4096)));
      for (const k of [0, 1, 2]) sum[k] += color.data[q + k] / n;
      sum[3] += orm.data[q + 2] / n;
    }
    return sum;
  };
}

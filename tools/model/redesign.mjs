// The machine as the site shows it: which parts of the source stay, which are drawn anew, and what
// everything is made of. Gives a list of shapes; a shape that repeats is listed once with all its places.
import { BODY, bounds, readSource } from './source.mjs';
import { isText } from './labels.mjs';
import { KEY_Z, LAMP_Z, NUMBERS_AT, ROTOR_X, ROW_X, SIDES, TEST_X, WHEEL_AT, DOWN, FRONT, TILE, TINT, fineness, lookOf, random, screw, setDetail, setSteps, turned } from './kit.mjs';
import { drape } from './drape.mjs';
import { soften } from './lines.mjs';
import { RATCHET, RIM, VALLEY_AT } from '../../site/js/stroke.js';
import { ROLLER_AT, STEP_GROUPS, releaseLever, stepping, wheelRadius } from './stepping.mjs';
import { COVER_GROUPS, LAMPS, cover, lampCollar } from './cover.mjs';
import { CASE_GROUPS, HOLDER, LID_AT, SPARE_LAMPS, caseFittings, plugBody } from './case.mjs';
import { ROW_LIFT, STRIP_ROOT, keyboard, underKey } from './keyboard.mjs';
import { wiring } from './wiring.mjs';
import { simplify } from './simplify.mjs';
import { IDENTITY, circle, lathe, merge, move, placed, plate, scale, times, tube, turn } from './shapes.mjs';

const { PI, cos, sin, hypot, round, abs } = Math;
const mm = 1000;

// ---------- New shapes ----------

// Round key: a nickel ring that holds a dark disc under a clear cover, on a steel stem. The origin is the top of the ring.
function key(segments) {
  const ring = turned([[2.6, -5.6, 0.3], [4.0, -5.6, 0.4], [5.2, -3.7, 0.8], [7.55, -3.2, 0.9], [8, -1.2, 0.8], [7.75, 0, 0.55], [7.05, 0, 0.3], [6.92, -1.1]], { segments, tile: TILE.metal });
  const stem = turned([[0, -52], [2.4, -52, 0.3], [2.4, -5.0]], { segments: 24, tile: TILE.metal });
  const disc = turned([[6.95, -1.0], [0, -1.08]], { segments, tile: TILE.bakelite, grain: 'flat' });
  const cover = turned([[6.98, -0.45], [4.6, -0.2, 5], [0, -0.12]], { segments, grain: 'flat' });
  return [{ ...lookOf('nickel'), shape: ring }, { ...lookOf('steel'), shape: stem }, { ...lookOf('black'), shape: disc }, { surface: 'glass', shape: cover }];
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

// Nickel jack of the plugboard, open in front. The origin is the front of the plate, y points outwards.
function jack(radius, segments) {
  const hole = radius * 0.62;
  return [
    { ...lookOf('nickel'), shape: turned([[radius, -0.1], [radius, 0.6, 0.25], [radius - 0.55, 0.92, 0.25], [hole + 0.25, 0.92, 0.3], [hole, 0.3, 0.2], [hole, -5]], { segments, tile: TILE.metal, steps: 1 }) },
    { ...lookOf('rubber'), shape: turned([[hole, -4.6], [0, -4.6]], { segments: 16 }) },
  ];
}

// Rotor as on a Wehrmacht machine. Its axis is x; shapes are drawn along y and laid down.
function rotor() {
  const metal = [], dark = [], polished = [], silver = [];
  const lay = (shape, x = 0) => placed(shape, times(move(x, 0, 0), DOWN));
  // Thumbwheel: 26 wide hollows between narrow crests. At rest a hollow lies under the roller, see stepping.mjs.
  const wheel = [], count = 26 * 10 * fineness();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 2 * PI, r = wheelRadius(a - ROLLER_AT);
    wheel.push([r * cos(a), -r * sin(a)]);
  }
  polished.push(lay(plate(wheel, 3.2, { bevel: 0.45, tile: TILE.metal, steps: 2, smooth: true }), WHEEL_AT - 1.6));
  // Ratchet: 26 slanted teeth.
  const teeth = [];
  for (let i = 0; i < 26; i++) {
    const p = ([b, r], e) => { const a = VALLEY_AT + (i * 2 * PI) / 26 + b; return [-r * cos(a), r * sin(a), e]; };
    teeth.push(p(RATCHET.edge[0], 0.35), p(RATCHET.edge[1], 0), p(RATCHET.edge[2], 0.4));
  }
  dark.push(lay(plate(teeth.map(([x, z, e]) => [x, z, e]), 3, { bevel: 0.18, tile: TILE.bakelite, steps: 1 }), 10.1));
  // Bodies of resin, and the ring with the numbers: nickel silver with black figures.
  dark.push(lay(turned([[9, -13.4], [31.6, -13.4, 0.4], [32.0, -12.8, 0.3], [33.2, -12.8, 0.3], [34, -12.2, 0.4], [34, -11.4]], { segments: round(96 * fineness()), tile: TILE.bakelite, grain: 'flat' })));
  dark.push(lay(turned([[33, 12.9], [32.8, 13.2, 0.2], [32.2, 13.4, 0.2], [28.9, 13.4, 0.2], [28.7, 13, 0.2], [23.2, 13, 0.2], [23, 13.4, 0.2], [9, 13.4]], { segments: round(96 * fineness()), tile: TILE.bakelite, grain: 'flat' })));
  silver.push(lay(turned([[33.5, -12.2], [36.8, -12.2, 0.2], [37.3, -11.6, 0.2], [37.9, -11.4, 0.25], [37.9, -2, 0.25], [37.3, -1.8, 0.2], [37.0, -1.3]], { segments: round(128 * fineness()), tile: TILE.metal })));
  metal.push(lay(turned([[37, -1.95], [37.75, -1.7, 0.2], [37.75, -0.9, 0.2], [33, -0.8]], { segments: round(128 * fineness()), tile: TILE.metal })));
  // The drum between the ring and the wheel is bare metal, held by small screws.
  silver.push(lay(turned([[33.5, -0.9], [33.5, 7]], { segments: round(128 * fineness()), tile: TILE.metal })));
  for (const a of [1.35, 2.6, 4.0, 5.3]) metal.push(placed(screw(1.25, 0.45), times(turn('x', a), move(4.4, 33.45, 0), turn('y', a * 9))));
  // Brass bush through the middle.
  const brass = [lay(turned([[3.4, -13.95], [8.6, -13.95, 0.2], [9, -13.7, 0.2], [9, -13.3]], { segments: 48, tile: TILE.metal })), lay(turned([[9, 13.3], [9, 13.7, 0.2], [8.6, 13.95, 0.2], [3.4, 13.95, 0.2], [3.4, 11]], { segments: 48, tile: TILE.metal }))];
  // 26 spring pins on the right side, 26 flat contacts on the left.
  const pin = turned([[1.9, 0], [1.9, 0.2, 0.1], [1.3, 0.2], [1.3, 0.65, 0.3], [0.6, 0.9, 0.3], [0, 0.93]], { segments: 14, tile: TILE.metal, steps: 2 });
  const contact = turned([[2.1, 0], [2.1, 0.5, 0.2], [0.8, 0.6, 0.3], [0, 0.45]], { segments: 14, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * PI) / 26 + 0.12, y = 26 * cos(a), z = 26 * sin(a);
    brass.push(placed(pin, times(move(13, y, z), DOWN, turn('y', i))), placed(contact, times(move(-13.4, y, z), turn('z', PI / 2), turn('y', i))));
  }
  const small = screw(2.2, 0.4);
  for (const a of [0.9, 3.0, 5.1]) metal.push(placed(small, times(move(13.4, 16 * cos(a), 16 * sin(a)), DOWN, turn('y', a * 7))), placed(small, times(move(-13.4, 16 * cos(a), 16 * sin(a)), turn('z', PI / 2), turn('y', a * 5))));
  // Setting of the ring: a flat steel spring in a recess of the resin, with a red triangle that points at the number.
  const b = (36 * PI) / 180, seat = times(turn('x', b), move(-12.7, 33.52, 0));
  metal.push(placed(plate([[12.25, 2.1], [12.25, -2.1], [14.6, -2.1, 0.9], [15.35, -1.0, 0.7], [15.35, 1.0, 0.7], [14.6, 2.1, 0.9]].map(([x, z, r]) => [x, z, r]), 0.5, { bevel: 0.15, tile: TILE.metal, bottom: false }), seat));
  const mark = placed(plate([[12.5, 0], [14.7, 1.45], [14.7, -1.45]], 0.35, { bevel: 0.1, tile: TILE.bakelite, bottom: false, steps: 1 }), times(seat, move(0, 0.46, 0)));
  return [
    { ...lookOf('aluminium'), shape: merge(polished) }, { ...lookOf('silver'), shape: merge(silver) }, { ...lookOf('steel'), shape: merge(metal) }, { ...lookOf('brass'), shape: merge(brass) },
    { ...lookOf('black'), shape: merge(dark) }, { ...lookOf('red'), shape: mark },
  ];
}

// The rim to the left of the numbers has one notch: there the pawl reaches through and takes the next rotor along.
// Drawn with the steep side of the notch on top; build.mjs turns it to the letter of each rotor.
function rim() {
  const out = [];
  for (let i = 0; i <= 200; i++) { const a = ((2 * PI - 0.24) * i) / 200; out.push([-RIM * cos(a), RIM * sin(a)]); }
  out.push([-34.6, -0.5, 0.3]); // steep on one side, slanted on the other
  return [{ ...lookOf('silver'), shape: placed(plate(out.toReversed(), 1.2, { bevel: 0.2, tile: TILE.metal, steps: 1, holes: [circle(33.6, 96)] }), times(move(-13.5, 0, 0), DOWN)) }];
}

const spindle = () => [{ ...lookOf('steel'), shape: placed(turned([[0, -104], [3.2, -104, 0.3], [3.2, 43, 0.3], [0, 43]], { segments: 32, tile: TILE.metal }), DOWN) }];

function reflector() {
  const pins = [], metal = [];
  const pin = turned([[2.0, 0], [2.0, 0.2, 0.1], [1.25, 0.2], [1.25, 0.45, 0.2], [0, 0.55]], { segments: 14, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) { const a = (i * 2 * PI) / 26 + 0.12; pins.push(placed(pin, times(move(-65, 26 * cos(a), 26 * sin(a)), DOWN))); }
  // Three screws hold the drum, three more the face with the pins.
  for (const a of [-0.15, 1.45, 3.5]) metal.push(placed(screw(2.3, 0.6), times(turn('x', a), move(-83, 37.45, 0), turn('y', a * 5))));
  for (const a of [0.9, 3.0, 5.1]) metal.push(placed(screw(2.2, 0.4), times(move(-65, 15 * cos(a), 15 * sin(a)), DOWN, turn('y', a * 7))));
  return [
    { ...lookOf('silver'), shape: placed(turned([[3.3, -91], [36.7, -91, 0.4], [37.5, -90.2, 0.6], [37.5, -67.8, 0.4], [36.6, -67.4]], { segments: round(128 * fineness()), tile: TILE.metal, grain: 'flat' }), DOWN) },
    { ...lookOf('black'), shape: placed(turned([[36.6, -67.8], [36.6, -65.7, 0.5], [35.8, -65, 0.4], [3.3, -65]], { segments: round(96 * fineness()), tile: TILE.bakelite, grain: 'flat' }), DOWN) },
    { ...lookOf('brass'), shape: merge(pins) },
    { ...lookOf('steel'), shape: merge(metal) },
  ];
}

// A deep black cylinder on the right bracket. All its wires leave through one hole below, see wiring.mjs.
function entryDisc() {
  const contacts = [], metal = [];
  const contact = turned([[2.1, 0], [2.1, 0.6, 0.2], [0.8, 0.7, 0.3], [0, 0.55]], { segments: 14, tile: TILE.metal, steps: 1 });
  for (let i = 0; i < 26; i++) { const a = (i * 2 * PI) / 26 + 0.12; contacts.push(placed(contact, times(move(20.4, 26 * cos(a), 26 * sin(a)), turn('z', PI / 2)))); }
  for (const a of [0.9, 3.0, 5.1]) metal.push(placed(screw(2.4, 0.6), times(move(20.4, 14 * cos(a), 14 * sin(a)), turn('z', PI / 2), turn('y', a * 7))));
  contacts.push(placed(turned([[3.3, 0], [3.3, 0.5, 0.2], [6.5, 0.5, 0.2], [6.5, 0]].toReversed(), { segments: 32, tile: TILE.metal }), times(move(20.4, 0, 0), turn('z', PI / 2))));
  return [
    { ...lookOf('black'), shape: placed(turned([[3.3, 20.4], [35, 20.4, 0.4], [36, 21.4, 0.8], [36, 39.6, 0.6], [3.3, 39.6]], { segments: round(96 * fineness()), tile: TILE.bakelite, grain: 'flat' }), DOWN) },
    { ...lookOf('brass'), shape: merge(contacts) },
    { ...lookOf('steel'), shape: merge(metal) },
  ];
}

// ---------- The case ----------

// The front hangs on a piano hinge, as on the real machine: its pin runs along the inner lower edge of the board.
// Opened, the board lies on the table with its inside level with the plate on the floor of the case.
const HINGE = [0, 9, 161]; // mm

// The groups that move, or that only show when the inner cover is up. `Inside` and `Cover_Inside` hold what a closed
// cover hides, so that the site can load or draw it later. `at` is in mm in the space of the parent.
export const GROUPS = { Inside: { parent: null, at: [0, 0, 0] }, Key_Letters: { parent: null, at: [0, 0, 0] }, ...COVER_GROUPS, ...CASE_GROUPS, ...STEP_GROUPS };

// Of the source stay the boards, the handle, the floor, the brackets of the rotors, the battery box, the plugboard,
// the cables and the letters on the keys.
const STAYS = {
  Case_Lid: (part) => /Wood|Filter/.test(part.material),
  Case_Flap: (part, size) => part.material === 'Enigma_Wood' && size[1] > 50, // no rails inside
  Case_Base: (part, size, min) => part.material === 'Enigma_Wood' || (min[1] > 50 && min[1] < 85 && min[2] < -170 && min[2] + size[2] < -169), // the handle
  Chassis: (part, size, min) => size[0] > 200 || (part.material === 'Enigma_Paint' && size[2] < 70) || size[1] < 3 && min[1] < 20,
  Battery_Box: () => true,
  Battery_Lid: (part, size, min) => part.material === 'Enigma_Paint' || (size[0] < 13 && min[2] < -150),
  Plugboard: (part, size) => !(part.material === 'Enigma_Parts' && size[0] > 5.9 && size[0] < 8.1 && [252, 384].includes(part.index.length / 3)),
  Spindle: () => false, Reflector: () => false, Entry_Disc: () => false, Wiring: () => false,
};
const DROPPED = /^(Cover|Bolt_.|Letter_Film|Power_.*|Keyboard_Plate)$/;

// The battery box of the source runs from 72 to 124 mm; on photographs it begins right beside the wall of the rotors.
function wider(part) {
  const to = (x) => 47 + (x - 72) * 1.48, middle = middleOf(part)[0], small = sizeOf(part)[0] < 13;
  return { ...part, position: part.position.map((v, i) => (i % 3 ? v : (small ? v * mm + to(middle) - middle : to(v * mm)) / mm)) };
}

// Changes the source where the real case is built in another way: the hinges of the front and of the lid, no feet,
// the numbers of a rotor to the left of its thumbwheel and counting away from the viewer, keys on three steps.
export function refit(source) {
  const flap = source.groups.Case_Flap, old = flap.translation.map((v) => v * mm);
  flap.translation = HINGE.map((v) => v / mm);
  const lid = source.groups.Case_Lid, lidShift = LID_AT.map((v, k) => lid.translation[k] - v / mm);
  lid.translation = LID_AT.map((v) => v / mm);
  for (const [name, { parent, at }] of Object.entries(GROUPS)) source.groups[name] = { parent, translation: at.map((v) => v / mm), rotation: [0, 0, 0, 1] };
  const shifted = (part, by) => ({ ...part, position: part.position.map((v, i) => v + by[i % 3] / mm) });
  source.parts = source.parts.filter((part) => {
    if (isText(part)) return /^(Key_|Rotor_)/.test(part.node);
    if (DROPPED.test(part.node)) return false;
    const { min } = bounds(part.position);
    return !STAYS[part.node] || STAYS[part.node](part, sizeOf(part), min.map((v) => v * mm));
  }).map((part) => {
    // The right wall comes closer with the rotors, and the battery box fills the place behind the switch.
    if (part.node === 'Chassis' && sizeOf(part)[2] < 70 && middleOf(part)[0] > 0) return { ...shifted(part, [SIDES[1] - 64, 0, 0]), group: 'Inside' };
    if (part.node.startsWith('Battery_')) return { ...wider(part), group: 'Inside' };
    if (part.node === 'Chassis' || (part.node === 'Plugboard' && sizeOf(part)[2] > 7)) return { ...part, group: 'Inside' };
    if (/^Rotor_/.test(part.group) && isText(part)) return backwards(shifted(part, [NUMBERS_AT - 2.5, 0, 0]));
    if (part.group === 'Case_Lid') return shifted(part, lidShift.map((v, k) => v * mm + (part.material === 'Filter_Green' ? [0, 0, 183][k] : 0)));
    if (/^(Key|Lamp)_.$/.test(part.node)) {
      const key = part.node.startsWith('Key'), first = key ? 78 : 0, row = round((middleOf(part)[2] - first) / 20); // the rows of the source
      return shifted(part, [ROW_X[row], key ? ROW_LIFT[row] : 0, (key ? KEY_Z : LAMP_Z)[row] - first - 20 * row]);
    }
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
  for (const [side, x] of Object.entries(ROTOR_X)) source.groups[`Rotor_${side}`].translation[0] = x / mm;
  source.groups.Rim = { translation: [2, 0, 0], rotation: [0, 0, 0, 1] }; // baked by itself
  source.rootTranslation = [source.rootTranslation[0], 0, source.rootTranslation[2]];
  return source;
}

// The source counts towards the viewer. A step turns the top of a rotor to the viewer and must bring the next
// higher number, so every number changes places with the one as far on the other side of the top.
function backwards(part) {
  const STEP = (2 * PI) / 26, { min, max } = bounds(part.position), position = part.position.slice();
  const place = round(Math.atan2(min[2] + max[2], min[1] + max[1]) / STEP), c = cos(-2 * place * STEP), s = sin(-2 * place * STEP);
  for (let i = 0; i < position.length; i += 3) { const [, y, z] = part.position.subarray(i, i + 3); position[i + 1] = y * c - z * s; position[i + 2] = y * s + z * c; }
  return { ...part, position };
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
  setDetail(fine);
  const source = refit(await readSource()), out = [];
  const colour = await colours(source);
  const add = (name, pieces, places, copies = false) => pieces.forEach((piece, i) => out.push({ name: `${name}_${i}`, ...piece, places, copies }));
  const at = (group, matrix = IDENTITY) => ({ group, matrix });

  const parts = source.parts.filter((p) => !isText(p) && !/^Rotor_/.test(p.group));
  const slots = parts.filter((p) => p.material === 'Enigma_Parts' && p.index.length === 36);
  const cables = [], screws = new Map(), places = { key: [], bulb: [], jackA: [], jackB: [], plug: [] };

  for (const part of parts) {
    const size = sizeOf(part), middle = middleOf(part), triangles = part.index.length / 3, { node, group, material } = part;
    if (slots.includes(part) || material === 'Metal_Plain') continue;
    if (/^Key_/.test(node)) {
      if (size[0] > 15) places.key.push(at(group, move(middle[0], middle[1] + size[1] / 2, middle[2])));
      continue;
    }
    if (/^Lamp_.$/.test(node)) { if (material === 'Glass_Bulb') places.bulb.push(at('Inside', times(move(middle[0], 83, middle[2]), turn('y', random() * 6)))); continue; }
    if (node === 'Lamp_Board') continue;
    if (/^Plug_.$/.test(node) && !isSleeve(part)) {
      if (triangles === 188) places.plug.push(at(group, move(middle[0], middle[1], -7)));
      continue;
    }
    if (node === 'Plugboard' && triangles === 468) { places[size[0] < 7.5 ? 'jackA' : 'jackB'].push(at(group, times(move(middle[0], middle[1], 141.5), FRONT))); continue; }
    if (material === 'Enigma_Parts' && triangles === 224) {
      // A screw. Its slot lies on the outer face and tells which way it looks.
      const axis = size.indexOf(Math.min(...size));
      const slot = slots.filter((s) => s.node === node).map(middleOf).sort((a, b) => hypot(...a.map((v, k) => v - middle[k])) - hypot(...b.map((v, k) => v - middle[k])))[0];
      const outward = slot[axis] > middle[axis] ? 1 : -1, foot = middle.slice();
      foot[axis] -= (outward * size[axis]) / 2;
      const radius = round(Math.max(...size) * 5) / 10, height = Math.max(0.5, size[axis]);
      const lay = { 0: turn('z', (-outward * PI) / 2), 1: turn('x', outward > 0 ? 0 : PI), 2: turn('x', (outward * PI) / 2) }[axis];
      const kind = `screw_${radius}_${height.toFixed(1)}`;
      if (!screws.has(kind)) screws.set(kind, { radius, height, places: [] });
      screws.get(kind).places.push(at(group, times(move(...foot), lay, turn('y', random() * 6.28))));
      continue;
    }
    if (material === 'Enigma_Cable') {
      cables.push({ name: node, group, line: cablePath(part, parts.filter((p) => p.group === group && isSleeve(p)).map((p) => sleeveOf(p, source.groups))) });
      continue;
    }
    const surface = { Enigma_Wood: 'wood', Enigma_Paint: 'paint', Filter_Green: 'filter' }[material];
    const look = surface ? { surface } : node === 'Plugboard' ? lookOf('brown') : lookFrom(colour(part), node, size);
    const slim = simplify(part, detail);
    const grown = { ...slim, position: slim.position.map((v) => v * mm) };
    const shape = isSleeve(part) ? placed({ ...grown, normal: grown.normal ?? new Float32Array(grown.position.length) }, sleeveOf(part, source.groups).place) : grown;
    if (!shape.index.length) continue;
    const shift = [random(), random()], name = part.id.replaceAll('/', '_'), here = [at(group)];
    if (surface === 'wood') {
      // A board shows long fibres on its sides and cut ones, with yearly rings, wherever it ends.
      const grain = size.indexOf(Math.max(...size));
      out.push({ name, ...look, shape: wrap(shape, TILE.wood, shift, (axis) => axis !== grain), places: here });
      out.push({ name: `${name}_end`, surface: 'end', shape: wrap(shape, TILE.end, shift, (axis) => axis === grain), places: here });
    } else out.push({ name, ...look, shape: wrap(shape, TILE[look.surface] ?? 40, shift), places: here });
  }

  // New parts that are drawn once. Their bevels are a few tenths of a millimetre, three faces turn them well enough.
  setSteps(Math.min(3, fine));
  const lookNamed = (name) => (TINT[name] ? lookOf(name) : { surface: name });
  const keys = places.key.map(({ matrix }) => [matrix[12], matrix[14]]);
  for (const { group, look, name, shape } of [...cover(segments), ...keyboard(keys), ...caseFittings(), ...stepping(), ...releaseLever(), ...wiring().map((p) => ({ group: 'Inside', ...p }))]) {
    out.push({ name, ...lookNamed(look), shape, places: [at(group)] });
  }

  setSteps(fine);
  add('Key', key(segments), places.key, true);
  const under = underKey(), below = ([, y, z]) => keys.map(([x, row]) => at('Inside', move(x, y, row + z)));
  add('UnderKey', under.fixed, below([0, 0, 0]), true);
  add('KeyPress', under.press, below([0, 0, 0]), true); // goes down with its key
  add('KeyStrip', under.strip, below(STRIP_ROOT), true); // bends: turns about its root
  add('Collar', lampCollar(segments), LAMPS.map(([x, z]) => at('Cover_Inside', move(x, -1.9, z))), true);
  // Beside the 26 lamps of the letters there is one for testing cables, and ten spare ones are in the lid.
  places.bulb.push(at('Inside', move(-TEST_X, 83, LAMP_Z[1])));
  const holder = times(move(0, HOLDER.y, HOLDER.z - HOLDER.wide * Math.SQRT1_2 - 0.2), turn('x', PI / 4), move(0, -1, HOLDER.wide / 2), turn('x', PI));
  places.bulb.push(...SPARE_LAMPS.map((x) => at('Case_Lid', times(holder, move(x, 0, 0), turn('y', x)))));
  add('Bulb', bulb(bulbs), places.bulb, true);
  add('JackA', jack(3.5, segments / 2), places.jackA, true);
  // A single jack at each side with a red dot is for testing a cable.
  const testers = [-1, 1].map((s) => at(BODY, times(move(s * 115, 48, 141.5), FRONT)));
  add('JackB', jack(4, segments / 2), [...places.jackB, ...testers], true);
  add('Tester', [{ ...lookOf('red'), shape: turned([[1.4, 0], [1.2, 0.25, 0.2], [0, 0.3]], { segments: 16, tile: TILE.bakelite }) }], [-1, 1].map((s) => at(BODY, times(move(s * 121.4, 49.5, 141.5), FRONT))));
  const plugScrew = placed(screw(2.1, 0.5), move(0, 12.9, -3));
  add('Plug', [{ ...lookOf('black'), shape: plugBody(13) }, { ...lookOf('nickel'), shape: merge([plugScrew, ...[[5, 1.9], [-5, 1.55]].map(([z, r]) => placed(turned([[r, 0], [r, -12, 0.8], [0, -12]].toReversed(), { segments: 16, tile: TILE.metal }), move(0, 0, z)))]) }],
    places.plug.map(({ group, matrix }) => at(group, times(matrix, FRONT))));
  for (const [name, s] of screws) add(name, [{ ...lookOf('steel'), shape: screw(s.radius, s.height) }], s.places);
  add('Rotor', rotor(), ['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'].map((g) => at(g)));
  add('Rim', rim(), [at('Rim')]);
  setSteps(Math.min(3, fine));
  hinge().forEach((p) => add(p.name, [p], [at(p.group, p.group === BODY ? move(0, HINGE[1], HINGE[2]) : IDENTITY)]));
  const axis = move(0, 63, -75);
  add('In_Spindle', spindle(), [at('Inside', axis)]);
  add('In_Reflector', reflector(), [at('Inside', axis)]);
  add('In_EntryDisc', entryDisc(), [at('Inside', axis)]);
  // The cables are laid together, because they cross.
  const shift = (group, k) => (p) => p.map((v, i) => v + k * source.groups[group].translation[i] * mm);
  const bodies = parts.filter((p) => p.group.startsWith('Cable_') && p.index.length === 188 * 3).map((p) => { const { min, max } = bounds(p.position); return [min, max].map((v) => shift(p.group, 1)(Array.from(v, (c) => c * mm))); });
  drape(cables.map(({ group, line }) => line.map(shift(group, 1))), 12, bodies).forEach((line, i) => {
    const { name, group } = cables[i];
    out.push({ name, surface: 'cable', shape: tube(line.map(shift(group, -1)), 1.75, { sides: 12 * fineness(), tile: TILE.cable, around: 1 }), places: [at(group)] });
  });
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

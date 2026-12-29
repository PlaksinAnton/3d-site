// Under and around the keys: the stepped cast plate, the box of the lamps, the contacts, after photographs of
// Enigma I machines (Crypto Museum: 300002/075, 300755/076, 303184/009, 300002/043).
// All values in mm, in the axes of the machine.
import { KEY_Z, LAMP_Z, SWITCH_AT, TEST_X, TILE, acrossX, facing, lookOf, lying, post, rect, screwAt, spring, turned } from './kit.mjs';
import { circle, merge, move, placed, times, turn } from './shapes.mjs';
import { LAMPS } from './cover.mjs';
import { FRAME_TOP } from '../../site/js/stroke.js';

const { PI, cos, sin } = Math;
// The steps of the plate as [z, y, rounding], from the cover to the front. Each row of keys stands on its own step.
const STEPS = [[57.6, 101.6, 0.8], [59, 101.6, 1.2], [60.8, 98.4, 2], [76.8, 98.4, 5], [81.8, 93.8, 5], [99.3, 93.8, 5], [104.3, 89.6, 5], [137.9, 89.6, 2.4]];
export const ROW_LIFT = [1.8, -0.3, -2.3]; // how much higher a row stands than in the source
const FLOOR = 13;

export function keyboard(keys) {
  const out = [], put = (group, look, name, ...shapes) => out.push({ group, look, name, shape: merge(shapes) });
  // The plate goes over the side walls. A ledge at its back closes the gap under the edge of the cover.
  put('Body', 'paint', 'Keyboard_Plate', acrossX([...STEPS, [137.9, 86.4, 0.3], ...STEPS.slice(1, -1).toReversed().map(([z, y, r]) => [z - 1.6, y - 3.2, r]), [57.6, 98.4, 0.3]], -128, 256, { bevel: 0.7, steps: 3, tile: TILE.paint }), acrossX([[53.6, 93.6, 0], [53.6, 98.8, 0], [60, 98.8, 0], [60, 93.6, 0]], -127, 254, { bevel: 0.2, tile: TILE.paint }));
  for (const s of [-1, 1]) {
    put('Body', 'paint', `Chassis_Wall_${s > 0 ? 'R' : 'L'}`, acrossX([[-158, FLOOR, 0], [-158, 99, 0], [57.6, 99, 0], ...STEPS.slice(2).map(([z, y, r]) => [Math.min(135, z - 1.4), y - 3, r]), [135, FLOOR, 0]], s > 0 ? 124.5 : -128, 3.5, { bevel: 0.3, tile: TILE.paint }));
  }
  const steel = [[-111, 0], [111, 0], [-111, 2], [111, 2], [4, 1]].map(([x, row]) => screwAt([x, STEPS[row * 2 + 2][1], KEY_Z[row]], '+y', 2.6, 0.8));
  // The plate with the number of the machine.
  put('Body', 'zinc', 'Name_Plate', lying(rect(-23, 121.4, 23, 135.2, 0.6), 89.6, 0.7, { bevel: 0.2 }));
  for (const x of [-20, 20]) steel.push(placed(turned([[1.5, 0], [1.3, 0.6, 0.5], [0, 0.8]], { segments: 16, tile: TILE.metal }), move(x, 90.3, 128.3)));
  put('Body', 'steel', 'Keyboard_Screws', ...steel);

  // The box of the lamps: grey metal with sides. The hole on the right is a socket for testing a lamp.
  const [w, back, front] = [112, -17.7, 41.7], sides = [];
  const socket = [TEST_X, LAMP_Z[1]]; // the labels round the test places need room up to the edge of the box
  sides.push(lying(rect(-w, back, w, front, 1.6), 80, 3, { bevel: 0.7, steps: 3, tile: TILE.bakelite, holes: [circle(4.8, 40).map(([a, b]) => [socket[0] + a, socket[1] + b])] }));
  for (const x of [-w, w - 1.6]) sides.push(acrossX([[back, 58, 2], [back, 81, 1], [front, 81, 1], [front, 58, 2]], x, 1.6, { bevel: 0.4, tile: TILE.bakelite }));
  put('Inside', 'olive', 'In_Lamp_Box', ...sides);
  put('Inside', 'steel', 'In_Lamp_Box_Screw', screwAt([0, 83, LAMP_Z[1]], '+y', 2, 0.6));
  put('Inside', 'brown', 'In_Lamp_Box_Boards', ...[back + 1, front - 3].map((z) => facing(rect(-w + 1.6, 64, w - 1.6, 80.2, 0.4), z, 2, { tile: TILE.bakelite })));
  put('Inside', 'brass', 'In_Lamp_Socket', placed(turned([[4.8, 76], [4.8, 82.9, 0.1], [4.4, 82.9, 0.1], [4.4, 76.5], [0, 76.5]].toReversed(), { segments: 32, tile: TILE.metal }), move(socket[0], 0, socket[1])));
  // The two curved labels at the test places, with round ends and a rivet in each.
  const rivets = [], label = (x, turnBy) => {
    const n = 24, span = 1.2, mid = 7.9, half = 1.55, ring = (r, a, b) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + r * cos(t), socket[1] - r * sin(t)]; });
    const end = (a, from) => Array.from({ length: 9 }, (_, i) => { const b = from + (PI * (i + 1)) / 10; return [x + mid * cos(a) + half * cos(b), socket[1] - mid * sin(a) - half * sin(b)]; });
    const [a, b] = [turnBy - span, turnBy + span];
    for (const t of [a, b]) rivets.push(placed(turned([[1.1, 0], [0.9, 0.35, 0.3], [0, 0.5]], { segments: 14, tile: TILE.metal }), move(x + mid * cos(t), 83.35, socket[1] - mid * sin(t))));
    return lying([...ring(mid + half, a, b), ...end(b, b), ...ring(mid - half, b, a), ...end(a, a + PI)], 83, 0.4, { bevel: 0.1, smooth: true });
  };
  put('Inside', 'plate', 'In_Lamp_Labels', label(socket[0], 0), label(-socket[0], PI), ...rivets);

  // Posts: long ones with a thread for the two screws of the cover, short ones for the box and the guide plate.
  const posts = [[-120.5, LAMP_Z[2]], [120.5, LAMP_Z[2]]].map(([x, z]) => placed(turned([[0, FLOOR], [3.6, FLOOR, 0.2], [3.6, 86, 0.5], [1.9, 86, 0.3], [1.9, 78]], { segments: 24, tile: TILE.metal }), move(x, 0, z)));
  for (const [x, z] of [[-80, -14], [94, -14], [-80, 36], [88, 36]]) posts.push(post([x, z], FLOOR, 80.1));
  for (const [x, z] of [[-119, 68], [119, 68], [-119, 124], [119, 124]]) posts.push(post([x, z], FLOOR, 86));
  put('Inside', 'nickel', 'In_Posts', ...posts);
  put('Inside', 'rubber', 'In_Guide_Plate', lying(rect(-122, 5, 122, 127, 1), 70, 1.6, { tile: TILE.bakelite, holes: keys.map(([x, z]) => circle(3.1, 12).map(([a, b]) => [x + a, z + b])) }));

  // The contacts under the keys, see underKey(), stand on three bars between two plates.
  const bars = KEY_Z.map((z) => lying(rect(-105.6, z - 38, 105.6, z - 28, 0.6), 44, 3));
  for (const x of [-107, 105.5]) bars.push(acrossX(rect(KEY_Z[0] - 40, 44, KEY_Z[2] - 26, 70.1, 2), x, 1.5));
  put('Inside', 'steel', 'In_Contact_Bars', ...bars);

  // The plate with the contacts of the switch, before the battery.
  const [x0, z0, x1, z1] = [44.6, -73.5, 123.5, -19.5], y = 80, steelToo = [], pads = [], dark = [];
  put('Inside', 'rubber', 'In_Contact_Plate', lying(rect(x0, z0, x1, z1, 1.5), y, 2, { tile: TILE.bakelite, bevel: 0.3 }));
  put('Inside', 'nickel', 'In_Contact_Posts', ...[[48.5, -70], [119, -70], [48.5, -23], [119, -23]].map((p) => post(p, FLOOR, y)));
  const hub = [60, -40]; // below the pointer of the switch
  for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.62; pads.push(placed(turned([[2.7, 0], [2.7, 1.5, 0.5], [0, 1.6]], { segments: 20, tile: TILE.metal }), move(hub[0] + 11.6 * cos(a), y + 2, hub[1] - 13 * sin(a) * (a > 2.2 ? 0.6 : 1)))); }
  dark.push(placed(lying([[-9, -5, 1.5], [-9, 5, 1.5], [6, 5, 1.5], [9, 0, 1.5], [6, -5, 1.5]], 0, 3, { tile: TILE.bakelite, bevel: 0.4 }), times(move(hub[0], y + 4.2, hub[1]), turn('y', SWITCH_AT))));
  pads.push(placed(turned([[3, 0], [3, 7.6, 0.3], [0, 7.6]], { segments: 24, tile: TILE.metal }), move(hub[0], y + 2, hub[1])));
  pads.push(placed(lying([[-12.4, -3.4, 0.6], [-12.4, 3.4, 0.6], [-7, 3.4, 0.4], [-7, -3.4, 0.4]], 0, 0.5, { bevel: 0.1 }), times(move(hub[0], y + 3.8, hub[1]), turn('y', SWITCH_AT))));
  for (const [x, z] of [[86, -62], [95, -62], [90, -45], [86, -25], [94, -25], [118, -41], [118, -30]]) steelToo.push(placed(turned([[3, 0], [3, 1.2, 0.3], [2.4, 1.3]], { segments: 20, tile: TILE.metal }), move(x, y + 2, z)), screwAt([x, y + 3.2, z], '+y', 2.5, 1));
  // Two sprung bolts touch the terminals of the closed cover.
  for (const z of [-50, -32]) {
    pads.push(placed(turned([[3.4, 0], [3.4, 2, 0.4], [1.5, 2.2], [1.5, 13], [2.8, 13, 0.3], [2.8, 15.6, 0.3], [1.1, 16.6, 0.7], [0, 16.8]], { segments: 20, tile: TILE.metal }), move(102, y + 2, z)));
    dark.push(placed(spring(4.2, 14.8, 2.4, 6), times(move(102, y, z), turn('z', PI / 2))));
  }
  put('Inside', 'nickel', 'In_Contacts', ...pads);
  put('Inside', 'steel', 'In_Contact_Screws', ...steelToo);
  put('Inside', 'rubber', 'In_Contact_Lever', ...dark);

  // The battery lid has a spring catch.
  const catch_ = facing([[82, 84, 1], [82, 95.5, 0.6], [92, 95.5, 0.6], [92, 84, 1]], -75.9, 0.8, { bevel: 0.2 });
  put('Inside', 'nickel', 'In_Battery_Catch', catch_, lying(rect(82, -80, 92, -74.4, 0.8), 98.7, 0.6, { bevel: 0.15 }), acrossX([[-75.2, 95, 0.4], [-73.4, 97, 1], [-74.4, 99.3, 0.4], [-75, 99.3, 0.3], [-74.4, 97, 0.6], [-75.8, 95.6, 0.3]], 82, 10, { bevel: 0.1 }), screwAt([87, 88, -75.1], '+z', 1.8, 0.6));
  return out;
}

// What each key works on, all on one level above the frame; y counts from the table, z from the key. The stem ends
// in a thin rod on a black foot. The foot presses the frame down and takes the middle of three brass strips along.
export const STRIP_ROOT = [0, 38, -29];
export function underKey() {
  const strip = (from, to, y) => lying(rect(-2.6, from, 2.6, to, 0.6), y, 0.5, { bevel: 0.1, steps: 1 });
  const block = lying(rect(-4.5, -38, 4.5, -28, 0.8), 33.4, 10.6, { bevel: 0.3, steps: 1, tile: TILE.bakelite });
  const coil = placed(spring(71.8, 84.5, 3.2, 7, 0.45, 5), turn('z', PI / 2));
  const foot = [
    lying(rect(-3.4, -3.6, 3.4, 3.6, 0.8), FRAME_TOP + 1, 5, { bevel: 0.4, steps: 1, tile: TILE.bakelite }),
    turned([[3.2, 38], [2.7, 43.4, 0.5], [0, 43.6]], { segments: 16, tile: TILE.bakelite }),
  ];
  const rod = turned([[2.1, 43.4], [2.1, 70]], { segments: 16, tile: TILE.metal });
  const root = times(move(...STRIP_ROOT.map((v) => -v)));
  return {
    fixed: [{ ...lookOf('brass'), shape: merge([strip(-37, -13, 33.6), strip(-37, -6, 41.4)]) }, { ...lookOf('steel'), shape: coil }, { ...lookOf('brown'), shape: block }],
    press: [{ ...lookOf('steel'), shape: rod }, { ...lookOf('rubber'), shape: merge(foot) }],
    strip: [{ ...lookOf('brass'), shape: placed(strip(-36, -3.4, 37.75), root) }],
  };
}
export { LAMPS };

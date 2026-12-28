// The stepping mechanism behind the rotors, after photographs of an Enigma I (Crypto Museum, 300002 and 300062)
// and, for the frame, of an Enigma D. Pressing a key pushes the frame down in front. It swings on two bolts near
// the floor, so its arms lift the low shaft behind, and the three pawls on it push the ratchets up by one tooth.
// Behind the thumbwheels three sprung levers with rollers hold the rotors in place. The black comb is the stop
// that limits a step.
// All values in mm, in the axes of the machine: x to the right, y up, z towards the viewer.
import { AXIS, FRAME_TOP, LOW, PIVOT, TIP } from '../../site/js/stroke.js';
import { DOWN, TILE, acrossX, lying, post, random, rect, roundX, screwAt, shaftX, sleeveX, spring, turned } from './kit.mjs';
import { merge, move, placed, times } from './shapes.mjs';

const { PI, cos, sin } = Math;
const FLOOR = 13, ROTORS = { Left: -52, Middle: -14, Right: 24 };
const LEFT = -102.5, RIGHT = 64.5; // inner faces of the side plates
const MIDDLE = [61, -137], TOP = [81, -138]; // the shafts as y, z

// The edge of a thumbwheel; `a` counts from the bottom of a hollow.
const CREST = 50.5, HOLLOW = 47.9, SHARP = 1.6, ROLLER = 3.6;
export const wheelRadius = (a) => HOLLOW + (CREST - HOLLOW) * ((1 - cos(26 * a)) / 2) ** SHARP;
const UP = 0.42; // the rollers lie so far above the axis, seen from behind
export const ROLLER_AT = -(PI / 2 - UP); // the same as an angle from the top towards the viewer
const REST = HOLLOW + ROLLER, wheelAt = [AXIS[0] + REST * sin(UP), AXIS[1] - REST * cos(UP)];

// How far a lever swings back while its rotor turns by `a`, in radians: for site/js/linkages.js.
export function leverSwing(a) {
  let need = 0; // the roller touches the edge where it asks for the most room
  for (let b = -0.12; b <= 0.12; b += 0.001) {
    const r = wheelRadius(a + b), side = r * sin(b);
    if (Math.abs(side) < ROLLER) need = Math.max(need, r * cos(b) + Math.sqrt(ROLLER ** 2 - side ** 2));
  }
  const arm = [wheelAt[0] - MIDDLE[0], wheelAt[1] - MIDDLE[1]], out = [sin(UP), -cos(UP)];
  const across = Math.abs(arm[0] * out[1] - arm[1] * out[0]); // what of the arm counts for a push outwards
  return (need - REST) / across;
}

export const STEP_GROUPS = {
  Step_Frame: { parent: 'Inside', at: [0, ...PIVOT] },
  Stepper: { parent: 'Step_Frame', at: [0, LOW[0] - PIVOT[0], LOW[1] - PIVOT[1]] },
  ...Object.fromEntries(Object.entries(ROTORS).flatMap(([side, x]) => [
    [`Pawl_${side}`, { parent: 'Stepper', at: [x, 0, 0] }],
    [`Detent_${side}`, { parent: 'Inside', at: [x, ...MIDDLE] }],
    [`Roller_${side}`, { parent: `Detent_${side}`, at: [0, wheelAt[0] - MIDDLE[0], wheelAt[1] - MIDDLE[1]] }],
  ])),
};

// Returns pieces { name, look, group, shape }.
export function stepping() {
  const out = [], put = (group, look, name, ...shapes) => out.push({ group, look, name: `In_${name}`, shape: merge(shapes) });
  const local = ([y0, z0], points) => points.map(([z, y, r]) => [z - z0, y - y0, r]);
  const steel = [], grey = [], dark = [], black = [], paint = [];

  // Side plates of the frame carry on from the brackets of the rotors to the rear and stand on the floor.
  const side = [[-104, FLOOR, 0], [-104, 78, 3], [-122, 93, 6], [-151, 93, 5], [-151, FLOOR, 0]];
  for (const x of [LEFT - 4, RIGHT]) paint.push(acrossX(side, x, 4, { tile: TILE.paint, bevel: 0.4 }));
  paint.push(acrossX([[-152.6, FLOOR, 0], [-152.6, 91, 0.6], [-151, 91, 0.6], [-151, FLOOR, 0]], LEFT - 4, RIGHT - LEFT + 8, { tile: TILE.paint, bevel: 0.2 }));
  for (const x of [LEFT, RIGHT - 3.2]) grey.push(acrossX([[-142.5, 54, 3], [-142.5, 87, 3], [-132.5, 87, 3], [-131, 54, 3]], x, 3.2));
  steel.push(shaftX(MIDDLE, 2.6, LEFT, RIGHT), shaftX(TOP, 2.6, LEFT, RIGHT));

  // The low shaft with its collars and springs.
  const shaft = [placed(shaftX([0, 0], 2.6, -100, 63.5), move(0, 0, 0))], coils = [];
  for (const [name, rotor] of Object.entries(ROTORS)) {
    const x = rotor + 10.5, narrow = name === 'Right';
    // The pawl. Its chisel stands just off the ratchet, as with no key pressed: the tail rests on a round foot.
    // The right one is narrow and pushes at every key. The others also reach over the rim of the next rotor,
    // and take the tooth only where that rim has its notch.
    const tip = [TIP[1], TIP[0]], top = tip[1] - 68.5; // the head is drawn for a tip at 68.5
    const lever = acrossX(local(LOW, [
      [-133.6, 36, 3], [-133.4, 43, 3], [-125.5, 62 + top, 6], [-124, 73.5 + top, 1.2], [-118.3, 73.8 + top, 1], tip, [tip[0] - 1.6, 64.8 + top, 0.5], [-118.4, 63.2 + top, 2],
      [-124.4, 43, 6], [-123.8, 34.5, 5], [-109, 21.8, 2.6], [-113.6, 19.9, 0.8], [-129, 32.2, 3],
    ]), 10.5, 2.5);
    const head = acrossX(local(LOW, [[-124, 73.3 + top, 1], [-118.3, 73.6 + top, 0.8], tip, [tip[0] - 1.6, 64.8 + top, 0.4], [-123.4, 66.5 + top, 1]]), 10.4, narrow ? 2.8 : 5.9);
    put(`Pawl_${name}`, 'steel', `Pawl_${name}`, lever, head, sleeveX([0, 0], 2.6, 4.9, 6.3, 4.2), sleeveX([0, 0], 2.6, 4.9, 13, 5));
    shaft.push(sleeveX([0, 0], 2.6, 5.6, x + 16.5, 3.6));
    coils.push(placed(spring(x + 7.5, x + 16.5, 3.9, 8), move(0, 0, 0)));
    const foot = turned([[6.4, 0], [6.4, 1.5, 0.3], [5.6, 1.8, 0.2], [5.6, 5.4, 0.4], [4.6, 6.4, 0.6], [0, 6.4]], { segments: 32, tile: TILE.bakelite, grain: 'flat' });
    black.push(placed(foot, move(x + 1.25, FLOOR, -113)));
    steel.push(placed(turned([[5.6, 0], [6.1, 0, 0.2], [6.1, 1.6, 0.2], [5.6, 1.6]], { segments: 32, tile: TILE.metal }), move(x + 1.25, FLOOR + 3.2, -113)));

    // The lever on the middle shaft and the roller it presses into a hollow of the thumbwheel.
    const [y, z] = wheelAt, bar = 2.4;
    const arm = [[-141.4, 58, 3], [-141, 64.5, 3], [z - 4.5, y + 3.4, 3], [z + 1.8, y + 3.2, 2.4], [z + 1.8, y - 3, 2.4], [-132, 62, 4], [-132.6, 57, 3]];
    put(`Detent_${name}`, 'steel', `Detent_${name}`, acrossX(local(MIDDLE, arm), bar, 1.8), sleeveX([0, 0], 2.6, 4.6, bar + 1.8, 14), sleeveX([0, 0], 2.6, 4.6, bar - 8, 8),
      roundX([[0, 0], [2, 0, 0.3], [2, 0.8, 0.2], [1.1, 0.8], [1.1, 7.6, 0.2], [0, 7.6]], [y - MIDDLE[0], z - MIDDLE[1]], bar - 0.8, 16));
    put(`Roller_${name}`, 'fibre', `Roller_${name}`, roundX([[1.1, 0], [ROLLER, 0, 0.4], [ROLLER, 4.4, 0.4], [1.1, 4.4]], [0, 0], 5.4, 32));
    dark.push(placed(spring(rotor - 13.5, rotor - 5.6, 3.7, 6), move(0, ...MIDDLE)));
    steel.push(sleeveX(MIDDLE, 2.6, 4.6, rotor - 16.5, 3));

    // One finger of the comb, over the top shaft and down beside the wheel.
    black.push(acrossX([[-148, 85, 0.6], [-148, 91.5, 1], [-131, 91.5, 3], [-126.4, 86, 2], [-126.4, 75, 1], [-130.6, 75, 1], [-131.6, 85, 2]], rotor + 11, 7.5, { tile: TILE.bakelite, bevel: 0.7 }));
  }
  // The back of the comb: two ribs with a groove between them, held at both side plates.
  for (const [a, b, c, d, r] of [[-150, 84, -146.6, 92, 1], [-146.7, 85, -143.4, 89, 0.3], [-143.5, 84.6, -141, 91.5, 1]]) black.push(acrossX(rect(a, b, c, d, r), LEFT, RIGHT - LEFT, { tile: TILE.bakelite, bevel: 0.25 }));

  put('Stepper', 'nickel', 'Stepper', ...shaft);
  put('Stepper', 'tungsten', 'Stepper_springs', ...coils);

  // The frame: a black casting under the keys, and two steel arms along the floor to the low shaft.
  const cast = [], arms = [];
  const beam = (x0, z0, x1, z1) => placed(lying(rect(x0, z0 - PIVOT[1], x1, z1 - PIVOT[1], 1), 25.5 - PIVOT[0], FRAME_TOP - 25.5, { tile: TILE.bakelite, bevel: 0.6 }), move(0, 0, 0));
  for (const z of [62, 76, 96, 116]) cast.push(beam(-104, z, 104, z + 4));
  for (const x of [-104, -62, -21, 20, 59, 100]) cast.push(beam(x, 63, x + 4, 119));
  for (const x of [-99.6, 60.6]) {
    arms.push(acrossX(local(PIVOT, [[-133.5, 35, 4], [-133.5, 42, 4], [-124.5, 42, 4], [-122, 30, 6], [-116, 19, 6], [-38, 19, 8], [-24, 23, 8], [24, 22.5, 12], [58, 27, 2], [58, 31.4, 1], [66, 31.4, 1], [66, 21.6, 3], [24, 17.2, 14], [-4, 14.4, 12], [-119, 14.4, 5]]), x, 2.4));
    const inner = x < 0 ? x + 2.4 : x - 7;
    grey.push(acrossX([[-16, FLOOR, 0], [-16, 21, 3], [-4, 21, 3], [-4, FLOOR, 0]], inner, 7)); // the block on the floor
    steel.push(screwAt([x < 0 ? x - 0.1 : x + 2.5, ...PIVOT], x < 0 ? '-x' : '+x', 3.6, 1.4));
  }
  put('Step_Frame', 'rubber', 'Step_Frame', ...cast);
  put('Step_Frame', 'steel', 'Step_arms', ...arms);

  put('Inside', 'nickel', 'Step_shafts', ...steel);
  put('Inside', 'steel', 'Step_plates', ...grey);
  put('Inside', 'tungsten', 'Step_springs', ...dark);
  put('Inside', 'rubber', 'Step_comb', ...black);
  put('Inside', 'paint', 'Step_sides', ...paint);
  return out;
}

// The lever on the left. Swung forward it pulls the reflector aside, so that the rotors can be lifted out.
export function releaseLever() {
  const x = -101.9, grey = [], nickel = [];
  grey.push(acrossX([[-86, 40, 4], [-92, 74, 8], [-104, 86, 5], [-122, 87, 5], [-128, 82, 4], [-122, 77, 5], [-108, 72, 8], [-78, 60, 6], [-66, 52, 5], [-66, 40, 4]], x, 2));
  // The handle: a ball on a waist, as on a small door.
  nickel.push(placed(turned([[4.2, 84], [4.2, 86.5, 0.6], [2.2, 88, 1], [2.4, 90, 1], [4.3, 92.5, 2], [4.3, 95, 2], [2.4, 97.4, 1.2], [0, 97.6]], { segments: 32, tile: TILE.metal }), move(x + 1, 0, -112)));
  // The finger over the drum, and two rods the reflector slides on.
  nickel.push(roundX([[0, 0], [1.8, 0, 0.3], [1.8, 18, 0.1], [2.4, 18, 0.3], [2.4, 20.5, 0.4], [0, 20.5]], [97, -96], x + 1, 24));
  grey.push(acrossX([[-108.5, 82, 2], [-107, 94, 4], [-99, 100, 3], [-92.6, 100, 3], [-92.6, 92, 2], [-98, 82, 2]], x, 2));
  for (const [y, z] of [[84, -58], [44, -52], [42, -100]]) nickel.push(shaftX([y, z], 2.4, -104, -98.8));
  nickel.push(sleeveX([48, -76], 0, 5, -99.9, 0.9));
  return [
    { group: 'Release_Lever', look: 'steel', name: 'In_Lever_plate', shape: placed(merge(grey), move(0, -48, 76)) },
    { group: 'Release_Lever', look: 'nickel', name: 'In_Lever_knob', shape: placed(merge(nickel), move(0, -48, 76)) },
  ];
}
STEP_GROUPS.Release_Lever = { parent: 'Inside', at: [0, 48, -76] };

// The stepping mechanism behind the rotors, after photographs of an Enigma I: three pawls push the ratchets,
// three sprung levers with rollers hold the rotors in place, and a black comb keeps the levers apart.
// Everything sits on three shafts between two plates on the floor of the case.
// All values in mm, in the axes of the machine: x to the right, y up, z towards the viewer.
import { lathe, merge, move, placed, plate, times, tube, turn } from './shapes.mjs';

const { PI, cos, sin } = Math;
const FLOOR = 13, AXIS = [63, -75], ROTORS = [-52, -14, 24]; // the axis of the rotors as y, z
const LEFT = -102.5, RIGHT = 64.5; // inner faces of the side plates
const LOW = [38, -129], MIDDLE = [61, -137], TOP = [81, -138]; // the shafts as y, z

const alongX = turn('z', -PI / 2); // y becomes x

// A flat part standing across the shafts, drawn as points [z, y, radius] and x wide.
function flat(points, x, width, options) {
  const outline = points.map(([z, y, r]) => [-y, z, r]);
  const area = outline.reduce((s, [a, b], i) => { const [c, d] = outline[(i + 1) % outline.length]; return s + a * d - c * b; }, 0);
  if (area > 0) outline.reverse();
  return placed(plate(outline, width, { bevel: 0.3, steps: 2, ...options }), times(move(x, 0, 0), alongX));
}
const round = (line, [y, z], x, segments, tile) => placed(lathe(line, { segments, tile, steps: 2 }), times(move(x, y, z), alongX));
const shaft = (at, r, from, to, tile) => round([[0, 0], [r, 0, 0.3], [r, to - from, 0.3], [0, to - from]], at, from, 24, tile);
const collar = (at, hole, r, from, width, tile) => round([[hole, 0], [r, 0, 0.4], [r, width, 0.4], [hole, width]], at, from, 32, tile);

function spring([y, z], from, to, radius, turns) {
  const steps = turns * 14, wire = 0.5;
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / 14) * 2 * PI;
    return [from + wire + (to - from - 2 * wire) * (i / steps), y + radius * cos(a), z + radius * sin(a)];
  });
  return tube(line, wire, { sides: 6, tile: 40, around: 0.1 });
}

export function stepping(tiles) {
  const steel = [], grey = [], dark = [], black = [], fibre = [], paint = [], T = tiles.metal;
  const plateOf = (points, x, width, holes = []) => flat(points, x, width, { tile: T, holes });

  // Side plates of the frame carry on from the brackets of the rotors to the rear and stand on the floor.
  const side = [[-104, FLOOR, 0], [-104, 78, 3], [-122, 93, 6], [-151, 93, 5], [-151, FLOOR, 0]];
  for (const x of [LEFT - 4, RIGHT]) paint.push(flat(side, x, 4, { tile: tiles.paint, bevel: 0.4 }));
  paint.push(flat([[-152.6, FLOOR, 0], [-152.6, 91, 0.6], [-151, 91, 0.6], [-151, FLOOR, 0]], LEFT - 4, RIGHT - LEFT + 8, { tile: tiles.paint, bevel: 0.2 }));
  // Grey plates that hold the upper shafts.
  const end = [[-142.5, 54, 3], [-142.5, 87, 3], [-132.5, 87, 3], [-131, 54, 3]];
  for (const x of [LEFT, RIGHT - 3.2]) grey.push(plateOf(end, x, 3.2));

  // Shafts, with thicker sleeves on the middle one.
  steel.push(shaft(LOW, 2.6, LEFT, RIGHT, T), shaft(MIDDLE, 2.6, LEFT, RIGHT, T), shaft(TOP, 2.6, LEFT, RIGHT, T));
  steel.push(collar(LOW, 2.6, 5.4, LEFT, 3, T), collar(LOW, 2.6, 5.4, RIGHT - 3, 3, T));

  for (const rotor of ROTORS) {
    // The pawl turns on the low shaft. Its chisel stands just off the ratchet, as with no key pressed;
    // its tail rests on a round foot, where the bar under the keys lifts it.
    const x = rotor + 10.5, tip = [AXIS[1] - 38.75, AXIS[0] + 5.5];
    grey.push(plateOf([
      [-133.6, 36, 3], [-133.4, 43, 3], [-125.5, 62, 6], [-124, 73.5, 1.2], [-118, 73.8, 1], tip, [tip[0] - 1.6, 64.8, 0.5], [-118.4, 63.2, 2],
      [-124.4, 43, 6], [-123.8, 34.5, 5], [-109, 21.8, 2.6], [-113.6, 19.9, 0.8], [-129, 32.2, 3],
    ], x, 2.5));
    steel.push(collar(LOW, 2.6, 4.9, x - 4.2, 4.2, T), collar(LOW, 2.6, 4.9, x + 2.5, 5, T), collar(LOW, 2.6, 5.6, x + 16.5, 3.6, T));
    dark.push(spring(LOW, x + 7.5, x + 16.5, 3.9, 8));
    const foot = lathe([[6.4, 0], [6.4, 1.5, 0.3], [5.6, 1.8, 0.2], [5.6, 5.4, 0.4], [4.6, 6.4, 0.6], [0, 6.4]], { segments: 48, tile: T, steps: 2, grain: 'flat' });
    black.push(placed(foot, move(x + 1.25, FLOOR, -113)));
    steel.push(placed(lathe([[5.6, 0], [6.1, 0, 0.2], [6.1, 1.6, 0.2], [5.6, 1.6]], { segments: 48, tile: T, steps: 2 }), move(x + 1.25, FLOOR + 3.2, -113)));

    // The index lever on the middle shaft presses its roller against the thumbwheel.
    const reach = 50.5 + 3.6, up = 0.42, wheel = [AXIS[0] + reach * sin(up), AXIS[1] - reach * cos(up)];
    const lever = rotor + 2.4;
    grey.push(plateOf([[-141.4, 58, 3], [-141, 64.5, 3], [-128, 88, 3], [-121.6, 87.6, 2.6], [-121.8, 82, 2.6], [-132, 62, 4], [-132.6, 57, 3]], lever, 1.8));
    steel.push(collar(MIDDLE, 2.6, 4.6, lever - 11, 11, T), collar(MIDDLE, 2.6, 4.6, lever + 1.8, 14, T));
    dark.push(spring(MIDDLE, lever - 18, lever - 11, 3.7, 6));
    steel.push(collar(MIDDLE, 2.6, 4.6, lever - 21, 3, T));
    fibre.push(round([[1.1, 0], [3.6, 0, 0.4], [3.6, 4.4, 0.4], [1.1, 4.4]], wheel, rotor + 5.4, 40, T));
    steel.push(round([[0, 0], [2, 0, 0.3], [2, 0.8, 0.2], [1.1, 0.8], [1.1, 7.6, 0.2], [0, 7.6]], wheel, lever - 0.8, 24, T));

    // One finger of the comb, over the top shaft and down beside the wheel.
    black.push(flat([[-148, 85, 0.6], [-148, 91.5, 1], [-131, 91.5, 3], [-126.4, 86, 2], [-126.4, 75, 1], [-130.6, 75, 1], [-131.6, 85, 2]], rotor + 11, 7.5, { tile: tiles.bakelite, bevel: 0.7 }));
  }
  // The back of the comb: two ribs with a groove between them, held at both side plates.
  black.push(flat([[-150, 84, 1], [-150, 92, 1], [-146.6, 92, 1], [-146.6, 84, 1]], LEFT, RIGHT - LEFT, { tile: tiles.bakelite, bevel: 0.3 }));
  black.push(flat([[-146.7, 85, 0.3], [-146.7, 89, 0.3], [-143.4, 89, 0.3], [-143.4, 85, 0.3]], LEFT, RIGHT - LEFT, { tile: tiles.bakelite, bevel: 0.2 }));
  black.push(flat([[-143.5, 84.6, 1], [-143.5, 91.5, 1], [-141, 91.5, 1], [-141, 84.6, 1]], LEFT, RIGHT - LEFT, { tile: tiles.bakelite, bevel: 0.3 }));
  return { steel, grey, dark, black, fibre, paint };
}

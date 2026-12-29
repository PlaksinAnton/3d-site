// How a pressed key moves the machine: the frame under the keys, the pawls behind the rotors and the rotors.
// Pure geometry, shared by the model (tools/model/stepping.mjs draws the parts from it) and by the site.
// Millimetres in the axes of the machine, points as [y, z]; angles in radians, as values of rotation.x.
const { PI, atan2, cos, sin, hypot, asin } = Math;
export const AXIS = [63, -75]; // of the rotors
export const LOW = [38, -129]; // the shaft that carries the pawls
export const PIVOT = [18, -10]; // the bolts of the frame

// The edge of the ratchet as [angle, radius] of one tooth; `a` grows from the top of the rotor towards the viewer,
// which is also the way a rotor turns. The steep face looks at the pawl that comes up behind the rotor.
const STEP = (2 * PI) / 26;
export const RATCHET = { tip: 37.4, valley: 35, edge: [[0, 37.4], [0.09, 36.7], [0.205, 35]] };
export const RIM = 37.7; // the rim that keeps the pawl off the next ratchet, but for its one notch
// The windows of the cover lie this far before the top of the rotors. On the ring the notch lies eight numbers
// behind the one in the window, a little before its number, and there the pawl waits.
export const WINDOW = (18 * PI) / 180;
export const NOTCH_AT = WINDOW - 7.53 * STEP; // the steep side of the notch, one step before it takes the next rotor along
const FREE = 0.025; // how far the pawl rises before it meets a tooth
export const VALLEY_AT = NOTCH_AT; // a steep face waits here with every rotor at rest
const TIP_R = 39.14;
export const TIP = [AXIS[0] + TIP_R * cos(NOTCH_AT - FREE), AXIS[1] + TIP_R * sin(NOTCH_AT - FREE)];
const SWING = 0.081; // the frame, in radians
export const FRAME_TOP = 32;
const FOOT_GAP = 1; // from the foot of a key to the frame

const swung = ([y, z], a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
const edgeAt = (a) => {
  const at = ((a % STEP) + STEP) % STEP, line = [...RATCHET.edge, [STEP, RATCHET.tip]], i = line.findIndex(([to]) => to > at);
  const [[a0, r0], [a1, r1]] = [line[i - 1], line[i]];
  return r0 + ((r1 - r0) * (at - a0)) / (a1 - a0);
};

// Everything a pressed key moves, for `t` from 0 (at rest) to 1 (down). Angles are values of rotation.x.
//   drop    how far the key goes down, in mm; `z` tells its row: 66, 88.5 or 111
//   strip   the brass strip under the key, KeyStrip_All
//   frame   Step_Frame
//   pawl    a pawl in a tooth: always the right one, the others only over a notch. Its rotor turns by `rotor`:
//           the pawl pushes the wheel over the crest, the sprung roller pulls it on into the next hollow
//   slide   a pawl that finds no notch and slides on the rim
export function keyStroke(t, z = 88.5) {
  const frame = SWING * Math.max(0, t - 0.1) / 0.9;
  const beam = swung([FRAME_TOP - PIVOT[0], z - PIVOT[1]], frame);
  const drop = Math.min(1, t / 0.1) * FOOT_GAP + FRAME_TOP - PIVOT[0] - beam[0];
  const shaft = swung([LOW[0] - PIVOT[0], LOW[1] - PIVOT[1]], frame), arm = [TIP[0] - LOW[0], TIP[1] - LOW[1]];
  const tipAt = (turn) => {
    const at = swung(arm, frame + turn), y = PIVOT[0] + shaft[0] + at[0] - AXIS[0], z_ = PIVOT[1] + shaft[1] + at[1] - AXIS[1];
    return [atan2(z_, y), hypot(y, z_)];
  };
  const loose = (PIVOT[0] + shaft[0] - LOW[0]) / 20; // the tail leaves its foot, so the spring can turn the pawl so far
  // The spring turns the pawl until its tip meets something; the rim pushes it back.
  const settle = (radius) => { let turn = -0.2; while (turn < loose) { const [a, r] = tipAt(turn); if (r <= radius(a)) break; turn += 0.0005; } return turn; };
  const slide = settle(() => RIM + 0.05);
  let pawl = settle((a) => (a > VALLEY_AT - 0.02 ? RATCHET.valley + 0.3 : edgeAt(a - VALLEY_AT) + 0.05));
  const pushed = Math.max(0, tipAt(pawl)[0] - VALLEY_AT);
  const rotor = pushed > 0.56 * STEP ? STEP : pushed; // the crest lies half way
  if (rotor === STEP) pawl = settle((a) => edgeAt(a - VALLEY_AT - STEP) + 0.05);
  return { drop, strip: asin(Math.min(1, drop / 29)), frame, pawl, slide, rotor };
}

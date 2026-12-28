// Small parts that move because something else moves: the sprung rollers behind the rotors and
// the folding stays of the lid. A model without them works too: then nothing is moved here.

const DEG = Math.PI / 180;
const NOTCHES = 26;
const LEVER_SWING = 5.5 * DEG; // the crest of a wheel pushes the lever back this far
const ROLLS = 49 / 3.6; // radius of the wheel by radius of the roller

// Nodes Detent_Left, Detent_Middle, Detent_Right turn on their shaft and hold Roller_*, which turns
// on its own axis. In the file every roller lies at the bottom of a notch.
export function createDetent(root, side) {
  const lever = root.getObjectByName(`Detent_${side}`);
  const roller = root.getObjectByName(`Roller_${side}`);
  return (angle) => {
    // Close to leverSwing() in tools/model/stepping.mjs, which follows the real edge of the wheel.
    if (lever) lever.rotation.x = -LEVER_SWING * ((1 - Math.cos(angle * NOTCHES)) / 2) ** 0.7;
    if (roller) roller.rotation.x = -angle * ROLLS;
  };
}

// A stay is two bars. Lid_Stay_L turns on the case; Lid_Stay_L_Top belongs to the lid and turns on it.
// The empty node Lid_Stay_L_Joint inside the first marks where they meet with the lid closed, as in
// the file. Everything lies in planes across the hinge, so y and z are enough.
export function createStay(root, side) {
  const [low, joint, top] = ['', '_Joint', '_Top'].map((end) => root.getObjectByName(`Lid_Stay_${side}${end}`));
  if (!low || !joint || !top) return () => {};
  const lid = top.parent;
  const foot = low.position;
  // Where the upper bar is held, in the space of the case.
  const hold = (turn) => {
    const { y, z } = top.position;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    return [lid.position.y + y * cos - z * sin, lid.position.z + y * sin + z * cos];
  };
  const direction = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]); // grows with rotation.x
  const distance = (from, to) => Math.hypot(to[0] - from[0], to[1] - from[1]);
  const base = [foot.y, foot.z];
  const knee = [foot.y + joint.position.y, foot.z + joint.position.z];
  const lengths = [distance(base, knee), distance(knee, hold(0))];
  const bend = Math.sign(Math.sin(direction(base, knee) - direction(base, hold(0)))) || 1; // it folds to this side
  const [lowRest, topRest] = [direction(base, knee), direction(hold(0), knee)];

  return () => {
    const turn = lid.rotation.x;
    const end = hold(turn);
    const [a, b] = lengths;
    const reach = Math.min(a + b, Math.max(Math.abs(a - b), distance(base, end)));
    const open = Math.acos(Math.min(1, Math.max(-1, (a * a + reach * reach - b * b) / (2 * a * reach))));
    const angle = direction(base, end) + bend * open;
    const now = [base[0] + a * Math.cos(angle), base[1] + a * Math.sin(angle)];
    low.rotation.x = angle - lowRest;
    top.rotation.x = direction(end, now) - topRest - turn;
  };
}

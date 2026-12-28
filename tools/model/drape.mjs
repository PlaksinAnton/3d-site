// Lets the cables of the front settle on the open board: they keep their length, bend no tighter than a thick
// cable can, and lie over each other where they cross. In the source they ran through each other.
import { evenly, soften, thin } from './lines.mjs';

const { abs, hypot, sin } = Math;
const RADIUS = 1.75, STEP = 2; // mm
const BEND = 7, REACH = 3; // smallest radius of a bend, and over how many steps to each side it is measured
const CHORD = 2 * BEND * sin((REACH * STEP) / BEND);
const ROUNDS = 1500;

// How low the middle of a cable may lie: on the board, and over the knuckles of the hinge.
const lowest = (z) => (abs(z - 161) < 3.2 ? 10.5 : 9) + RADIUS + 0.05;
const between = (a, b) => b.map((v, i) => v - a[i]);

// `lines` are points in mm in the machine; `straight` is the length at each end that stays as it is;
// `boxes` are the plugs, as [min, max].
export function drape(lines, straight, boxes) {
  const cables = lines.map((line) => evenly(line, STEP));
  const steps = cables.map((c) => hypot(...between(c[0], c[1]))), held = Math.ceil(straight / STEP);
  const free = (c, i) => i > held && i < cables[c].length - 1 - held;
  const push = (c, i, by, k) => { if (free(c, i)) cables[c][i].forEach((v, n) => { cables[c][i][n] = v + by[n] * k; }); };
  // Brings two points of a cable to a distance, or only apart if they are closer.
  const span = (c, i, j, want, apart) => {
    const d = between(cables[c][i], cables[c][j]), l = hypot(...d) || 1e-6;
    if (apart && l >= want) return;
    const share = free(c, i) && free(c, j) ? 0.5 : 1;
    push(c, i, d, (share * (l - want)) / l);
    push(c, j, d, (-share * (l - want)) / l);
  };
  for (let round = 0; round < ROUNDS; round++) {
    cables.forEach((cable, c) => {
      for (let i = 0; i < cable.length; i++) if (free(c, i)) cable[i][1] -= 0.004; // weight
      for (let i = REACH; i < cable.length - REACH; i++) span(c, i - REACH, i + REACH, CHORD, true);
      for (let i = 1; i < cable.length; i++) span(c, i - 1, i, steps[c], false);
    });
    for (let a = 0; a < cables.length; a++) for (let b = a; b < cables.length; b++) cables[a].forEach((p, i) => {
      for (let j = a === b ? i + 8 : 0; j < cables[b].length; j++) {
        const q = cables[b][j], d = between(p, q), l = hypot(...d), want = 2 * RADIUS + 0.5;
        if (l >= want) continue;
        // Where they lie in each other the later cable goes on top.
        const way = l > 0.8 ? d : [d[0], d[1] + 1, d[2]], length = hypot(...way);
        push(a, i, way, (-0.5 * (want - l)) / length);
        push(b, j, way, (0.5 * (want - l)) / length);
      }
    });
    cables.forEach((cable, c) => cable.forEach((p, i) => {
      if (!free(c, i)) return;
      for (const [min, max] of boxes) {
        if (p.every((v, k) => v > min[k] - RADIUS && v < max[k] + RADIUS)) p[2] = max[2] + RADIUS; // in front of the plug
      }
      p[1] = Math.max(p[1], lowest(p[2]));
    }));
  }
  return cables.map((cable) => thin(soften(cable, 1.8), 0.13, 6));
}

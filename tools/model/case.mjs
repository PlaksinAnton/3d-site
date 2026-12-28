// The fittings of the wooden case, after photographs of A13852 (Crypto Museum, 300002/018, 066, 071, 080, 081, 085).
// Values in mm in the space of the node each part belongs to. The lid has its origin on the hinge.
import { DOWN, TILE, acrossX, curve, facing, lookOf, lying, rect, screwAt, strap, turned } from './kit.mjs';
import { circle, merge, move, placed, times, tube, turn } from './shapes.mjs';

const { PI, SQRT1_2 } = Math;
export const LID_AT = [0, 108, -170]; // the hinge runs along the lower back edge of the lid
export const HOLDER = { z: 332, y: 36.5, wide: 31 }; // the strip with spare lamps leans in the corner of the lid
export const SPARE_LAMPS = Array.from({ length: 10 }, (_, i) => -99 + 22 * i);
export const MEMO = { x: 90, z0: 104, z1: 222 };

// The stays: a lower bar on the case and an upper one in the lid. Together they reach their pivots with the lid open.
const FOOT = [100, -80], HOLD = [10, 90], BAR = 78; // y and z on the case, in the lid; length of each bar
function knee() { // where the bars meet with the lid closed: in front of the pivots
  const top = [LID_AT[1] + HOLD[0], LID_AT[2] + HOLD[1]], d = [top[0] - FOOT[0], top[1] - FOOT[1]], l = Math.hypot(...d), h = Math.sqrt(BAR * BAR - (l * l) / 4);
  const n = [d[1] / l, -d[0] / l], side = n[1] > 0 ? 1 : -1;
  return [FOOT[0] + d[0] / 2 + n[0] * h * side, FOOT[1] + d[1] / 2 + n[1] * h * side];
}
const KNEE = knee(), JOINT = [KNEE[0] - FOOT[0], KNEE[1] - FOOT[1]], BACK = [KNEE[0] - LID_AT[1] - HOLD[0], KNEE[1] - LID_AT[2] - HOLD[1]];
const X = { L: [-129.4, -130.6], R: [128.6, 129.8] }; // left faces of the lower and the upper bar
export const CASE_GROUPS = Object.fromEntries(['L', 'R'].flatMap((s) => [
  [`Lid_Stay_${s}`, { parent: null, at: [0, ...FOOT] }],
  [`Lid_Stay_${s}_Joint`, { parent: `Lid_Stay_${s}`, at: [0, ...JOINT] }],
  [`Lid_Stay_${s}_Top`, { parent: 'Case_Lid', at: [0, ...HOLD] }],
]));

export function caseFittings() {
  const out = [], put = (group, look, name, ...shapes) => out.push({ group, look, name, shape: merge(shapes) });
  const flip = (points) => points.map(([a, b, r]) => [b, a, r]); // [y, z] to [z, y]

  for (const s of ['L', 'R']) {
    const [low, top] = X[s];
    const bar = (to, x) => acrossX(flip(strap([0, 0], to, 11)), x, 0.8, { bevel: 0.15, holes: [circle(1.2, 12)] });
    const rivet = (at, x, w) => placed(turned([[0, 0], [2.2, 0.1, 0.4], [2.2, w, 0.3], [0, w + 0.1]], { segments: 16, tile: TILE.metal }), times(move(x, ...at), DOWN));
    put(`Lid_Stay_${s}`, 'steel', `Lid_Stay_${s}_Bar`, bar(JOINT, low), rivet([0, 0], s === 'L' ? -131.4 : 128.2, 3.2), rivet(JOINT, Math.min(low, top) - 0.2, 2.4));
    put(`Lid_Stay_${s}_Top`, 'steel', `Lid_Stay_${s}_TopBar`, bar(BACK, top), rivet([0, 0], s === 'L' ? -131.4 : 129.4, 2));
  }

  // One long hinge: a thin line outside.
  const tube_ = turned([[0.5, 0], [1.7, 0, 0.2], [1.7, 13.7, 0.2], [0.5, 13.7]], { segments: 16, tile: TILE.metal }), parts = [[], []];
  for (let i = 0; i < 19; i++) parts[i % 2].push(placed(tube_, times(move(-133 + i * 14, 0, 0), DOWN)));
  put('Case_Lid', 'steel', 'Case_Lid_Hinge', ...parts[0], lying(rect(-133, 0, 133, 8.6, 0.3), -0.05, 0.5, { bevel: 0.1 }));
  out.push({ group: 'Body', look: 'steel', name: 'Case_Base_Hinge', shape: placed(merge([...parts[1], lying(rect(-133, 0, 133, 8.6, 0.3), -0.45, 0.5, { bevel: 0.1 })]), move(...LID_AT)) });

  // The lock: a flat plate let into the front, with a round hollow for the thumb.
  const plateZ = 8.7;
  put('Case_Flap', 'plate', 'Case_Flap_Lock', facing(rect(-19, 68, 19, 98.2, 0.8), plateZ, 0.75, { bevel: 0.2, holes: [circle(7, 48).map(([a, b]) => [3 + a, 84 + b])] }));
  // The board has no hollow of its own, so the depth is drawn on its face: black, with the button over the left half.
  put('Case_Flap', 'rubber', 'Case_Flap_LockWell', facing(circle(7.4, 48).map(([a, b]) => [3 + a, 84 + b]), 8.75, 0.35, { bevel: 0.05, tile: TILE.bakelite }));
  put('Case_Flap', 'plate', 'Case_Flap_LockButton', facing([...rim(3, 1.95, 4.333).map((p, i) => (i % 16 ? p : [...p, 0.5])), ...rim(-1.5, -1.19, 1.19)], 9.05, 0.3, { bevel: 0.1 }));
  put('Case_Flap', 'steel', 'Case_Flap_Screws', ...[[-15, 72], [15, 72]].map(([x, y]) => screwAt([x, y, plateZ + 0.7], '+z', 2, 0.35)));
  // On the edge above, and the two corners inside that go into the straps of the case.
  const steel = [lying(rect(-24, 0.8, 24, 8.2, 0.6), 98.6, 0.6, { bevel: 0.15 })];
  for (const x of [-20, 20]) steel.push(screwAt([x, 99.15, 4.5], '+y', 1.8, 0.35));
  for (const s of [-1, 1]) {
    steel.push(facing(rect(Math.min(s * 129, s * 112), 78, Math.max(s * 129, s * 112), 90, 1.5), -0.8, 0.9, { bevel: 0.2 }));
    steel.push(acrossX([[-9, 80, 3], [-9, 88, 3], [0, 88, 0.3], [0, 80, 0.3]], s > 0 ? 122 : -123.2, 1.2, { bevel: 0.2 }));
    for (const x of [115, 126.4]) steel.push(screwAt([s * x, 84, -0.75], '-z', 1.7, 0.5));
  }
  put('Case_Flap', 'steel', 'Case_Flap_Corners', ...steel);

  // The bent straps on the inner sides of the case.
  const straps = [];
  for (const s of [-1, 1]) {
    const line = [[131, 58], [129.6, 58], [129.6, 68], [126.4, 72], [126.4, 98], [129.6, 102], [129.6, 107]].map(([x, y]) => [s * x, y]);
    const back = [[131, 107], [131, 101.4], [127.6, 97.4], [127.6, 72.6], [131, 68.6]].map(([x, y]) => [s * x, y]);
    straps.push(facing([...line, ...back].map(([x, y]) => [x, y, 0.3]), 143, 9, { bevel: 0.15 }));
    for (const y of [63, 104.4]) straps.push(screwAt([s * 129.5, y, 147.5], s > 0 ? '-x' : '+x', 1.9, 0.5));
  }
  put('Body', 'steel', 'Case_Base_Straps', ...straps);

  // Small screws along the edges of the lid and on the sides.
  const small = [];
  for (const x of [-128, -96, -64, -32, 0, 32, 64, 96, 128]) for (const z of [5, 335]) small.push(screwAt([x, 44.9, z], '+y', 1.6, 0.35));
  for (const z of [38, 71, 104, 137, 170, 203, 236, 269, 302]) for (const x of [-135.5, 135.5]) small.push(screwAt([x, 44.9, z], '+y', 1.6, 0.35));
  for (const s of [-1, 1]) for (const [y, z] of [[24, 72], [12, 90], [30, 312], [12, 312]]) small.push(screwAt([s * 139.9, y, z], s > 0 ? '+x' : '-x', 1.9, 0.35));
  put('Case_Lid', 'tungsten', 'Case_Lid_Screws', ...small);
  const sides = [];
  for (const s of [-1, 1]) for (const [y, z] of [[63, 147], [102, 147], [98, -80], [88, -80], [30, -150], [30, 120]]) sides.push(screwAt([s * 139.9, y, z], s > 0 ? '+x' : '-x', 2.2, 0.35));
  put('Body', 'tungsten', 'Case_Base_Screws', ...sides);

  // The ends of the leather strap stick out behind its loops, and below it is a small plate.
  const ends = [-1, 1].map((s) => placed(facing([[0, -5, 1], [0, 5, 1], [9, 6, 3], [14, 4, 2], [14, -4, 2], [9, -6, 3]].map(([x, y, r]) => [s * x, y, r]), -3, 3, { bevel: 0.8, tile: TILE.bakelite }), move(s * 55, 70, -172)));
  put('Body', 'leather', 'Case_Base_StrapEnds', ...ends);
  put('Body', 'tungsten', 'Case_Base_Number', facing(rect(-17, 36, 17, 48, 0.8), -170.7, 0.8, { bevel: 0.2 }));
  put('Body', 'steel', 'Case_Base_NumberRivets', ...[-14.5, 14.5].map((x) => screwAt([x, 42, -170.6], '-z', 1.2, 0.4)));

  inLid(put);
  return out;
}
const rim = (x, from, to) => Array.from({ length: 17 }, (_, i) => { const a = from + ((to - from) * i) / 16; return [x + 6.9 * Math.cos(a), 84 + 6.9 * Math.sin(a)]; }); // part of the rim of the hollow

// From top to bottom with the lid open: spare lamps, green filter, instructions, two spare cables.
function inLid(put) {
  const steel = [], black = [], cords = [], nickel = [];
  // The strip leans at 45 degrees in the corner between the top and the front of the lid.
  const lean = times(move(0, HOLDER.y, HOLDER.z - HOLDER.wide * SQRT1_2 - 0.2), turn('x', PI * 0.25), move(0, -1, 0));
  put('Case_Lid', 'olive', 'Case_Lid_LampStrip', placed(lying(rect(-112, 0, 112, HOLDER.wide, 0.8), 0, 1, { bevel: 0.2, tile: TILE.bakelite }), lean));
  put('Case_Lid', 'steel', 'Case_Lid_LampStripScrews', ...[-88, -44, 0, 44, 88].map((x) => placed(screwAt([x, 0, 4], '-y', 1.8, 0.6), lean)));

  // The catch of the lock: a steel hood over the strip, one lamp is behind it, and a plate on the edge of the lid.
  const slope = [303, 32], reach = [25.5, -25.5], bulge = (t) => 4.5 * Math.sin(PI * Math.min(1, (1 - t) * 1.25)) + 14 * Math.max(0, 0.2 - t) ** 1.5, hood = (t, d) => [slope[0] + reach[0] * t + (d - bulge(t)) * SQRT1_2, slope[1] + reach[1] * t + (d - bulge(t)) * SQRT1_2];
  const along = Array.from({ length: 13 }, (_, i) => i / 12), [left, right] = [-26.5, 4.5], face = times(move(-11, ...hood(0, -3.15).reverse()), turn('x', PI / 4));
  put('Case_Lid', 'gun', 'Case_Lid_Catch', acrossX([...along.map((t) => hood(t, 0)), ...along.map((t) => hood(t, 0.9)).reverse()], left, right - left, { bevel: 0.2 }),
    ...[left, right - 0.9].map((x) => acrossX([...along.map((t) => hood(t, 0.3)), [328.7, 36.8], [302.4, 36.8]], x, 0.9, { bevel: 0.15 })),
    placed(screwAt([0, -0.1, 19], '-y', 2.1, 0.7), face));
  put('Case_Lid', 'plate', 'Case_Lid_CatchPlate', lying(rect(-14, 331.2, 14, 339.8, 0.6), -0.3, 0.6, { bevel: 0.15 }), ...[-9.5, 9.5].map((x) => screwAt([x, -0.25, 335.5], '-y', 2, 0.35)),
    placed(turned([[2.2, 0], [2.2, 1.2, 0.4], [0, 1.3]], { segments: 20, tile: TILE.metal }), times(move(0, -0.25, 335.5), turn('x', PI))));
  put('Case_Lid', 'rubber', 'Case_Lid_CatchHoles', ...[-2.6, 2.6].map((x) => placed(lying(rect(x - 1.3, 24, x + 1.3, 26.6, 0.3), -0.3, 0.4, { bevel: 0.05, tile: TILE.bakelite }), face)));

  // Two round clips hold the filter.
  for (const s of [-1, 1]) {
    steel.push(placed(lying(strap([0, 0], [-s * 11, 0], 9), -1, 1, { bevel: 0.2 }), move(s * 113, 34.6, 270)), screwAt([s * 113, 33.7, 270], '-y', 2.4, 0.8));
    nickel.push(placed(turned([[4.4, 0], [4.4, 5.6, 0.5], [0, 5.8]], { segments: 32, tile: TILE.metal }), times(move(s * 102, 33.7, 270), turn('x', PI))));
    steel.push(placed(turned([[4, 0], [4, 3.6]], { segments: 24, tile: TILE.metal }), times(move(s * 113, 37.1, 270), turn('x', PI))));
  }

  // Spare cables: plugs in black blocks at both sides, cords under four clips.
  for (const [k, z] of [76, 38].entries()) {
    for (const s of [-1, 1]) {
      black.push(lying(rect(Math.min(s * 131, s * 119), z - 13, Math.max(s * 131, s * 119), z + 13, 1), 21, 16, { bevel: 0.6, tile: TILE.bakelite }));
      black.push(placed(plugBody(18), times(move(s * 119, 28.5, z), turn('z', s * (PI / 2)))));
      steel.push(screwAt([s * 101.2, 28.5, z], s > 0 ? '-x' : '+x', 2.2, 0.5));
    }
    const y = 34.4, line = k ? [[-108, 28.5, 46], [-104, 31, 57], [-93, y, 55], [-76, y, 36], [-50, y, 29], [-20, y, 22], [15, y, 20], [48, y, 24], [74, y, 26], [92, y, 40], [103, 31, 56], [108, 28.5, 46]]
      : [[-108, 28.5, 84], [-103, 31, 97], [-92, y, 98], [-76, y, 80], [-48, y, 62], [-18, y, 50], [18, y, 48], [46, y, 58], [72, y, 72], [90, y, 96], [102, 31, 97], [108, 28.5, 84]];
    cords.push(tube(curve(line, 2), 1.8, { sides: 12, tile: TILE.cable, around: 1 }));
    for (const x of k ? [-50, 48] : [-48, 46]) {
      const zc = line.find((p) => p[0] === x)[2];
      steel.push(lying(rect(x - 3, zc - 2.6, x + 3, zc + 2.6, 0.6), 31.6, 0.8, { bevel: 0.15 }), lying(rect(x - 3, zc - 11, x + 3, zc - 2, 0.8), 36.1, 0.9, { bevel: 0.15 }), acrossX([[zc - 2.7, 31.7, 0.2], [zc - 2.7, 37, 0.2], [zc - 1.95, 37, 0.2], [zc - 1.95, 31.7, 0.2]], x - 3, 6, { bevel: 0.1 }), acrossX([[zc + 1.95, 31.7, 0.2], [zc + 1.95, 37, 0.2], [zc + 2.7, 37, 0.2], [zc + 2.7, 31.7, 0.2]], x - 3, 6, { bevel: 0.1 }));
      steel.push(screwAt([x, 36.2, zc - 7], '-y', 1.7, 0.6));
    }
  }
  put('Case_Lid', 'steel', 'Case_Lid_Steel', ...steel);
  put('Case_Lid', 'nickel', 'Case_Lid_Clips', ...nickel);
  put('Case_Lid', 'black', 'Case_Lid_Plugs', ...black);
  put('Case_Lid', 'cord', 'Case_Lid_Cords', ...cords);

  // The instruction plate with six screws.
  put('Case_Lid', 'paper', 'Case_Lid_Memo', lying(rect(-MEMO.x, MEMO.z0, MEMO.x, MEMO.z1, 0.8), 35.8, 1.3, { bevel: 0.2, tile: TILE.bakelite }));
  put('Case_Lid', 'steel', 'Case_Lid_MemoScrews', ...[-86, 0, 86].flatMap((x) => [107.5, 218.5].map((z) => screwAt([x, 35.8, z], '-y', 1.6, 0.6))));
}

// The body of a plug: smooth black bakelite with a rounded back. It stands on its flat face, y points away from the pins.
export function plugBody(length, tile = TILE.bakelite) {
  const half = 4.1, r = 5.9, side = (z, from) => Array.from({ length: 13 }, (_, i) => { const a = from + (PI * i) / 12; return [r * Math.cos(a), z - r * Math.sin(a)]; });
  return lying([...side(-half, 0), ...side(half, PI)], 0, length, { bevel: 2.2, steps: 4, tile, bottom: false });
}

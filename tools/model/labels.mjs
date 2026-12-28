// Text is modelled in the source as thin raised letters: 168 thousand triangles.
// Here every line of text becomes a flat patch with one shared alpha texture.
import { bounds } from './source.mjs';
import { fillTriangle, packRows } from './pack.mjs';

const TEXT = { Ink_Black: [0.018, 0.017, 0.016], Paint_White: [0.68, 0.66, 0.58], Film_Letters: [0.62, 0.58, 0.46] };
const RED = [0.52, 0.035, 0.02];
export const isText = (part) => part.material in TEXT;
const SHEET = 4096, PAD = 6, SUPER = 4;
export const SPREAD = 8; // pixels around a letter in which its distance is known
const LONGEST = 50; // mm; longer lines are cut between letters

// Where the text looks, as [across, up, out] in millimetres. Rotor numbers lie on a cylinder around x.
const mm = 1000;
const FRAMES = {
  Case_Lid: { to: ([x, y, z]) => [x, z, -y], from: ([u, v, n]) => [u, -n, v] },
  Plugboard: { to: ([x, y, z]) => [x, y, z], from: ([u, v, n]) => [u, v, n] },
  Reflector: { to: ([x, y, z]) => [z, y, -x], from: ([u, v, n]) => [-n, v, u] },
  Rotor: {
    radius: 38,
    to([x, y, z]) { return [Math.atan2(z, y) * this.radius, x, Math.hypot(y, z)]; },
    from([u, v, n]) { const a = u / this.radius; return [v, n * Math.cos(a), n * Math.sin(a)]; },
  },
  // The drum on the left; its axis lies at y 63, z -75. Lines run round it, as on the rotors.
  Drum: {
    radius: 38,
    from([u, v, n]) { const a = 0.62 + u / this.radius; return [v - 87, 63 + n * Math.cos(a), -75 + n * Math.sin(a)]; },
  },
  up: { to: ([x, y, z]) => [x, -z, y], from: ([u, v, n]) => [u, n, -v] },
};
const frameOf = (node) => FRAMES[node] ?? (node.startsWith('Rotor_') ? FRAMES.Rotor : FRAMES.up);

export function buildLabels(parts) {
  const patches = [];
  const byNode = Map.groupBy(parts.filter(isText), (part) => `${part.node}/${part.material}`);
  for (const pieces of byNode.values()) {
    const frame = frameOf(pieces[0].node);
    const letters = pieces.map((part) => {
      const flat = new Float32Array(part.position.length);
      for (let v = 0; v < flat.length; v += 3) flat.set(frame.to([...part.position.subarray(v, v + 3)].map((c) => c * mm)), v);
      // A number across the seam of the cylinder: move its low side round.
      if (frame.radius) {
        const box = bounds(flat);
        if (box.max[0] - box.min[0] > frame.radius) for (let v = 0; v < flat.length; v += 3) if (flat[v] < 0) flat[v] += 2 * Math.PI * frame.radius;
      }
      return { flat, index: part.index, ...bounds(flat) };
    });
    for (const line of cluster(letters)) for (const run of split(line)) {
      patches.push({ group: pieces[0].group, color: pieces[0].node.startsWith('Rotor_') ? TEXT.Ink_Black : TEXT[pieces[0].material], frame, letters: run, ...boxOf(run) });
    }
  }

  const mark = drawnB();
  patches.push({ group: 'Body', color: RED, frame: FRAMES.Drum, letters: [mark], ...boxOf([mark]) });

  // The largest scale (pixels per mm) at which everything fits.
  let scale = 60;
  const place = () => {
    for (const p of patches) { p.w = Math.ceil((p.max[0] - p.min[0]) * scale) + 2 * SPREAD; p.h = Math.ceil((p.max[1] - p.min[1]) * scale) + 2 * SPREAD; }
    return packRows(patches, SHEET, PAD);
  };
  while (!place()) scale *= 0.98;

  const alpha = new Uint8Array(SHEET * SHEET);
  for (const p of patches) {
    const w = p.w * SUPER, h = p.h * SUPER, fine = new Uint8Array(w * h), k = scale * SUPER;
    for (const { flat, index } of p.letters) {
      const at = (i) => [(flat[index[i] * 3] - p.min[0]) * k + SPREAD * SUPER, h - (flat[index[i] * 3 + 1] - p.min[1]) * k - SPREAD * SUPER];
      for (let t = 0; t < index.length; t += 3) fillTriangle(...at(t), ...at(t + 1), ...at(t + 2), w, h, (x, y) => { fine[y * w + x] = 1; });
    }
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      let sum = 0;
      for (let j = 0; j < SUPER; j++) for (let i = 0; i < SUPER; i++) sum += fine[(y * SUPER + j) * w + x * SUPER + i];
      alpha[(p.y + y) * SHEET + p.x + x] = Math.round((sum / SUPER ** 2) * 255);
    }
  }

  const meshes = patches.map((p) => patchMesh(p, scale));
  return { meshes, alpha, size: SHEET, scale };
}

// The red B of the reflector: on the real one a line of even width, engraved and filled with paint.
// Up on the letter is back on the drum.
function drawnB(width = 0.62) {
  const round = (x, y, r, from, to) => Array.from({ length: 13 }, (_, i) => { const a = from + ((to - from) * i) / 12; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  const q = Math.PI / 2;
  const lines = [
    [[-1.75, 0.1], [-1.75, 2.5], ...round(0.55, 1.3, 1.2, q, -q), [-1.75, 0.1]],
    [[-1.75, 0.1], ...round(0.6, -1.2, 1.3, q, -q), [-1.75, -2.5], [-1.75, 0.1]],
  ];
  const flat = [], index = [];
  const fan = (points) => { const first = flat.length / 3; for (const [x, y] of points) flat.push(-y, x, 38.03); for (let i = 2; i < points.length; i++) index.push(first, first + i - 1, first + i); };
  for (const line of lines) line.forEach(([x, y], i) => {
    fan(round(x, y, width / 2, 0, 4 * q));
    if (!i) return;
    const [a, b] = line[i - 1], l = Math.hypot(x - a, y - b) || 1, dx = ((y - b) / l) * (width / 2), dy = (-(x - a) / l) * (width / 2);
    fan([[a + dx, b + dy], [x + dx, y + dy], [x - dx, y - dy], [a - dx, b - dy]]);
  });
  return { flat: Float32Array.from(flat), index: Uint32Array.from(index), ...bounds(flat) };
}

const boxOf = (letters) => ({
  min: [0, 1, 2].map((k) => Math.min(...letters.map((l) => l.min[k]))),
  max: [0, 1, 2].map((k) => Math.max(...letters.map((l) => l.max[k]))),
});

// Joins letters that stand close enough to be one line.
function cluster(letters) {
  const lines = [];
  for (const letter of letters) {
    const near = lines.filter((line) => line.some((l) =>
      l.min[0] - letter.max[0] < 1.6 && letter.min[0] - l.max[0] < 1.6 && l.min[1] - letter.max[1] < 0.9 && letter.min[1] - l.max[1] < 0.9));
    for (const line of near) lines.splice(lines.indexOf(line), 1);
    lines.push([letter, ...near.flat()]);
  }
  return lines;
}

function split(line) {
  const runs = [];
  let end = -Infinity;
  for (const letter of line.sort((a, b) => a.min[0] - b.min[0])) {
    const run = runs.at(-1);
    if (!run || (letter.max[0] - run[0].min[0] > LONGEST && letter.min[0] > end)) runs.push([letter]); else run.push(letter);
    end = Math.max(end, letter.max[0]);
  }
  return runs;
}

function patchMesh({ group, color, frame, min, max, x, y, w, h }, scale) {
  const margin = SPREAD / scale, columns = frame.radius ? 8 : 1;
  const position = [], normal = [], uv = [], colors = [], index = [];
  for (let c = 0; c <= columns; c++) for (const r of [0, 1]) {
    const across = min[0] - margin + ((c / columns) * w) / scale, up = min[1] - margin + (r * h) / scale;
    const here = frame.from([across, up, max[2]]), above = frame.from([across, up, max[2] + 1]);
    position.push(...here.map((v) => v / mm));
    normal.push(...above.map((v, k) => v - here[k]));
    uv.push((x + (c / columns) * w) / SHEET, (y + (1 - r) * h) / SHEET);
    colors.push(...color);
    if (c) index.push(c * 2 - 2, c * 2, c * 2 - 1, c * 2 - 1, c * 2, c * 2 + 1);
  }
  return { group, material: 'Enigma_Label', engraved: !!frame.radius, position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), color: Float32Array.from(colors), index: Uint32Array.from(index) };
}

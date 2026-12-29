// Every line of text is a flat patch with one shared alpha texture. The keys and the rotors keep the letters of
// the source, which are thin raised shapes; all other text is set in text.mjs.
import { bounds } from './source.mjs';
import { fillOutline, fillTriangle, packRows } from './pack.mjs';
import { INSTRUCTIONS, letters as set } from './text.mjs';
import { DIAL, LAMPS } from './cover.mjs';
import { LAMP_Z, TEST_X } from './kit.mjs';
import { MEMO } from './case.mjs';

const TEXT = { Ink_Black: [0.018, 0.017, 0.016], Paint_White: [0.68, 0.66, 0.58], Film_Letters: [0.62, 0.58, 0.46] };
const RED = [0.52, 0.035, 0.02], WHITE = [0.68, 0.66, 0.58], INK = [0.018, 0.017, 0.016];
export const isText = (part) => part.material in TEXT;
const SHEET = 4096, PAD = 6, SUPER = 4;
export const SPREAD = 8; // pixels around a letter in which its distance is known
const LONGEST = 50; // mm; longer lines are cut between letters

// Where the text looks, as [across, up, out] in millimetres. Rotor numbers lie on a cylinder around x.
const mm = 1000;
const FRAMES = {
  down: { from: ([u, v, n]) => [u, -n, v] }, // read from below, with the lid or the cover up
  front: { from: ([u, v, n]) => [u, v, n] },
  Rotor: {
    radius: 38,
    to([x, y, z]) { return [Math.atan2(z, y) * this.radius, x, Math.hypot(y, z)]; },
    from([u, v, n]) { const a = u / this.radius; return [v, n * Math.cos(a), n * Math.sin(a)]; },
  },
  // The drum on the left; its axis lies at y 63, z -75. Lines run round it, as on the rotors.
  Drum: {
    radius: 37.5,
    from([u, v, n]) { const a = 0.62 + u / this.radius; return [v - 79.6, 63 + n * Math.cos(a), -75 + n * Math.sin(a)]; },
  },
  // The bare drum of a rotor between its ring and its wheel, and its right face.
  RotorDrum: { radius: 33.5, from([u, v, n]) { const a = u / this.radius; return [v, n * Math.cos(a), n * Math.sin(a)]; } },
  RotorFace: { from: ([u, v, n]) => [n, v, -u] },
  up: { to: ([x, y, z]) => [x, -z, y], from: ([u, v, n]) => [u, n, -v] },
};
const frameOf = (node) => (node.startsWith('Rotor_') ? FRAMES.Rotor : FRAMES.up);

// The lines of text that are set anew. `n` is the height over the plane in mm, `fine` how sharp the line is drawn.
function newLines() {
  const lines = [], put = (group, frame, color, n, text, options, fine = 1) => lines.push({ group, frame: FRAMES[frame], color, n, fine, ...set(text, options) });
  // Lamps: the letters are clear places in the black film.
  [...'QWERTZUIOASDFGHJKPYXCVBNML'].forEach((c, i) => put('Cover', 'up', TEXT.Film_Letters, -0.07, c, { font: 'barlowBold', size: 8, at: [LAMPS[i][0], -LAMPS[i][1] - 4] }, 0.45));
  // Plugboard: one large letter over each pair of jacks.
  const rows = [['QWERTZUIO', 83.2, 24], ['ASDFGHJK', 57.2, 24], ['PYXCVBNML', 31.2, 24]];
  for (const [row, y, step] of rows) [...row].forEach((c, i) => put('Body', 'front', WHITE, 141.56, c, { size: 4.6, at: [(i - (row.length - 1) / 2) * step, y] }, 0.6));
  // Switch.
  const dial = (text, angle, size = 2.75) => put('Cover', 'up', INK, 3.33, text, { font: 'narrow', size, at: [DIAL[0], -DIAL[1]], arc: [22.8, angle], spacing: 0.03 });
  dial('hell Batterie dkl.', 1.98); dial('aus', 0.98); dial('Sammler 4V.', 0.2);
  for (const angle of [2.45, 1.57, 0.8, -0.05]) put('Cover', 'up', INK, 3.33, 'I', { font: 'narrow', size: 2.2, at: [DIAL[0], -DIAL[1]], arc: [19.1, angle] });
  // Inside.
  put('Cover_Inside', 'down', RED, 0.73, 'Nur Glühlampen mit 12 mm', { font: 'narrow', size: 5, at: [39, 25.6] }, 0.35);
  put('Cover_Inside', 'down', RED, 0.73, 'Durchmesser verwenden.', { font: 'narrow', size: 5, at: [39, 17.2] }, 0.35);
  put('Inside', 'up', RED, 83.43, 'Lampenprüfung', { font: 'narrow', size: 1.75, at: [TEST_X, -LAMP_Z[1]], arc: [7.05, 0] }, 0.6);
  put('Inside', 'up', RED, 83.43, 'Kabelprüfung', { font: 'narrow', size: 1.75, at: [-TEST_X, -LAMP_Z[1]], arc: [7.05, Math.PI] }, 0.6);
  // The plate with the number. The museum hides the number of its machine, so there is only the maker, /jla/, and the year.
  put('Body', 'up', WHITE, 90.33, 'A', { size: 3, at: [0, -126.4] });
  put('Body', 'up', WHITE, 90.33, '/jla/42', { size: 2.4, at: [0, -133] });
  // Each rotor bears its number: as dots on the drum, and on its face with the number of the machine.
  ['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'].forEach((rotor, i) => {
    for (let k = 0; k <= i; k++) {
      const dot = Array.from({ length: 24 }, (_, j) => [-6 + (k - i / 2) * 2.2 + 0.7 * Math.cos((j * Math.PI) / 12), 3 + (k - i / 2) * 1.6 + 0.7 * Math.sin((j * Math.PI) / 12)]);
      lines.push({ group: `${rotor}:marks`, frame: FRAMES.RotorDrum, engraved: true, color: INK, n: 33.54, fine: 1, contours: [dot], min: [0, 1].map((c) => Math.min(...dot.map((p) => p[c]))), max: [0, 1].map((c) => Math.max(...dot.map((p) => p[c]))) });
    }
    for (const [text, options] of [['I'.repeat(i + 1), { size: 3.6, at: [0, 10.4] }], ['A13852', { size: 2, arc: [-13, Math.PI / 2] }]]) lines.push({ group: `${rotor}:marks`, frame: FRAMES.RotorFace, engraved: true, color: WHITE, n: 13.44, fine: 0.5, ...set(text, options) });
  });
  // The instructions in the lid.
  const memo = (text, options, fine = 0.5) => put('Case_Lid', 'down', INK, -35.77, text, options, fine);
  memo('Zur Beachtung!', { font: 'jostBold', size: 5.2, at: [0, 211.4] });
  memo('Beachte die Gebrauchsanleitung für die Chiffriermaschine (H. Dv. g. 13)', { font: 'jostBold', size: 2.9, at: [0, 206.3], width: 152 });
  INSTRUCTIONS.forEach(([number, text, full], i) => {
    const y = 201.2 - i * 3.44 - (i === INSTRUCTIONS.length - 1 ? 1.2 : 0);
    if (number) memo(number, { font: 'jost', size: 2.25, at: [-83, y], align: 0 });
    memo(text, { font: 'jost', size: 2.25, at: [-78, y], align: 0, width: full === undefined ? undefined : 160 });
  });
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].forEach((c, i) => {
    memo(c, { font: 'jost', size: 2, at: [-76 + i * 6.1, 122.6] });
    memo(String(i + 1).padStart(2, '0'), { font: 'jost', size: 2, at: [-76 + i * 6.1, 118.6] });
  });
  return lines.map((l) => ({ ...l, min: [...l.min, l.n], max: [...l.max, l.n], letters: [{ contours: l.contours }] }));
}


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
      patches.push({ group: pieces[0].node.startsWith('Key_') ? 'Key_Letters' : pieces[0].group, color: pieces[0].node.startsWith('Rotor_') ? TEXT.Ink_Black : TEXT[pieces[0].material], frame, letters: run, ...boxOf(run) });
    }
  }

  const mark = drawnB();
  patches.push(...newLines());
  patches.push({ group: 'Inside', color: RED, frame: FRAMES.Drum, letters: [mark], ...boxOf([mark]) });

  // The largest scale (pixels per mm) at which everything fits.
  let scale = 60;
  const place = () => {
    for (const p of patches) { p.scale = scale * (p.fine ?? 1); p.w = Math.ceil((p.max[0] - p.min[0]) * p.scale) + 2 * SPREAD; p.h = Math.ceil((p.max[1] - p.min[1]) * p.scale) + 2 * SPREAD; }
    return packRows(patches, SHEET, PAD);
  };
  while (!place()) scale *= 0.98;

  const alpha = new Uint8Array(SHEET * SHEET);
  for (const p of patches) {
    const w = p.w * SUPER, h = p.h * SUPER, fine = new Uint8Array(w * h), k = p.scale * SUPER;
    for (const { flat, index, contours } of p.letters) {
      if (contours) { fillOutline(contours.map((line) => line.map(([u, v]) => [(u - p.min[0]) * k + SPREAD * SUPER, h - (v - p.min[1]) * k - SPREAD * SUPER])), w, h, (x, y) => { fine[y * w + x] = 1; }); continue; }
      const at = (i) => [(flat[index[i] * 3] - p.min[0]) * k + SPREAD * SUPER, h - (flat[index[i] * 3 + 1] - p.min[1]) * k - SPREAD * SUPER];
      for (let t = 0; t < index.length; t += 3) fillTriangle(...at(t), ...at(t + 1), ...at(t + 2), w, h, (x, y) => { fine[y * w + x] = 1; });
    }
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      let sum = 0;
      for (let j = 0; j < SUPER; j++) for (let i = 0; i < SUPER; i++) sum += fine[(y * SUPER + j) * w + x * SUPER + i];
      alpha[(p.y + y) * SHEET + p.x + x] = Math.round((sum / SUPER ** 2) * 255);
    }
  }

  const meshes = patches.map((p) => patchMesh(p));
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
  const fan = (points) => { const first = flat.length / 3; for (const [x, y] of points) flat.push(-y, x, 37.53); for (let i = 2; i < points.length; i++) index.push(first, first + i - 1, first + i); };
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

function patchMesh({ group, color, frame, engraved = !!frame.radius, min, max, x, y, w, h, scale }) {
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
  return { group, material: 'Enigma_Label', engraved, position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), color: Float32Array.from(colors), index: Uint32Array.from(index) };
}

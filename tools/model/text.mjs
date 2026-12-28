// Lettering that the source does not have or has wrong. Fonts: Jost, Barlow and Barlow Condensed (SIL Open Font
// License); their outlines are only drawn into the sheet of letters. The German text of the instruction plate is
// copied from photographs of the machine A13852 (Crypto Museum, 300002/085 and 300002/028).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const opentype = require('opentype.js'), woff = require('wawoff2');
const fonts = {};
for (const [name, file] of Object.entries({
  jost: 'jost/files/jost-latin-500-normal', jostBold: 'jost/files/jost-latin-700-normal',
  barlow: 'barlow/files/barlow-latin-600-normal', barlowBold: 'barlow/files/barlow-latin-700-normal',
  narrow: 'barlow-condensed/files/barlow-condensed-latin-600-normal',
})) {
  const bytes = Buffer.from(await woff.decompress(readFileSync(new URL(`node_modules/@fontsource/${file}.woff2`, import.meta.url))));
  fonts[name] = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}

// The outlines of a line of text in mm, y up. `size` is the height of a capital letter.
// align: 0 starts at x, 0.5 is centred on it. `arc` [radius, angle] bends the line round x, y, clockwise.
// `width` stretches the spaces, so that the line fills it.
export function letters(text, { font = 'barlow', size, at: [x, y] = [0, 0], align = 0.5, spacing = 0, arc, width }) {
  const face = fonts[font], capital = face.charToGlyph('H').getBoundingBox().y2, scale = size / capital;
  const glyphs = [...text].map((c) => {
    if (c !== ' ' && !face.charToGlyph(c).index) throw new Error(`${font} has no letter ${c}`);
    return { c, glyph: face.charToGlyph(c), wide: face.charToGlyph(c).advanceWidth * scale + spacing * size };
  });
  const natural = glyphs.reduce((s, g) => s + g.wide, 0) - spacing * size, spaces = glyphs.filter((g) => g.c === ' ').length;
  const extra = width && spaces ? (width - natural) / spaces : 0, long = width ?? natural;
  if (extra < -0.9 * size) throw new Error(`too long by ${(natural - width).toFixed(1)} mm: ${text}`);
  const contours = [];
  let pen = -long * align;
  for (const { c, glyph, wide } of glyphs) {
    const lines = [];
    let line;
    const here = () => line.at(-1);
    for (const m of glyph.getPath(0, 0, face.unitsPerEm).commands) {
      if (m.type === 'M') lines.push(line = [[m.x, m.y]]);
      else if (m.type === 'L') line.push([m.x, m.y]);
      else if (m.type === 'Q') { const [a, b] = here(); for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; line.push([u * u * a + 2 * u * t * m.x1 + t * t * m.x, u * u * b + 2 * u * t * m.y1 + t * t * m.y]); } }
      else if (m.type === 'C') { const [a, b] = here(); for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; line.push([u ** 3 * a + 3 * u * u * t * m.x1 + 3 * u * t * t * m.x2 + t ** 3 * m.x, u ** 3 * b + 3 * u * u * t * m.y1 + 3 * u * t * t * m.y2 + t ** 3 * m.y]); } }
    }
    const middle = pen + wide / 2;
    for (const one of lines) contours.push(one.map(([a, b]) => {
      const u = pen + a * scale, v = -b * scale;
      if (!arc) return [x + u, y + v];
      const [radius, angle] = arc, turn = angle - middle / radius, s = u - middle, r = radius + v; // each letter stays straight; below the middle with a radius under 0
      return [x + r * Math.cos(turn) + s * Math.sin(turn), y + r * Math.sin(turn) - s * Math.cos(turn)];
    }));
    pen += wide + (c === ' ' ? extra : 0);
  }
  const all = contours.flat();
  const side = (k, f) => all.reduce((s, p) => f(s, p[k]), f === Math.min ? Infinity : -Infinity);
  return { contours, min: [side(0, Math.min), side(1, Math.min)], max: [side(0, Math.max), side(1, Math.max)] };
}

// The instruction plate. A line ending with a hyphen or with ' |' fills the width.
export const INSTRUCTIONS = `1.|Zur Säuberung der Walzenkontakte alle Walzen mehrmals gegenseitig vor- und rückwärtsdrehen.
2.|Zur Säuberung der Tastenkontakte sämtliche Tasten vor Einschaltung des Stromes mehrmals kräftig her-|
|unterdrücken und hochschnellen lassen, wobei eine Taste dauernd gedrückt bleibt.
3.|Bei Einstellung der in den Fenstern sichtbaren Zeichen beachten, daß die Walzen richtig gerastet sind.
4.|Die unverwechselbaren doppelpoligen Stecker sind bis zum Anschlag in ihre Buchsenpaare einzuführen.|
|Die vordere Holzklappe ist danach zu schließen, da sonst 3 Lampen zugleich aufleuchten können.
5.|Leuchtet bei Tastendruck keine Lampe auf, so sind die Batterie, ihre Kontaktfedern, ihre Anschlüsse am|
|Umschalter und der Umschalter zu prüfen.
6.|Leuchten bei Tastendruck eine oder mehrere Lampen nicht auf, so sind die entsprechenden Lampen, die|
|Kontakte unter ihnen, die Kabel der doppelpoligen Stecker, die Steckerbuchsen einschließlich ihrer Kurz-|
|schlußbleche, die Walzenkontakte, die Arbeitskontakte unter den jeweils gedrückten Tasten und die Ruhe-|
|kontakte unter den mit ihnen korrespondierenden Tasten zu prüfen und bei etwa vorhandenen Ver-|
|schmutzungen und Oxydationen zu säubern. (Siehe auch Ziffer 2).
|Von Maschine Nr. A 4388 ab dient zur Lampenprüfung die Öffnung auf der rechten Lampenfeldseite.
|Von Maschine Nr. A 4388 ab dienen zur Kabelprüfung die äußerste linke und rechte Buchse der mittleren|
|Reihe am Steckerbrett und die Kabelprüflampe auf der linken Lampenfeldseite.
7.|Walzenachse und Walzenbuchsen sind sauber zu halten und wie alle übrigen Lagerstellen hin und|
|wieder mit harz- und säurefreiem Öl leicht einzufetten. Die festen Kontakte der Walzen sind alle|
|6—8 Wochen mit Polierpapier überzuschleifen und mit einem wenig getränkten Öllappen abzureiben.|
|Die Tastenkontakte, die Lampenkontakte und die Kurzschlußbleche sind vor Öl zu schützen.
8.|Schlüsselangaben erfolgen entweder durch Zahlen oder Buchstaben.
|Zum Umsetzen der Zahlen in Buchstaben oder umgekehrt dient nachstehende Tafel:`.split('\n').map((line) => line.split('|'));

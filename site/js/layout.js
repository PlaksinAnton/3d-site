// Where the letters are: keys, lamps and plugs have the same three rows. In metres, as in tools/model/.
const ROWS = ['QWERTZUIO', 'ASDFGHJK', 'PYXCVBNML'];
const COLUMN = 0.024; // from letter to letter
const SHIFT = [0.004, 0, -0.004]; // of each row of keys and lamps to the right
export const KEY_Z = [0.066, 0.0885, 0.111];
export const LAMP_Z = [-0.0105, 0.012, 0.0345];

export const LETTERS = ROWS.join('');
const places = new Map(ROWS.flatMap((letters, row) => [...letters].map((letter, i) => [letter, { x: SHIFT[row] + COLUMN * (i - (letters.length - 1) / 2), row }])));
export const placeOf = (letter) => places.get(letter);
export const keyPlace = (letter) => { const { x, row } = placeOf(letter); return { x, z: KEY_Z[row] }; };
export const lampPlace = (letter) => { const { x, row } = placeOf(letter); return { x, z: LAMP_Z[row] }; };

// Letters of things that lie in these rows, whatever their order: `spots` are { x, z }.
export function readRows(spots) {
  const order = spots.map((_, i) => i).sort((a, b) => (Math.abs(spots[a].z - spots[b].z) > 0.005 ? spots[a].z - spots[b].z : spots[a].x - spots[b].x));
  return order.reduce((letters, spot, i) => { letters[spot] = LETTERS[i]; return letters; }, []);
}

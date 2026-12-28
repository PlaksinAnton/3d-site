// Where the letters are: keys, lamps and plugs have the same three rows.
export const ROWS = ['QWERTZUIO', 'ASDFGHJK', 'PYXCVBNML'];
export const LETTERS = ROWS.join('');

// Middle of a letter in its row, in metres; rows and columns are the same for all three.
const places = new Map(ROWS.flatMap((row, r) => [...row].map((letter, i) => [letter, { x: 0.024 * (i - (row.length - 1) / 2), row: r }])));
export const placeOf = (letter) => places.get(letter);

// Letters of things that lie in these rows, whatever their order: `spots` are { x, z }.
export function readRows(spots) {
  const order = spots.map((_, i) => i).sort((a, b) => (Math.abs(spots[a].z - spots[b].z) > 0.005 ? spots[a].z - spots[b].z : spots[a].x - spots[b].x));
  return order.reduce((letters, spot, i) => { letters[spot] = LETTERS[i]; return letters; }, []);
}

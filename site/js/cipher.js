// The cipher of Enigma I: which rotors a key press moves and which lamp it lights. No 3D here.
// Wiring and notches: https://www.cryptomuseum.com/crypto/enigma/wiring.htm
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const index = (letter) => ABC.indexOf(letter);
const wrap = (n) => ((n % 26) + 26) % 26;

// `carry`: the letter in the window from which the next step takes the rotor to the left along.
export const WHEELS = {
  I: { wiring: 'EKMFLGDQVZNTOWYHXUSPAIBRCJ', carry: 'Q' },
  II: { wiring: 'AJDKSIRUXBLHWTMCQGZNPYFVOE', carry: 'E' },
  III: { wiring: 'BDFHJLCPRTXVZNYEIWGAKMUSQO', carry: 'V' },
  IV: { wiring: 'ESOVPZJAYQUIRHXLNFTGKDCMWB', carry: 'J' },
  V: { wiring: 'VZBRGITYUPSDNHLXAWMJQOFECK', carry: 'Z' },
};
export const REFLECTORS = { A: 'EJMZALYXVBWFCRQUONTSPIKHGD', B: 'YRUHQSLDPXNGOKMIEBFZCWVJAT' };

// Rotors and rings are given from left to right, positions as numbers: 0 is A (01) in the window.
export function createCipher({ wheels, reflector, rings = [0, 0, 0] }) {
  const parts = wheels.map((name) => {
    const { wiring, carry } = WHEELS[name];
    const there = [...wiring].map(index);
    const back = there.map((_, i) => there.indexOf(i));
    return { there, back, carry: index(carry) };
  });
  const mirror = [...REFLECTORS[reflector]].map(index);

  return {
    // Which of the three pawls find a tooth at the next key press. The right one always does, the
    // others only through the notch of the rotor to their right.
    teeth([, middle, right]) {
      return [wrap(middle) === parts[1].carry, wrap(right) === parts[2].carry, true];
    },
    // Which rotors that moves. The left pawl also takes the middle rotor along, so this one can
    // move in two presses in a row: the double step.
    steps(positions) {
      const [left, middle] = this.teeth(positions);
      return [left, left || middle, true];
    },
    // The way of the current with the rotors standing still. `plugs` are pairs such as ['AM', 'FT'].
    lamp(letter, positions, plugs = []) {
      const swap = (n) => {
        const pair = plugs.find((two) => two.includes(ABC[n]));
        return pair ? index(pair[pair[0] === ABC[n] ? 1 : 0]) : n;
      };
      const through = (n, i, way) => {
        const turned = positions[i] - rings[i];
        return wrap(parts[i][way][wrap(n + turned)] - turned);
      };
      let n = swap(index(letter));
      for (const i of [2, 1, 0]) n = through(n, i, 'there');
      n = mirror[n];
      for (const i of [0, 1, 2]) n = through(n, i, 'back');
      return ABC[swap(n)];
    },
  };
}

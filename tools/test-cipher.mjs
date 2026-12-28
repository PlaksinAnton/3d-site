// Checks the cipher against known messages: node --test tools/test-cipher.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createCipher } from '../site/js/cipher.js';

const number = (letter) => letter.charCodeAt(0) - 65;
function type(text, { start, plugs, ...machine }) {
  const cipher = createCipher(machine);
  const positions = [...start].map(number);
  const shown = [];
  const out = [...text.replaceAll(' ', '')].map((letter) => {
    cipher.steps(positions).forEach((on, i) => { if (on) positions[i] = (positions[i] + 1) % 26; });
    shown.push(positions.map((n) => String.fromCharCode(65 + n)).join(''));
    return cipher.lamp(letter, positions, plugs);
  }).join('');
  return { out, shown };
}
const PLAIN = { wheels: ['I', 'II', 'III'], reflector: 'B', start: 'AAA' };

test('five times A gives BDZGO', () => assert.equal(type('AAAAA', PLAIN).out, 'BDZGO'));

// The example of the German manual of 1930, with reflector A: https://cryptocellar.org/enigma/e-message-1930.html
test('reads the message of the 1930 manual', () => {
  const { out } = type(
    'GCDSE AHUGW TQGRK VLFGX UCALX VYMIG MMNMF DXTGN VHVRM MEVOU YFZSL RHDRR XFJWC FHUHM UNZEF RDISI KBGPM YVXUZ',
    { wheels: ['II', 'I', 'III'], reflector: 'A', rings: [23, 12, 21], start: 'ABL', plugs: ['AM', 'FI', 'NV', 'PS', 'TU', 'WZ'] },
  );
  assert.equal(out, 'FEINDLIQEINFANTERIEKOLONNEBEOBAQTETXANFANGSUEDAUSGANGBAERWALDEXENDEDREIKMOSTWAERTSNEUSTADT');
});

test('the middle rotor steps twice in a row', () => {
  assert.deepEqual(type('AAAA', { ...PLAIN, start: 'ADU' }).shown, ['ADV', 'AEW', 'BFX', 'BFY']);
});

test('typing the result gives the text back, and no letter becomes itself', () => {
  const settings = { ...PLAIN, plugs: ['AM', 'FT', 'WX', 'GO', 'KL', 'BS'], start: 'KDO' };
  const text = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(30);
  const { out } = type(text, settings);
  assert.equal(type(out, settings).out, text);
  assert.ok([...out].every((letter, i) => letter !== text[i]));
});

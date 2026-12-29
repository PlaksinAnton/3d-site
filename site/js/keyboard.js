// Pressing keys. A key goes down, the frame under all keys swings, the pawls push the rotors one
// tooth on, and only then the contact closes and a lamp lights, as in the real machine.
import * as THREE from 'three';
import { KEY_Z, LETTERS, keyPlace, placeOf, readRows } from './layout.js';
import { createLampGlow } from './lamp-glow.js';
import { keyStroke } from './stroke.js';

const STRIP_ROOT = { y: 0.038, back: 0.029 }; // the strip turns about a point behind its key, see tools/model/keyboard.mjs
const DOWN = 1 / 0.1; // full strokes per second
const UP = 1 / 0.14;
const REACH = 0.2; // the frame has to come back up to here before it can push again
const LIT = 0.6; // seconds a short tap shows its lamp
const LIT_HURRY = 0.12; // when more letters wait
const WARM = 1 / 0.05; // the filament heats and cools, per second
const COOL = 1 / 0.16;
const WAITING = 12; // letters remembered from fast typing

const smooth = (t) => t * t * (3 - 2 * t);
const strokes = new Map(); // keyStroke() searches for its angles, so each is worked out once
export function strokeAt(depth, row = 1) {
  const at = Math.round(depth * 60);
  const name = at * 3 + row;
  if (!strokes.has(name)) strokes.set(name, keyStroke(smooth(at / 60), KEY_Z[row] * 1000));
  return strokes.get(name);
}

export class Keyboard {
  // `onStart()` comes when a key begins to go down and `onPush(depth)` on its way; it returns true once the
  // rotors are over the crest. When `isThere()`, the contact closes: `encrypt(letter)` tells the lamp, `onLamp` reports both letters.
  constructor({ onStart, onPush, isThere, encrypt, onLamp }) {
    Object.assign(this, { onStart, onPush, isThere, encrypt, onLamp });
    this.depths = new Map(); // letter: 0..1, only keys that are not up
    this.waiting = [];
    this.current = null;
    this.level = 0; // of the lamp
    this.lamp = 'A';
  }

  get goingDown() { return Boolean(this.current); }

  get frame() { return Math.max(0, ...this.depths.values()); }

  // Pressed keys go down one after another. With `held` the key stays down until release().
  press(letter, held = false) {
    if (this.waiting.length < WAITING) this.waiting.push({ letter, held, pushed: false, lit: 0 });
  }

  release(letter) {
    for (const stroke of [this.current, ...this.waiting]) if (stroke && (!letter || stroke.letter === letter)) stroke.held = false;
  }

  stop() {
    this.waiting = [];
    this.current = null;
  }

  // Returns true while something changes. `moved` tells whether a key did.
  update(dt) {
    const stroke = this.current;
    if (stroke?.lit && !(stroke.held && !this.waiting.length) && stroke.lit >= (this.waiting.length ? LIT_HURRY : LIT)) this.current = null;
    if (!this.current && this.waiting.length && this.frame < REACH) {
      this.current = this.waiting.shift();
      this.onStart();
    }

    this.moved = this.depths.size > 0;
    const { current } = this;
    for (const [letter, depth] of this.depths) {
      if (letter === current?.letter) continue;
      if (depth > UP * dt) this.depths.set(letter, depth - UP * dt);
      else this.depths.delete(letter);
    }
    let on = false;
    if (current) {
      const depth = Math.min(1, (this.depths.get(current.letter) ?? 0) + DOWN * dt);
      this.moved = !current.lit; // resting at the bottom, unless another key still rises
      if (this.depths.size > 1) this.moved = true;
      this.depths.set(current.letter, depth);
      current.pushed ||= this.onPush(depth);
      if (depth === 1 && (current.lit || this.isThere())) {
        if (!current.lit) {
          this.lamp = this.encrypt(current.letter);
          this.onLamp?.(current.letter, this.lamp);
        }
        current.lit += dt;
        on = true;
      }
    }
    const goal = on ? 1 : 0;
    const glowing = this.level !== goal;
    this.level += Math.max(-COOL * dt, Math.min(WARM * dt, goal - this.level));
    return this.moved || glowing || this.waiting.length > 0 || Boolean(current && !(current.held && current.lit > LIT));
  }
}

// The letters on the keys are one flat mesh. Tells for each point which key it lies on.
function createLetters(mesh) {
  const { position } = mesh.geometry.attributes;
  const point = new THREE.Vector3();
  const plain = new Float32Array(position.count * 3); // the file packs the points in steps too coarse to move
  mesh.updateWorldMatrix(true, false);
  const points = new Map([...LETTERS].map((letter) => [letter, []]));
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).toArray(plain, i * 3);
    point.applyMatrix4(mesh.matrixWorld);
    const nearest = [...LETTERS].reduce((best, letter) => (away(letter, point) < away(best, point) ? letter : best));
    points.get(nearest).push({ at: i * 3 + 1, y: plain[i * 3 + 1] });
  }
  mesh.geometry.setAttribute('position', new THREE.BufferAttribute(plain, 3));
  const scale = mesh.getWorldScale(point).y;
  return (letter, drop) => {
    for (const { at, y } of points.get(letter)) plain[at] = y - drop / scale;
    mesh.geometry.attributes.position.needsUpdate = true;
  };
}
const away = (letter, { x, z }) => { const key = keyPlace(letter); return Math.hypot(key.x - x, key.z - z); };

// Finds the parts of a model that a key press moves. Returns set(keyboard, cover).
export function createKeys(root) {
  const copies = []; // each { mesh, turns, rest: letter -> { i, matrix } }
  for (const name of ['Key_All', 'KeyPress_All', 'KeyStrip_All']) {
    root.getObjectByName(name)?.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      const matrices = Array.from({ length: mesh.count }, (_, i) => new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16));
      const letters = readRows(matrices.map(({ elements }) => ({ x: elements[12], z: elements[14] })));
      copies.push({ mesh, turns: name === 'KeyStrip_All', rest: new Map(letters.map((letter, i) => [letter, { i, matrix: matrices[i] }])) });
    });
  }
  let writing = null;
  root.getObjectByName('Key_Letters')?.traverse((mesh) => { if (mesh.isMesh) writing = mesh; });
  const setLetter = writing && createLetters(writing);
  const glow = createLampGlow(root);
  const place = new THREE.Matrix4();
  const shift = new THREE.Matrix4();

  function setKey(letter, depth) {
    const { row } = placeOf(letter);
    const { drop, strip } = strokeAt(depth, row);
    const z = KEY_Z[row] - STRIP_ROOT.back;
    for (const { mesh, turns, rest } of copies) {
      const { i, matrix } = rest.get(letter);
      if (turns) place.makeTranslation(0, STRIP_ROOT.y, z).multiply(shift.makeRotationX(strip)).multiply(shift.makeTranslation(0, -STRIP_ROOT.y, -z));
      else place.makeTranslation(0, -drop / 1000, 0);
      mesh.setMatrixAt(i, place.multiply(matrix));
    }
    setLetter?.(letter, drop / 1000);
  }

  let lowered = [];
  return (keyboard, cover) => {
    const now = [...keyboard.depths.keys()];
    if (now.length || lowered.length) {
      for (const letter of new Set([...now, ...lowered])) setKey(letter, keyboard.depths.get(letter) ?? 0);
      for (const { mesh } of copies) mesh.instanceMatrix.needsUpdate = true;
    }
    lowered = now;
    glow(keyboard.lamp, keyboard.level, cover);
  };
}

// The frame under the keys and the pawls behind the rotors. Returns set(keyboard, teeth), where `teeth`
// tells for the left, middle and right pawl whether it found a tooth.
export function createPawls(root) {
  const frame = root.getObjectByName('Step_Frame');
  const pawls = ['Left', 'Middle', 'Right'].map((side) => root.getObjectByName(`Pawl_${side}`));
  return (keyboard, teeth) => {
    if (!frame) return;
    const stroke = strokeAt(keyboard.frame);
    frame.rotation.x = stroke.frame;
    // On the way back up a pawl slides over the teeth and moves nothing.
    pawls.forEach((pawl, i) => { pawl.rotation.x = keyboard.goingDown && teeth[i] ? stroke.pawl : stroke.slide; });
  };
}

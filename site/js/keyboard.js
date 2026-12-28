// Pressing keys. A key goes down, the frame under all keys swings, the pawls push the rotors one
// tooth on, and only at the bottom the contact closes and a lamp lights, as in the real machine.
import * as THREE from 'three';
import { LETTERS, placeOf, readRows } from './layout.js';
import { createLampGlow } from './lamp-glow.js';

const TRAVEL = [0.008, 0.0095, 0.011]; // metres a key goes down, by row: the frame under them swings on an axis behind
const DOWN = 1 / 0.1; // full strokes per second
const UP = 1 / 0.14;
const PUSH = 0.3; // part of the stroke after which the pawls push
const REACH = 0.35; // the frame has to come back up to here before it can push again
const LIT = 0.6; // seconds a short tap shows its lamp
const LIT_HURRY = 0.12; // when more letters wait
const WARM = 1 / 0.05; // the filament heats and cools, per second
const COOL = 1 / 0.16;
const WAITING = 12; // letters remembered from fast typing

export class Keyboard {
  // `onPush()` moves the rotors, `encrypt(letter)` then tells the lamp, `onLamp` reports both letters.
  constructor({ onPush, encrypt, onLamp }) {
    Object.assign(this, { onPush, encrypt, onLamp });
    this.depths = new Map(); // letter: 0..1, only keys that are not up
    this.waiting = [];
    this.current = null;
    this.level = 0; // of the lamp
    this.lamp = 'A';
  }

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
    if (!this.current && this.waiting.length && this.frame < REACH) this.current = this.waiting.shift();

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
      if (depth >= PUSH && !current.pushed) {
        current.pushed = true;
        this.onPush();
      }
      if (depth === 1) {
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

const smooth = (t) => t * t * (3 - 2 * t);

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
const KEY_Z = [0.078, 0.098, 0.118];
const away = (letter, { x, z }) => { const spot = placeOf(letter); return Math.hypot(spot.x - x, KEY_Z[spot.row] - z); };

// Finds the parts of a model that a key press moves. Returns set(keyboard, cover).
export function createKeys(root) {
  const copies = [];
  for (const name of ['Key_All', 'KeyPress_All']) {
    root.getObjectByName(name)?.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      const places = mesh.instanceMatrix.array;
      const spots = Array.from({ length: mesh.count }, (_, i) => ({ x: places[i * 16 + 12], z: places[i * 16 + 14] }));
      const letters = readRows(spots);
      copies.push({ mesh, places, heights: new Map(letters.map((letter, i) => [letter, { at: i * 16 + 13, y: places[i * 16 + 13] }])) });
    });
  }
  const writing = root.getObjectByName('Key_Letters');
  const setLetter = writing && createLetters(writing);
  const glow = createLampGlow(root);
  let lowered = [];
  return (keyboard, cover) => {
    const now = [...keyboard.depths.keys()];
    if (now.length || lowered.length) {
      for (const letter of new Set([...now, ...lowered])) {
        const drop = TRAVEL[placeOf(letter).row] * smooth(keyboard.depths.get(letter) ?? 0);
        for (const { places, heights } of copies) places[heights.get(letter).at] = heights.get(letter).y - drop;
        setLetter?.(letter, drop);
      }
      for (const { mesh } of copies) mesh.instanceMatrix.needsUpdate = true;
    }
    lowered = now;
    glow(keyboard.lamp, keyboard.level, cover);
  };
}

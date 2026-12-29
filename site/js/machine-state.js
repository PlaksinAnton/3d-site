// Opening and closing of the case. Knows node names only, so it works the same
// for any version of the model.
import { createCables } from './cables.js';
import { createCipher } from './cipher.js';
import { Keyboard, createKeys, createPawls, strokeAt } from './keyboard.js';
import { createDetent, createStay } from './linkages.js';

const DEG = Math.PI / 180;
const SPEED = { lid: 0.68, flap: 0.85, cover: 0.9, shield: 1.2, cables: 0.85 }; // full travels per second
const ROTORS = ['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'];
const ROTOR_STEP = (Math.PI * 2) / 26;
const STEP_SECONDS = 0.2; // how long a finger pushes the wheel to the next letter
// The machine on the table: rotors from left to right, number in the window at angle 0, cables as they are plugged.
const SETTING = { wheels: ['I', 'II', 'III'], reflector: 'B' };
const WINDOW = { Rotor_Left: 4, Rotor_Middle: 13, Rotor_Right: 21 };
const PLUGS = ['AM', 'FT', 'WX', 'GO', 'KL', 'BS'];
const WHEEL = { pull: 27 ** 2, drag: 27 * 1.05 }; // the wheel hangs on that finger like on a spring
const PAWLED = { pull: 40 ** 2, drag: 40 * 2 }; // a pawl hits its stop at the end, so the wheel cannot run past the letter
// Heavy things start and stop gently.
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// What nobody can see while the inner cover and its shield are shut: shapes marked by tools/model/first.mjs,
// and the rows under the lamp and key plates. The same lamps stand in the lid as spares, so their shape has no mark.
const COVERED = ['Bulb_All', 'KeyPress_All', 'KeyStrip_All'];
function findCovered(root) {
  const meshes = new Set();
  const add = (mesh) => { if (mesh.isMesh) meshes.add(mesh); };
  root.traverse((mesh) => { if (mesh.geometry?.userData.covered) add(mesh); });
  for (const name of COVERED) root.getObjectByName(name)?.traverse(add);
  return [...meshes];
}

export class MachineState {
  constructor() {
    // 0 is closed, 1 is open. For cables, 1 is plugged in.
    this.goal = { lid: 1, flap: 1, cover: 0, shield: 0 };
    this.now = { lid: 1, flap: 1, cover: 0, shield: 0, cables: 1 };
    this.rotors = Object.fromEntries(ROTORS.map((name) => [name, { angle: 0, speed: 0, push: 0, goal: 0, hang: WHEEL }]));
    this.nodes = null;
    this.teeth = [false, false, true]; // which pawls the last key press found a tooth for
    this.turning = [];
    this.onLamp = null; // called with the pressed letter and the one that lights
    const cipher = createCipher(SETTING);
    const positions = () => ROTORS.map((name) => WINDOW[name] + Math.round(this.rotors[name].goal / ROTOR_STEP));
    this.keyboard = new Keyboard({
      onStart: () => {
        this.teeth = cipher.teeth(positions());
        this.turning = cipher.steps(positions()).flatMap((on, i) => (on ? [this.rotors[ROTORS[i]]] : []));
      },
      // The pawl leads the wheel half way; from there the roller pulls it into the next notch.
      onPush: (depth) => {
        const turn = strokeAt(depth).rotor;
        const over = turn >= ROTOR_STEP;
        for (const rotor of this.turning) {
          if (over) rotor.goal += ROTOR_STEP;
          rotor.hang = PAWLED;
          rotor.push = rotor.goal + (over ? 0 : turn);
        }
        return over;
      },
      isThere: () => this.turning.every((rotor) => Math.abs(rotor.goal - rotor.angle) < ROTOR_STEP * 0.05),
      encrypt: (letter) => cipher.lamp(letter, positions(), this.goal.flap ? PLUGS : []), // with the front shut no cable is there
      onLamp: (...letters) => this.onLamp?.(...letters),
    });
  }

  // Keys can be reached only with the lid up.
  press(letter, held) {
    if (this.now.lid === 1 && this.goal.lid) this.keyboard.press(letter, held);
  }

  release(letter) { this.keyboard.release(letter); }

  // The state exists before the model does; it is applied as soon as the model arrives.
  bind(root) { this.take(this.prepare(root)); }

  take(nodes) {
    this.nodes = nodes;
    this.apply();
  }

  // Finds the moving parts of a model that is not shown yet.
  prepare(root) {
    const node = (name) => {
      const found = root.getObjectByName(name);
      if (!found) throw new Error(`Model has no node "${name}"`);
      return found;
    };
    const cables = [1, 2, 3, 4, 5, 6].map((i) => node(`Cable_${i}`));
    return {
      lid: node('Case_Lid'), flap: node('Case_Flap'), cover: node('Cover'), setCablesGone: createCables(cables),
      rotors: Object.fromEntries(ROTORS.map((name) => [name, node(name)])),
      detents: Object.fromEntries(ROTORS.map((name) => [name, createDetent(root, name.slice(6))])),
      stays: ['L', 'R'].map((side) => createStay(root, side)),
      shield: root.getObjectByName('Rotor_Shield'), // a small door on the cover, over the wheels
      covered: findCovered(root),
      setKeys: createKeys(root),
      setPawls: createPawls(root),
    };
  }

  isOpen(part) { return this.goal[part] === 1; }

  set(part, open) {
    this.goal[part] = open ? 1 : 0;
    if (part === 'cover' && open) this.goal.lid = 1; // the cover sits under the lid
    if (part === 'lid' && !open) {
      this.goal.cover = 0;
      this.keyboard.stop();
      for (const rotor of this.turning) rotor.push = Math.min(rotor.push, rotor.goal); // a wheel half way falls back
    }
    if (part === 'shield' && open) Object.assign(this.goal, { lid: 1, cover: 0 });
    if (part === 'cover' || (part === 'lid' && !open)) this.goal.shield = 0; // it folds flat first
  }

  setAll(open) {
    this.set('lid', open);
    this.set('flap', open);
  }

  // Puts lid, flap and cables there at once, without the movement.
  jumpTo(open) {
    this.goal.cover = this.goal.shield = 0;
    this.setAll(open);
    Object.assign(this.now, { lid: this.goal.lid, flap: this.goal.flap, cables: this.goal.flap, cover: 0, shield: 0 });
    this.apply();
  }

  // A real wheel: it is pushed, picks up speed, runs a little past the letter, and the
  // detent lever pulls it back into the notch.
  turnRotor(rotor, dt) {
    const rest = rotor.goal - rotor.angle;
    if (rotor.push <= rotor.goal && Math.abs(rest) < 2e-4 && Math.abs(rotor.speed) < 0.01) {
      const settled = rest === 0;
      Object.assign(rotor, { angle: rotor.goal, push: rotor.goal, speed: 0 });
      return !settled;
    }
    const steps = Math.ceil(dt * 240);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const left = Math.max(0, rotor.goal - rotor.push); // a pawl may be ahead
      rotor.push += Math.min(left, Math.max(ROTOR_STEP, left) / STEP_SECONDS * h); // several taps: faster
      rotor.speed += ((rotor.push - rotor.angle) * rotor.hang.pull - rotor.speed * rotor.hang.drag) * h;
      rotor.angle += rotor.speed * h;
    }
    return true;
  }

  // By hand.
  stepRotor(name) {
    this.rotors[name].goal += ROTOR_STEP;
    this.rotors[name].hang = WHEEL;
  }

  // Moves everything towards its goal. Returns true while something still moves.
  // `moved` tells whether this very step changed anything, the last one included.
  update(dt) {
    const { goal, now } = this;
    this.moved = false;
    const move = (part, target) => {
      const delta = target - now[part];
      if (delta) this.moved = true;
      now[part] += Math.sign(delta) * Math.min(Math.abs(delta), SPEED[part] * dt);
    };
    // Parts wait for whatever is in their way.
    if (goal.lid || (now.cover < 0.02 && now.shield < 0.02)) move('lid', goal.lid);
    if (!goal.cover || (now.lid > 0.6 && now.shield < 0.02)) move('cover', goal.cover);
    if (!goal.shield || (now.lid > 0.6 && now.cover < 0.02)) move('shield', goal.shield);
    // Opening everything: the lid goes first, the front follows.
    const lidFirst = goal.lid && now.lid < 0.25;
    if (goal.flap ? !lidFirst : now.cables === 0) move('flap', goal.flap);
    if (!goal.flap || now.flap === 1) move('cables', goal.flap);

    let turning = this.keyboard.update(dt);
    if (this.keyboard.moved) this.moved = true;
    for (const rotor of Object.values(this.rotors)) {
      if (!this.turnRotor(rotor, dt)) continue;
      turning = true;
      if (now.cover || now.shield) this.moved = true; // shut in, a wheel changes no shadow that can be seen
    }
    this.apply();
    return turning || ['lid', 'flap', 'cover', 'shield'].some((part) => now[part] !== goal[part]) || now.cables !== goal.flap;
  }

  apply() {
    const { now, nodes } = this;
    if (!nodes) return;
    nodes.lid.rotation.x = -105 * DEG * ease(now.lid);
    nodes.flap.rotation.x = 90 * DEG * ease(now.flap);
    nodes.cover.rotation.x = -100 * DEG * ease(now.cover);
    if (nodes.shield) nodes.shield.rotation.x = -100 * DEG * ease(now.shield);
    for (const place of nodes.stays) place();
    for (const mesh of nodes.covered) mesh.visible = now.cover > 0 || now.shield > 0;
    for (const name of ROTORS) {
      const { angle } = this.rotors[name];
      nodes.rotors[name].rotation.x = angle;
      nodes.detents[name](angle);
    }
    nodes.setCablesGone(1 - now.cables);
    nodes.setKeys(this.keyboard, now.cover);
    nodes.setPawls(this.keyboard, this.teeth);
  }
}

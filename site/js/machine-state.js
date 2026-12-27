// Opening and closing of the case. Knows node names only, so it works the same
// for any version of the model.
const DEG = Math.PI / 180;
const SPEED = { lid: 1.1, flap: 1.5, cover: 1.4, cables: 2.6 }; // full travels per second
const ROTORS = ['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'];
const ROTOR_STEP = (Math.PI * 2) / 26;
const ease = (t) => t * t * (3 - 2 * t);

export class MachineState {
  constructor() {
    // 0 is closed, 1 is open. For cables, 1 is plugged in.
    this.goal = { lid: 1, flap: 1, cover: 0 };
    this.now = { lid: 1, flap: 1, cover: 0, cables: 1 };
    this.rotors = Object.fromEntries(ROTORS.map((name) => [name, { angle: 0, goal: 0 }]));
    this.nodes = null;
  }

  // The state exists before the model does; it is applied as soon as the model arrives.
  bind(root) {
    const node = (name) => {
      const found = root.getObjectByName(name);
      if (!found) throw new Error(`Model has no node "${name}"`);
      return found;
    };
    const cables = [1, 2, 3, 4, 5, 6].map((i) => node(`Cable_${i}`));
    const cableMaterials = new Set();
    for (const cable of cables) {
      cable.userData.homeZ = cable.position.z;
      cable.traverse((o) => { for (const m of [o.material ?? []].flat()) cableMaterials.add(m); });
    }
    this.nodes = {
      lid: node('Case_Lid'), flap: node('Case_Flap'), cover: node('Cover'), cables, cableMaterials,
      rotors: Object.fromEntries(ROTORS.map((name) => [name, node(name)])),
    };
    this.apply();
  }

  isOpen(part) { return this.goal[part] === 1; }

  set(part, open) {
    this.goal[part] = open ? 1 : 0;
    if (part === 'cover' && open) this.goal.lid = 1; // the cover sits under the lid
    if (part === 'lid' && !open) this.goal.cover = 0;
  }

  setAll(open) {
    this.set('lid', open);
    this.set('flap', open);
  }

  stepRotor(name) { this.rotors[name].goal += ROTOR_STEP; }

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
    if (goal.lid || now.cover < 0.02) move('lid', goal.lid);
    if (!goal.cover || now.lid > 0.6) move('cover', goal.cover);
    if (goal.flap || now.cables < 0.02) move('flap', goal.flap);
    if (!goal.flap || now.flap > 0.9) move('cables', goal.flap);

    let turning = false;
    for (const rotor of Object.values(this.rotors)) {
      const delta = rotor.goal - rotor.angle;
      if (Math.abs(delta) < 1e-4) continue;
      rotor.angle += Math.abs(delta) < 0.004 ? delta : delta * Math.min(1, dt * 14);
      turning = true;
      this.moved = true;
    }
    this.apply();
    return turning || ['lid', 'flap', 'cover'].some((part) => now[part] !== goal[part]) || now.cables !== goal.flap;
  }

  apply() {
    const { now, nodes } = this;
    if (!nodes) return;
    nodes.lid.rotation.x = -105 * DEG * ease(now.lid);
    nodes.flap.rotation.x = 90 * DEG * ease(now.flap);
    nodes.cover.rotation.x = -100 * DEG * ease(now.cover);
    for (const name of ROTORS) nodes.rotors[name].rotation.x = this.rotors[name].angle;
    for (const cable of nodes.cables) {
      cable.position.z = cable.userData.homeZ + 0.06 * (1 - ease(now.cables));
      cable.visible = now.cables > 0;
    }
    for (const material of nodes.cableMaterials) {
      // Blending costs time and sorts badly, so it is on only while the cables fade.
      const fading = now.cables < 1;
      if (material.transparent !== fading) { material.transparent = fading; material.needsUpdate = true; }
      material.opacity = now.cables;
    }
  }
}

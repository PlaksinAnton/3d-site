// Opening and closing of the case. Knows node names only, so it works the same
// for the placeholder and for the real model.
const DEG = Math.PI / 180;
const SPEED = { lid: 1.1, flap: 1.5, cover: 1.4, cables: 2.6 }; // full travels per second
const ROTORS = ['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'];
const ROTOR_STEP = (Math.PI * 2) / 26;
const ease = (t) => t * t * (3 - 2 * t);

export class MachineState {
  constructor(root) {
    const node = (name) => {
      const found = root.getObjectByName(name);
      if (!found) throw new Error(`Model has no node "${name}"`);
      return found;
    };
    this.lid = node('Case_Lid');
    this.flap = node('Case_Flap');
    this.cover = node('Cover');
    this.cables = [1, 2, 3, 4, 5, 6].map((i) => node(`Cable_${i}`));
    this.cableHome = this.cables.map((cable) => cable.position.z);
    this.cableMaterials = new Set();
    for (const cable of this.cables) cable.traverse((o) => o.material && this.cableMaterials.add(o.material));
    this.rotors = Object.fromEntries(ROTORS.map((name) => [name, { node: node(name), goal: node(name).rotation.x }]));

    // 0 is closed, 1 is open. For cables, 1 is plugged in.
    this.goal = { lid: 1, flap: 1, cover: 0 };
    this.now = { lid: 1, flap: 1, cover: 0, cables: 1 };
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
  update(dt) {
    const { goal, now } = this;
    const move = (part, target) => {
      const delta = target - now[part];
      now[part] += Math.sign(delta) * Math.min(Math.abs(delta), SPEED[part] * dt);
    };
    // Parts wait for whatever is in their way.
    if (goal.lid || now.cover < 0.02) move('lid', goal.lid);
    if (!goal.cover || now.lid > 0.6) move('cover', goal.cover);
    if (goal.flap || now.cables < 0.02) move('flap', goal.flap);
    if (!goal.flap || now.flap > 0.9) move('cables', goal.flap);

    let turning = false;
    for (const rotor of Object.values(this.rotors)) {
      const delta = rotor.goal - rotor.node.rotation.x;
      if (Math.abs(delta) < 1e-4) continue;
      rotor.node.rotation.x += Math.abs(delta) < 0.004 ? delta : delta * Math.min(1, dt * 14);
      turning = true;
    }
    this.apply();
    return turning || ['lid', 'flap', 'cover'].some((part) => now[part] !== goal[part]) || now.cables !== goal.flap;
  }

  apply() {
    const { now } = this;
    this.lid.rotation.x = -105 * DEG * ease(now.lid);
    this.flap.rotation.x = 90 * DEG * ease(now.flap);
    this.cover.rotation.x = -100 * DEG * ease(now.cover);
    this.cables.forEach((cable, i) => {
      cable.position.z = this.cableHome[i] + 0.06 * (1 - ease(now.cables));
      cable.visible = now.cables > 0;
    });
    for (const material of this.cableMaterials) material.opacity = now.cables;
  }
}

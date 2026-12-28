// Look of the model's materials, by their names in the GLB.
import * as THREE from 'three';
import { addGlow } from './lamp-glow.js';
import { addWear, engrave, rimGlass, sharpenLetters } from './surface.js';

// Real refraction renders the scene twice. Thin glass looks the same as a nearly clear
// surface that only reflects (docs/3d-notes.md.md, item 11).
const GLASS = {
  Glass_Window: { color: 0xffffff, opacity: 0.06, roughness: 0.06 },
  Glass_Bulb: { color: 0xf4f1ea, opacity: 0.1, roughness: 0.08 },
  Filter_Green: { color: 0x0c3319, opacity: 0.82, roughness: 0.2 },
};

export function tuneMaterials(root) {
  const glass = new Map();
  const tuned = new Set();
  root.traverse((object) => {
    if (!object.isMesh) return;
    const { material } = object;
    const look = GLASS[material.name];
    // Lamps and jacks stand deep or flat: their shadows are not seen, only paid for.
    object.castShadow = !look && !/Label|Engraving/.test(material.name) && !/^(Bulb|Jack)/.test(object.name || object.parent.name);
    object.receiveShadow = true;
    if (look) {
      if (!glass.has(material.name)) {
        glass.set(material.name, Object.assign(new THREE.MeshStandardMaterial({
          ...look, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 2.2,
        }), { name: material.name }));
        if (material.name.startsWith('Glass_')) rimGlass(glass.get(material.name), material.name === 'Glass_Bulb' ? 0.55 : 0.3);
        if (material.name === 'Glass_Bulb') addGlow(glass.get(material.name), 'glass');
      }
      object.material = glass.get(material.name);
      object.renderOrder = 2; // over the lettering, which is transparent too
      return;
    }
    if (tuned.has(material)) return;
    tuned.add(material);
    for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = 8;
    if (material.name === 'Enigma_Label') {
      material.roughness = 0.9; // dull ink: a shine would wash out the black figures
      material.envMapIntensity = 0.4;
      sharpenLetters(material);
      addGlow(material, 'letter');
    }
    else if (material.name === 'Enigma_Engraving') engrave(material);
    else addWear(material);
  });
}

// Look of the model's materials, by their names in the GLB.
import * as THREE from 'three';

// Real refraction renders the scene twice. Thin glass looks the same as a nearly clear
// surface that only reflects (docs/3d-notes.md.md, item 11).
const GLASS = {
  Glass_Window: { color: 0xffffff, opacity: 0.12, roughness: 0.06 },
  Glass_Bulb: { color: 0xffe9c4, opacity: 0.3, roughness: 0.08 },
  Filter_Green: { color: 0x0c3319, opacity: 0.82, roughness: 0.2 },
};

export function tuneMaterials(root, { outline = false } = {}) {
  const glass = new Map();
  root.traverse((object) => {
    if (!object.isMesh) return;
    const { material } = object;
    const look = GLASS[material.name];
    object.castShadow = !outline && !look && material.name !== 'Enigma_Label';
    object.receiveShadow = !outline;
    for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = 4;
    if (outline) {
      // As bright on the edges as the real one in the same light, so the swap goes unnoticed.
      material.color.set(0x76716a);
      material.roughness = 0.6;
      material.metalness = 0;
    } else if (look) {
      if (!glass.has(material.name)) {
        glass.set(material.name, Object.assign(new THREE.MeshStandardMaterial({
          ...look, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 2.2,
        }), { name: material.name }));
      }
      object.material = glass.get(material.name);
      object.renderOrder = 2; // over the lettering, which is transparent too
    }
  });
}

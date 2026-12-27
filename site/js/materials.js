// Look of the model's materials, by their names in the GLB.
import * as THREE from 'three';

export function tuneMaterials(root, { outline = false } = {}) {
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = object.receiveShadow = !outline;
    for (const material of [object.material].flat()) if (outline) material.roughness = 1;
  });
}

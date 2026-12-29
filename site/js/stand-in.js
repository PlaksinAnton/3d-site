// The closed case as two plain boxes. It is part of the code, so it stands on the table in the
// very first frame, before any model file has arrived. Sizes are those of the real case.
import * as THREE from 'three';

export function createStandIn() {
  const material = new THREE.MeshPhysicalMaterial({ color: 0x4f4030, roughness: 0.6, specularIntensity: 0.45 });
  const group = new THREE.Group();
  const box = (width, height, depth, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  box(0.28, 0.1075, 0.34, 0, 0.05375, 0);
  box(0.28, 0.044, 0.34, 0, 0.131, 0);
  return group;
}

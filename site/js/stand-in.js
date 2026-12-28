// The closed case as two plain boxes. It is part of the code, so it stands on the table in the
// very first frame, before any model file has arrived. Sizes are those of the real case.
import * as THREE from 'three';

export function createStandIn() {
  const material = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.62 });
  const group = new THREE.Group();
  const box = (width, height, depth, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  box(0.288, 0.111, 0.35, 0, 0.0555, -0.0025);
  box(0.288, 0.042, 0.35, 0, 0.133, -0.0025);
  return group;
}

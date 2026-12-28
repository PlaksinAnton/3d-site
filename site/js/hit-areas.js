// Simple boxes that stand in for the model when something has to be hit: a tap, or the
// question whether a point is hidden. Testing every triangle would cost too much on a phone.
// Boxes are [min, max] in the local space of their node, in metres.
import * as THREE from 'three';

const AREAS = {
  Case_Lid: [[[-0.145, -0.006, 0], [0.145, 0.045, 0.347]]],
  Case_Flap: [[[-0.14, 0, -0.002], [0.14, 0.1, 0.013]]],
  Cover: [[[-0.124, -0.004, -0.003], [0.124, 0.005, 0.215]]],
  Rotor_Shield: [[[-0.072, -0.002, 0.002], [0.042, 0.014, 0.088]]],
  Rotor_Left: [[[-0.018, -0.047, -0.047], [0.018, 0.047, 0.047]]],
  Rotor_Middle: [[[-0.018, -0.047, -0.047], [0.018, 0.047, 0.047]]],
  Rotor_Right: [[[-0.018, -0.047, -0.047], [0.018, 0.047, 0.047]]],
  // Fixed parts only block the view: case walls, back wall, keyboard block, floor.
  Enigma: [
    [[-0.144, -0.004, -0.178], [-0.13, 0.108, 0.161]],
    [[0.13, -0.004, -0.178], [0.144, 0.108, 0.161]],
    [[-0.13, -0.004, -0.178], [0.13, 0.108, -0.162]],
    [[-0.13, 0.009, 0.056], [0.13, 0.096, 0.136]],
    [[-0.13, -0.004, -0.162], [0.13, 0.012, 0.161]],
  ],
};

export function createHitAreas(root) {
  const boxes = [];
  for (const [name, areas] of Object.entries(AREAS)) {
    const node = root.name === name ? root : root.getObjectByName(name);
    if (!node) continue; // the phone version of the model has no Rotor_Shield
    for (const [min, max] of areas) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(...max.map((v, i) => v - min[i])));
      box.position.set(...max.map((v, i) => (v + min[i]) / 2));
      box.visible = false; // never drawn, still found by a raycaster
      box.userData.part = name;
      node.add(box);
      boxes.push(box);
    }
  }
  const raycaster = new THREE.Raycaster();
  const direction = new THREE.Vector3();
  const nearest = () => raycaster.intersectObjects(boxes, false)[0];
  return {
    // Name of the node under a screen position in clip space (-1..1).
    at(point, camera) {
      raycaster.setFromCamera(point, camera);
      return nearest()?.object.userData.part ?? null;
    },
    // `own` is the node the position belongs to: it does not hide its own point.
    hides(position, camera, own) {
      direction.copy(position).sub(camera.position);
      const distance = direction.length();
      raycaster.set(camera.position, direction.divideScalar(distance));
      const hit = raycaster.intersectObjects(boxes, false).find(({ object }) => own === 'Enigma' || object.userData.part !== own);
      return Boolean(hit) && hit.distance < distance - 0.02;
    },
  };
}

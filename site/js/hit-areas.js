// Simple boxes that stand in for the model when something has to be hit: a tap, or the
// question whether a point is hidden. Testing every triangle would cost too much on a phone.
// Boxes are [min, max] in the local space of their node, in metres.
import * as THREE from 'three';
import { LETTERS, placeOf } from './layout.js';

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

// Top of each row of keys. The boxes nearly touch, so on a phone a finger still finds a key.
const KEYS = [[0.119, 0.078], [0.1145, 0.098], [0.11, 0.118]];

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
  for (const letter of LETTERS) {
    const { x, row } = placeOf(letter);
    const [top, z] = KEYS[row];
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.0225, 0.008, 0.0195));
    box.position.set(x, top - 0.004, z);
    box.visible = false;
    box.userData = { part: 'Key', letter };
    root.add(box);
    boxes.push(box);
  }
  const raycaster = new THREE.Raycaster();
  const direction = new THREE.Vector3();
  const nearest = () => raycaster.intersectObjects(boxes, false)[0];
  return {
    // What lies under a screen position in clip space (-1..1): { part, letter }. Letter is for keys only.
    at(point, camera) {
      raycaster.setFromCamera(point, camera);
      return nearest()?.object.userData ?? null;
    },
    // `own` is the node the position belongs to: it does not hide its own point.
    hides(position, camera, own) {
      direction.copy(position).sub(camera.position);
      const distance = direction.length();
      raycaster.set(camera.position, direction.divideScalar(distance));
      const hit = raycaster.intersectObjects(boxes, false).find(({ object }) => object.userData.part !== 'Key' && (own === 'Enigma' || object.userData.part !== own));
      return Boolean(hit) && hit.distance < distance - 0.02;
    },
  };
}

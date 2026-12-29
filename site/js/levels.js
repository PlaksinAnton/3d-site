// Lighter shapes for a distant camera. tools/model/levels.mjs writes them into the model with the
// distance, in metres, by which each may miss the full shape. A level is drawn only while that
// miss is smaller than a fraction of a pixel, so close by round things are always the full ones.
import * as THREE from 'three';

export const UNSEEN = 0.4; // of a pixel

// Ties the levels to the shapes they stand for. The scenes are those of the file: first the machine,
// then the shapes of all levels. They share their points on the graphics card.
export function readLevels([machine, ...others]) {
  const levels = new Map();
  for (const scene of others) {
    scene.traverse(({ geometry }) => {
      if (!geometry) return;
      const { levelOf, error, rough = false, shut = false } = geometry.userData;
      levels.set(levelOf, [...(levels.get(levelOf) ?? []), { error, rough, shut, geometry }]);
    });
  }
  machine.traverse((mesh) => {
    const found = levels.get(mesh.geometry?.userData.shape);
    if (found) mesh.userData.levels = found.sort((a, b) => a.geometry.index.count - b.geometry.index.count); // lightest first
  });
}

// Puts the points that the lightest level needs first, then those the next one adds, and so on. A level then
// reads one short stretch of memory; otherwise its points lie scattered among the many that only the full
// shape has. Done here because a file in this order is a twentieth larger. `rest` is awaited now and then,
// so that the picture does not stop meanwhile.
export async function orderPoints(scenes, rest) {
  const groups = []; // geometries that share points, or a part of them such as the normals
  const known = new Set();
  for (const scene of scenes) {
    scene.traverse(({ geometry }) => {
      if (!geometry?.index || known.has(geometry)) return;
      known.add(geometry);
      const group = { geometries: [geometry], attributes: new Set(Object.values(geometry.attributes)) };
      for (const other of groups.filter(({ attributes }) => [...attributes].some((one) => group.attributes.has(one)))) {
        group.geometries.push(...other.geometries);
        for (const one of other.attributes) group.attributes.add(one);
        groups.splice(groups.indexOf(other), 1);
      }
      groups.push(group);
    });
  }
  let start = performance.now();
  for (const { geometries, attributes } of groups) {
    const buffers = [...new Set([...attributes].map((one) => one.data ?? one))];
    const { count } = [...attributes][0];
    if (geometries.length < 2 || buffers.some((buffer) => buffer.count !== count)) continue;
    const indices = [...new Set(geometries.map(({ index }) => index))].sort((a, b) => a.count - b.count);
    const place = new Uint32Array(count); // 0: not needed yet
    let next = 0;
    for (const { array } of indices) for (const point of array) if (!place[point]) place[point] = ++next;
    for (let i = 0; i < count; i++) if (!place[i]) place[i] = ++next;
    for (const { array } of indices) for (let i = 0; i < array.length; i++) array[i] = place[array[i]] - 1;
    for (const { array } of buffers) {
      const width = array.length / count;
      const old = array.slice();
      for (let i = 0; i < count; i++) {
        const to = (place[i] - 1) * width;
        for (let k = 0; k < width; k++) array[to + k] = old[i * width + k];
      }
    }
    if (performance.now() - start < 6) continue;
    await rest();
    start = performance.now();
  }
}

// What lies on the outside is drawn first, then the graphics card skips everything hidden behind it.
// Whatever has no number, the table and the room, comes last.
const OUTSIDE = [[/^(Cover|Key)$/, -3], [/^(Body|Case)/, -2], [/./, -1]];

export function orderParts(root) {
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.transparent) return;
    let part = mesh;
    while (part.parent && part.parent !== root && !/^(Cover|Key|Body|Case)/.test(part.name)) part = part.parent;
    mesh.renderOrder = OUTSIDE.find(([name]) => name.test(part.name.replace(/_\d+$/, '')))[1];
  });
}

export function createLevels(root) {
  const parts = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.userData.levels) return;
    const { geometry: full } = mesh;
    if (mesh.isInstancedMesh) mesh.computeBoundingSphere(); // around all copies
    else full.computeBoundingSphere();
    parts.push({ mesh, full, levels: mesh.userData.levels, sphere: mesh.boundingSphere ?? full.boundingSphere });
  });
  const place = new THREE.Sphere();

  return {
    // `pixels` is the height of the picture. Null draws everything in full. `miss` is how much of a pixel
    // a shape may be off; more than UNSEEN allows the rough levels. `shut`: nobody sees under the inner cover.
    choose(camera, pixels, { miss = UNSEEN, shut = false } = {}) {
      const spread = pixels && (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / pixels; // metres per pixel, one metre away
      for (const { mesh, full, levels, sphere } of parts) {
        mesh.geometry = full;
        if (!pixels) continue;
        place.copy(sphere).applyMatrix4(mesh.matrixWorld);
        const distance = Math.max(camera.near, place.center.distanceTo(camera.position) - place.radius);
        mesh.geometry = levels.find((level) => level.error < miss * spread * distance && (!level.rough || miss > UNSEEN) && (!level.shut || shut))?.geometry ?? full;
      }
    },
  };
}

// Works out light only for what is seen. The machine is drawn twice: first nothing but how far away each
// surface is, then the real picture, where the graphics card drops every pixel that lies behind that. The
// price is that all shapes are put in place twice, so it pays where many surfaces lie behind one another.
import * as THREE from 'three';

const SOLID = 1; // the layer of the parts that take part in the first drawing

export function createNearestFirst(renderer, scene) {
  // A hair farther away than the surface itself, so that rounding never drops what should be seen.
  const distance = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

  return {
    // Cables bend and dissolve in their own shaders, glass hides nothing.
    mark(root) {
      root.traverse((mesh) => {
        if (mesh.isMesh && !mesh.material.transparent && !/^Cable/.test(mesh.name || mesh.parent.name)) mesh.layers.enable(SOLID);
      });
      // With other lights in the two drawings three.js would look up every shader again in each of them.
      scene.traverse((object) => { if (object.isLight) object.layers.enable(SOLID); });
    },
    async prepare(camera) {
      const shapes = new THREE.Scene();
      const point = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      const copies = new THREE.InstancedMesh(point, distance, 1);
      shapes.add(new THREE.Mesh(point, distance), copies);
      await renderer.compileAsync(shapes, camera);
    },
    draw(camera) {
      const { shadowMap } = renderer;
      const { mask } = camera.layers;
      const shadows = shadowMap.needsUpdate;
      shadowMap.needsUpdate = false; // they need all parts, so they are left to the second drawing
      camera.layers.set(SOLID);
      scene.overrideMaterial = distance;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      camera.layers.mask = mask;
      shadowMap.needsUpdate = shadows;
      renderer.autoClearDepth = false;
      renderer.render(scene, camera);
      renderer.autoClearDepth = true;
    },
  };
}

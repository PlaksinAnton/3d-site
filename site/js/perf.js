// Local performance test for comparing the site before and after optimisation.
// before/ has its own, older copy. Nothing is sent anywhere.
import { MeshBasicMaterial } from 'three';

const SECONDS = 6; // of turning, in short swipes as with a finger

// `watch` is the one from quality.js. It may first find the quality that suits the device.
export async function measure(viewer, watch) {
  if (watch) {
    watch.pause(false);
    await viewer.spinOnce(SECONDS, { swipes: true });
    watch.pause(true);
  }
  const gaps = []; // between the pictures of one swipe
  let last = 0; // 0 at rest
  const collect = (time, busy) => {
    if (busy && last) gaps.push(time - last);
    last = busy ? time : 0;
  };
  const timer = timeGraphics(viewer.renderer);
  viewer.frameListeners.add(collect);
  await viewer.spinOnce(SECONDS, { swipes: true });
  viewer.frameListeners.delete(collect);
  const graphics = await timer.stop();

  gaps.sort((a, b) => b - a);
  const slowest = gaps.slice(0, Math.max(1, Math.round(gaps.length / 100)));
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const { calls, triangles, textureBytes, fileBytes, readyAfter } = counters(viewer);
  const { width, height } = viewer.renderer.domElement;
  const limits = await findLimit(viewer, Math.min(20, Math.max(3, Math.round(300 / mean(gaps)))));
  const megabytes = (bytes) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 2 : 0)} MB`;
  return [
    ['Average frame rate', `${Math.round(1000 / mean(gaps))} fps`],
    ['Slowest 1% of frames', `${Math.round(1000 / mean(slowest))} fps`],
    ...(watch ? [['Savings in movement', watch.level() ? `${watch.level()} of ${watch.steps}` : 'none needed']] : []),
    ...limits,
    // The work, and with it the heat, is roughly the time per frame times the frame rate.
    ...(graphics ? [['Graphics card busy', `${Math.round(graphics * (1000 / mean(gaps)) / 10)}%`]] : []),
    ['Draw calls', calls.toLocaleString('en')],
    ['Triangles', triangles.toLocaleString('en')],
    ['Texture memory', megabytes(textureBytes)],
    ['Files loaded', fileBytes ? megabytes(fileBytes) : 'not reported'],
    ['Model ready after', readyAfter ? `${(readyAfter / 1000).toFixed(1)} s` : 'not reported'],
    ...[['Of it: downloaded by', 'first-downloaded'], ['Full detail after', 'model-full']]
      .map(([label, mark]) => [label, performance.getEntriesByName(mark)[0]?.startTime])
      .filter(([, time]) => time)
      .map(([label, time]) => [label, `${(time / 1000).toFixed(1)} s`]),
    ['Canvas', `${width} × ${height}`],
  ];
}

// What makes one picture expensive? Draws it with one kind of work left out at a time, as in movement.
// The first and the last row are the same picture: if they differ, the phone changed its pace meanwhile.
async function findLimit(viewer, pictures) {
  const usual = viewer.easing();
  const scene = sceneOf(viewer);
  const machine = scene.getObjectByName('Enigma');
  const meshes = [];
  const lights = [];
  scene.traverse((object) => {
    if (object.isMesh) meshes.push(object);
    if (object.isLight) lights.push(object);
  });
  const materials = [...new Set(meshes.map(({ material }) => material))].filter((material) => material.isMeshStandardMaterial);
  const rows = [];
  // `change` returns what puts everything back.
  const cost = async (name, change = () => () => {}) => {
    const undo = change();
    await viewer.prepare(); // the programs without that work
    await new Promise(requestAnimationFrame);
    rows.push([name, `${viewer.costOfFrame(pictures).toFixed(1)} ms`]);
    undo();
  };
  const swap = (objects, key, value) => () => {
    const old = objects.map((object) => object[key]);
    const set = (values) => objects.forEach((object, i) => {
      object[key] = values[i];
      if (object.isMaterial) object.needsUpdate = true;
    });
    set(objects.map((object, i) => (typeof value === 'function' ? value(object, old[i]) : value)));
    return () => set(old);
  };
  const easing = (change) => () => {
    viewer.setQuality({ easing: { ...usual, ...change } });
    return () => viewer.setQuality({ easing: usual });
  };
  // Pictures seen at a slant are read in up to eight places for each pixel.
  const slant = (level) => {
    const { renderer } = viewer;
    const gl = renderer.getContext();
    const extension = gl.getExtension('EXT_texture_filter_anisotropic');
    if (!extension) return;
    for (const map of new Set(materials.flatMap((material) => [material.map, material.normalMap, material.roughnessMap, material.aoMap]))) {
      const picture = map && renderer.properties.get(map).__webglTexture;
      if (!picture) continue;
      renderer.state.bindTexture(gl.TEXTURE_2D, picture);
      gl.texParameterf(gl.TEXTURE_2D, extension.TEXTURE_MAX_ANISOTROPY_EXT, level ?? map.anisotropy);
    }
  };

  viewer.costOfFrame(pictures * 3); // the graphics card needs a moment to reach its full pace
  await cost('One picture takes');
  await cost('· at half the density', easing({ density: usual.density / 2, miss: usual.miss / 2 })); // the same shapes
  await cost('· with rougher shapes', easing({ miss: 20 }));
  await cost('· without shadows', swap(meshes, 'receiveShadow', false));
  await cost('· without the lights behind', swap(lights.filter((light) => light.isDirectionalLight), 'visible', false));
  await cost('· without the lamp as well', swap(lights, 'visible', false));
  await cost('· without reflections', swap([scene], 'environment', null));
  await cost('· without fine relief', swap(materials, 'normalMap', null));
  await cost('· with simpler textures', () => { slant(1); return slant; });
  await cost('· machine without any light', () => {
    const lit = [];
    machine.traverse((mesh) => { if (mesh.isMesh && !mesh.material.transparent) lit.push(mesh); });
    const undo = swap(lit, 'material', (mesh, { map, color }) => new MeshBasicMaterial({ map, color }))();
    const plain = lit.map(({ material }) => material);
    return () => { undo(); plain.forEach((material) => material.dispose()); };
  });
  await cost('One picture once more');
  return rows;
}

// Asks the graphics card how long it worked on each picture. Not every browser tells.
function timeGraphics(renderer) {
  const gl = renderer.getContext();
  const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!extension) return { stop: async () => 0 };
  const draw = renderer.render;
  const queries = [];
  renderer.render = (...scene) => {
    const query = gl.createQuery();
    gl.beginQuery(extension.TIME_ELAPSED_EXT, query);
    draw.apply(renderer, scene);
    gl.endQuery(extension.TIME_ELAPSED_EXT);
    queries.push(query);
  };
  return {
    async stop() {
      renderer.render = draw;
      await new Promise((resolve) => { setTimeout(resolve, 500); }); // the last answers come late
      const valid = !gl.getParameter(extension.GPU_DISJOINT_EXT);
      const times = queries.filter((query) => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)).map((query) => gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b);
      queries.forEach((query) => gl.deleteQuery(query));
      return valid && times.length ? times[times.length >> 1] : 0;
    },
  };
}

function sceneOf(viewer) {
  let scene = viewer.machine.nodes.lid;
  while (scene.parent) scene = scene.parent;
  return scene;
}

// Numbers that do not depend on the speed of the device. Calls and triangles are those of the
// last frame, with the shadow pass.
export function counters(viewer) {
  const { calls, triangles } = viewer.renderer.info.render;
  const fileBytes = [performance.getEntriesByType('navigation')[0], ...performance.getEntriesByType('resource')]
    .reduce((sum, entry) => sum + (entry?.encodedBodySize || 0), 0);
  return {
    calls,
    triangles,
    fileBytes,
    textureBytes: textureBytes(sceneOf(viewer)),
    readyAfter: performance.getEntriesByName('model-ready')[0]?.startTime,
  };
}

// Calculated, because browsers do not report video memory. Render targets are left out.
function textureBytes(scene) {
  const sources = new Map();
  scene.traverse(({ material }) => {
    for (const one of [material].flat()) {
      for (const value of Object.values(one ?? {})) if (value?.isTexture) sources.set(value.source, value);
    }
  });
  let bytes = 0;
  for (const { image, mipmaps, isCompressedTexture, generateMipmaps } of sources.values()) {
    if (isCompressedTexture) bytes += mipmaps.reduce((sum, { data }) => sum + data.byteLength, 0);
    else bytes += image.width * image.height * 4 * (generateMipmaps ? 4 / 3 : 1);
  }
  return bytes;
}

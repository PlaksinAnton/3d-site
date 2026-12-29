// Local performance test for comparing the site before and after optimisation.
// before/ has its own, older copy. Nothing is sent anywhere.
import { MeshBasicMaterial } from 'three';
import { formerEasing } from './quality.js';

const SECONDS = 6; // of turning, in short swipes as with a finger

// `watch` is the one from quality.js, if there is one. It may first find the quality that suits the device.
export async function measure(viewer, watch) {
  watch?.pause(false);
  await viewer.spinOnce(SECONDS / 2, { swipes: true }); // the graphics card needs a while to reach its full pace
  watch?.pause(true);
  const timer = timeGraphics(viewer.renderer);
  const { mean, rate, slowest } = await turn(viewer, SECONDS);
  const graphics = await timer.stop(viewer.nearestFirst() ? 2 : 1); // drawings for one picture
  const { calls, triangles, textureBytes, fileBytes, readyAfter } = counters(viewer);
  const { width, height } = viewer.renderer.domElement;

  const pictures = Math.min(20, Math.max(3, Math.round(300 / mean)));
  const limits = await findLimit(viewer, pictures);

  // The same turn with less density and lighter shapes, as it was before 29 December 2026.
  const usual = viewer.easing();
  viewer.setQuality({ easing: formerEasing(viewer.costOfFrame(pictures)) });
  const former = [(await turn(viewer, SECONDS / 2)).rate, viewer.costOfFrame(pictures)];
  viewer.setQuality({ easing: usual });

  const open = await turn(viewer, SECONDS / 2, true);
  viewer.stillRotors();
  const close = await findLimit(viewer, pictures, true);
  viewer.lowerCover();

  const megabytes = (bytes) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 2 : 0)} MB`;
  const fps = (value) => `${Math.round(value)} fps`;
  return [
    ['Average frame rate', fps(rate)],
    ['Slowest 1% of frames', fps(slowest)],
    ...limits,
    ['Less sharp in movement, as before', fps(former[0])],
    ['· one picture', `${former[1].toFixed(1)} ms`],
    ['Light only where it is seen', viewer.nearestFirst() ? 'yes, faster here' : 'no, slower here'],
    ['Inner cover open', fps(open.rate)],
    ['· slowest 1% of frames', fps(open.slowest)],
    ...close,
    // The work, and with it the heat, is roughly the time per frame times the frame rate.
    ...(graphics ? [['Graphics card busy', `${Math.round((graphics * rate) / 10)}%`]] : []),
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

// Turns the machine and times the pictures within the swipes.
async function turn(viewer, seconds, cover = false) {
  const gaps = [];
  let last = 0; // 0 at rest
  const collect = (time, busy) => {
    if (busy && last) gaps.push(time - last);
    last = busy ? time : 0;
  };
  viewer.frameListeners.add(collect);
  await viewer.spinOnce(seconds, { swipes: true, cover });
  viewer.frameListeners.delete(collect);
  gaps.sort((a, b) => b - a);
  const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const mean = average(gaps);
  return { mean, rate: 1000 / mean, slowest: 1000 / average(gaps.slice(0, Math.max(1, Math.round(gaps.length / 100)))) };
}

// What makes one picture expensive? Draws it with one kind of work left out at a time, as in movement.
// The first and the last row are the same picture: if they differ, the phone changed its pace meanwhile.
// `close`: only the few rows for the view of the rotors.
async function findLimit(viewer, pictures, close = false) {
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
  const hide = (objects) => swap(objects, 'visible', false);
  const solid = [];
  machine.traverse((mesh) => { if (mesh.isMesh && !mesh.material.transparent) solid.push(mesh); });
  // The way of drawing this device did not choose, see nearest.js.
  const chosen = viewer.nearestFirst();
  const otherWay = [chosen ? '· light for hidden surfaces too' : '· light only where it is seen', () => {
    viewer.setQuality({ nearestFirst: !chosen });
    return () => viewer.setQuality({ nearestFirst: chosen });
  }];
  // Every point is moved to its place, but hardly a pixel is painted.
  const shapesOnly = () => {
    viewer.renderer.setScissor(0, 0, 1, 1);
    viewer.renderer.setScissorTest(true);
    return () => viewer.renderer.setScissorTest(false);
  };
  const withoutLight = () => {
    const lit = solid.filter((mesh) => mesh.visible);
    const undo = swap(lit, 'material', (mesh, { map, color }) => new MeshBasicMaterial({ map, color }))();
    const plain = lit.map(({ material }) => material);
    return () => { undo(); plain.forEach((material) => material.dispose()); };
  };

  viewer.costOfFrame(pictures * 3); // the graphics card needs a moment to reach its full pace
  if (close) {
    await cost('Close to the rotors, one picture');
    await cost(...otherWay);
    await cost('· machine without any light', withoutLight);
    return rows;
  }
  await cost('One picture takes');
  await cost('· at half the density', easing({ density: viewer.renderer.getPixelRatio() / 2, miss: usual.miss / 2 })); // the same shapes
  await cost('· with lighter shapes', easing({ miss: 20 }));
  await cost(...otherWay);
  await cost('· without shadows', swap(meshes, 'receiveShadow', false));
  await cost('· without the second light', hide(lights.filter((light) => light.isDirectionalLight)));
  await cost('· without the lamp as well', hide(lights));
  await cost('· without reflections', swap([scene], 'environment', null));
  await cost('· without fine relief', swap(materials, 'normalMap', null));
  await cost('· machine without any light', withoutLight);
  await cost('· shapes only, no pixels', shapesOnly);
  await cost('· nothing at all', hide(meshes));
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
    async stop(drawings) {
      renderer.render = draw;
      await new Promise((resolve) => { setTimeout(resolve, 500); }); // the last answers come late
      const valid = !gl.getParameter(extension.GPU_DISJOINT_EXT);
      const times = queries.filter((query) => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)).map((query) => gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      queries.forEach((query) => gl.deleteQuery(query));
      return valid && times.length ? (times.reduce((sum, time) => sum + time, 0) / times.length) * drawings : 0;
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

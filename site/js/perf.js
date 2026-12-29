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
  const limits = findLimit(viewer, Math.min(20, Math.max(3, Math.round(300 / mean(gaps)))));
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

// What makes one picture expensive? Draws it with less of one kind of work at a time and waits for the
// graphics card each time. The last two show what light painted into the textures would bring at most.
function findLimit(viewer, pictures) {
  const usual = viewer.easing();
  const scene = sceneOf(viewer);
  const [table, machine] = ['Table', 'Enigma'].map((name) => scene.getObjectByName(name));
  const rows = [];
  const cost = (name, easing = {}) => {
    viewer.setQuality({ easing: { density: 2, miss: 0.4, ...easing } });
    rows.push([name, `${viewer.costOfFrame(pictures).toFixed(1)} ms`]);
  };
  // The same picture on the same shape, without light, shadow and reflections.
  const unlit = (root, name) => {
    const old = new Map();
    root.traverse((mesh) => {
      if (!mesh.isMesh || mesh.material.transparent) return;
      const { map, color } = mesh.material;
      old.set(mesh, mesh.material);
      mesh.material = new MeshBasicMaterial({ map, color });
    });
    cost(name);
    for (const [mesh, material] of old) {
      mesh.material.dispose();
      mesh.material = material;
    }
  };
  cost('One picture takes');
  cost('· at half the density', { density: 1, miss: 0.2 }); // the same shapes
  cost('· with rougher shapes', { miss: 0.8 });
  table.visible = false;
  cost('· without the table');
  table.visible = true;
  unlit(table, '· light baked on the table');
  unlit(machine, '· light baked on the machine');
  viewer.setQuality({ easing: usual });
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

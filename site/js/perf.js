// Local performance test for comparing the site before and after optimisation.
// The same file runs in before/ and in site/. Nothing is sent anywhere.
const SECONDS = 6;

// `watch` is the one from quality.js. It may first find the quality that suits the device.
export async function measure(viewer, watch) {
  if (watch) {
    watch.pause(false);
    await viewer.spinOnce(SECONDS);
    watch.pause(true);
  }
  const times = [];
  const collect = (time) => times.push(time);
  const timer = timeGraphics(viewer.renderer);
  viewer.frameListeners.add(collect);
  await viewer.spinOnce(SECONDS);
  viewer.frameListeners.delete(collect);
  const graphics = await timer.stop();

  const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => b - a);
  const slowest = gaps.slice(0, Math.max(1, Math.round(gaps.length / 100)));
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const { calls, triangles, textureBytes, fileBytes, readyAfter } = counters(viewer);
  const { width, height } = viewer.renderer.domElement;
  const limits = 1000 / mean(gaps) < 40 ? await findLimit(viewer) : [];
  const megabytes = (bytes) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 2 : 0)} MB`;
  return [
    ['Average frame rate', `${Math.round(1000 / mean(gaps))} fps`],
    ['Slowest 1% of frames', `${Math.round(1000 / mean(slowest))} fps`],
    ...(watch ? [['Savings in movement', watch.level() ? `${watch.level()} of ${watch.steps}` : 'none needed']] : []),
    ...limits,
    // The work, and with it the heat, is roughly the time per frame times the frame rate.
    ['Graphics card per frame', graphics ? `${graphics.toFixed(1)} ms` : 'not reported'],
    ['Graphics card busy', graphics ? `${Math.round(graphics * (1000 / mean(gaps)) / 10)}%` : 'not reported'],
    ['Draw calls', calls.toLocaleString('en')],
    ['Triangles', triangles.toLocaleString('en')],
    ['Texture memory', megabytes(textureBytes)],
    ['Files loaded', fileBytes ? megabytes(fileBytes) : 'not reported'],
    ['Model ready after', readyAfter ? `${(readyAfter / 1000).toFixed(1)} s` : 'not reported'],
    ...[['Of it: downloaded by', 'first-downloaded'], ['Of it: unpacked by', 'first-unpacked'], ['Full detail after', 'model-full']]
      .map(([label, mark]) => [label, performance.getEntriesByName(mark)[0]?.startTime])
      .filter(([, time]) => time)
      .map(([label, time]) => [label, `${(time / 1000).toFixed(1)} s`]),
    ['Canvas', `${width} × ${height}`],
  ];
}

// On a slow device: which kind of work holds it up? Turns with less of one kind at a time.
async function findLimit(viewer) {
  const usual = viewer.easing();
  const rate = async (change) => {
    viewer.setQuality({ easing: { ...usual, ...change } });
    const times = [];
    const collect = (time) => times.push(time);
    viewer.frameListeners.add(collect);
    await viewer.spinOnce(2);
    viewer.frameListeners.delete(collect);
    return `${Math.round((1000 * (times.length - 1)) / (times.at(-1) - times[0]))} fps`;
  };
  const rows = [
    ['With a quarter of the pixels', await rate({ density: usual.density / 2, miss: usual.miss / 2 })], // the same shapes
    ['With the roughest shapes', await rate({ miss: 20 })],
  ];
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

// Numbers that do not depend on the speed of the device. Calls and triangles are those of the
// last frame, with the shadow pass.
export function counters(viewer) {
  const { calls, triangles } = viewer.renderer.info.render;
  const fileBytes = [performance.getEntriesByType('navigation')[0], ...performance.getEntriesByType('resource')]
    .reduce((sum, entry) => sum + (entry?.encodedBodySize || 0), 0);
  let scene = viewer.machine.nodes?.lid ?? viewer.machine.lid; // the second form is for before/
  while (scene.parent) scene = scene.parent;
  return {
    calls,
    triangles,
    fileBytes,
    textureBytes: textureBytes(scene),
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

// Local performance test for comparing the site before and after optimisation.
// The same file runs in before/ and in site/. Nothing is sent anywhere.
const SECONDS = 6;

export async function measure(viewer) {
  const times = [];
  const collect = (time) => times.push(time);
  viewer.frameListeners.add(collect);
  await viewer.spinOnce(SECONDS);
  viewer.frameListeners.delete(collect);

  const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => b - a);
  const slowest = gaps.slice(0, Math.max(1, Math.round(gaps.length / 100)));
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const { calls, triangles, textureBytes, fileBytes, readyAfter } = counters(viewer);
  const { width, height } = viewer.renderer.domElement;
  const megabytes = (bytes) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 2 : 0)} MB`;
  return [
    ['Average frame rate', `${Math.round(1000 / mean(gaps))} fps`],
    ['Slowest 1% of frames', `${Math.round(1000 / mean(slowest))} fps`],
    ['Draw calls', calls.toLocaleString('en')],
    ['Triangles', triangles.toLocaleString('en')],
    ['Texture memory', megabytes(textureBytes)],
    ['Files loaded', fileBytes ? megabytes(fileBytes) : 'not reported'],
    ['Model ready after', readyAfter ? `${(readyAfter / 1000).toFixed(1)} s` : 'not reported'],
    ['Canvas', `${width} × ${height}`],
  ];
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

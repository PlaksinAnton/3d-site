// Local performance test for comparing the site before and after optimisation.
// Nothing is sent anywhere.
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
  const { calls, triangles } = viewer.renderer.info.render;
  const bytes = [performance.getEntriesByType('navigation')[0], ...performance.getEntriesByType('resource')]
    .reduce((sum, entry) => sum + (entry?.encodedBodySize || 0), 0);
  const { width, height } = viewer.renderer.domElement;
  return [
    ['Average frame rate', `${Math.round(1000 / mean(gaps))} fps`],
    ['Slowest 1% of frames', `${Math.round(1000 / mean(slowest))} fps`],
    ['Draw calls', calls.toLocaleString('en')],
    ['Triangles', triangles.toLocaleString('en')],
    ['Files loaded', bytes ? `${(bytes / 1e6).toFixed(2)} MB` : 'not reported'],
    ['Canvas', `${width} × ${height}`],
  ];
}

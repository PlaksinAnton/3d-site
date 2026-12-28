// Picks the starting quality for the device and lowers it if the picture stays slow.

// For checks: ?tier=mobile, ?density=1. ?max draws every frame with the full shapes in full density, to compare looks.
const asked = new URLSearchParams(location.search);

// Antony, 28 December 2026: phones get the same files and the same look as computers. Work is saved only
// where it cannot be seen (viewer.js, levels.js). Set this to false to give phones lighter files and to
// lower the quality on slow devices.
export const FULL_QUALITY = !asked.has('tier');
export const fullQuality = () => ({ tier: 'desktop', pixelRatio: Math.min(Number(asked.get('density')) || window.devicePixelRatio || 1, 3), shadows: 'high', effects: true, saving: !asked.has('max') });

export function pickQuality() {
  // A finger as the main pointer means a phone or a tablet, whatever the browser calls itself.
  const handheld = matchMedia('(pointer: coarse)').matches;
  const small = (navigator.deviceMemory ?? 8) <= 4 || navigator.connection?.saveData === true;
  const tier = ['mobile', 'desktop'].includes(asked.get('tier')) ? asked.get('tier') : handheld || small ? 'mobile' : 'desktop';
  return {
    tier,
    pixelRatio: Math.min(Number(asked.get('density')) || window.devicePixelRatio || 1, 2),
    shadows: tier === 'mobile' ? 'low' : 'high',
    effects: true,
  };
}

const SLOW = 40; // frames per second; below this, for two windows in a row, quality goes down
const WINDOW = 2000; // ms of movement judged at a time
const PAUSE = 250; // ms; a longer gap is a pause in drawing, not a slow frame
const USEFUL = 1.1; // a full set of cuts must bring at least this much speed

// Pixels first, then shadows, then effects.
export function qualitySteps({ pixelRatio, shadows, effects }) {
  const steps = [];
  for (const lower of [1.5, 1.15]) if (lower < pixelRatio) steps.push({ pixelRatio: lower });
  if (shadows === 'high') steps.push({ shadows: 'low' });
  if (shadows !== 'off') steps.push({ shadows: 'off' });
  if (effects) steps.push({ effects: false });
  return steps;
}

// Frames are only drawn while something moves, so listening to them measures movement only.
export function watchQuality(viewer, start) {
  const steps = qualitySteps(start);
  const quality = { ...start };
  let paused = false;
  let last = 0;
  let spent = 0;
  let frames = 0;
  let slowWindows = 0;
  let firstRate = 0;

  const restart = () => { last = spent = frames = slowWindows = 0; };
  // Resizing the canvas clears it, so this must not happen between drawing and showing a frame.
  const apply = (change) => {
    Object.assign(quality, change);
    restart();
    setTimeout(() => viewer.setQuality(change));
  };

  const listen = (time) => {
    if (paused) return;
    const gap = time - last;
    const first = !last;
    last = time;
    if (first || gap > PAUSE) return;
    spent += gap;
    frames += 1;
    if (spent < WINDOW) return;
    const rate = (frames * 1000) / spent;
    spent = frames = 0;
    slowWindows = rate < SLOW ? slowWindows + 1 : 0;
    if (slowWindows < 2) return;
    firstRate ||= rate;
    if (steps.length) apply(steps.shift());
    else {
      viewer.frameListeners.delete(listen);
      // Nothing helped: the limit is elsewhere, for example a phone in power saving mode. Keep the better picture.
      if (rate < firstRate * USEFUL) apply({ pixelRatio: start.pixelRatio, shadows: start.shadows, effects: start.effects });
    }
  };
  viewer.frameListeners.add(listen);

  return {
    quality,
    // During the intro and the performance test nothing is judged.
    pause(on) { paused = on; restart(); },
  };
}

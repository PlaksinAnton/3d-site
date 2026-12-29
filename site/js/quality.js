// Picks the starting quality for the device and lowers it if the picture stays slow.

// For checks: ?tier=mobile, ?density=1. ?max draws every frame with the full shapes in full density, to compare looks.
const asked = new URLSearchParams(location.search);

// Antony, 28 December 2026: phones get the same files and the same look as computers. Work is saved
// only where it cannot be seen (viewer.js, levels.js, nearest.js).
// Set this to false to give phones lighter files.
export const FULL_QUALITY = !asked.has('tier');
export const fullQuality = () => ({ tier: 'desktop', pixelRatio: Math.min(Number(asked.get('density')) || window.devicePixelRatio || 1, 3), shadows: 'high', effects: true, saving: !asked.has('max') });

// Antony, 29 December 2026: the picture must not change between rest and movement, on any phone. ?eased brings
// back what was there before, less density and lighter shapes in movement, to feel the difference on a device.
export const SAME_IN_MOVEMENT = !asked.has('eased');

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
const VERY_SLOW = 22; // then two steps at once. While files are still arriving only this counts
const WINDOW = 1000; // ms of movement judged at a time
const PAUSE = 1000; // ms; a longer gap is a pause in drawing, not a slow frame
const USEFUL = 1.1; // a full set of cuts must bring at least this much speed

export const EASING = { density: 2, miss: 0.4 }; // the start on every device

// Only with ?eased. Only movement gets cheaper: how many pixels its shapes may be off (levels.js), no dust drifting
// afterwards, and a little density. At rest the picture stays as sharp as ever. Density stops at 1.5:
// below that the movement was a blur (Antony, 29 December 2026). Shadows are not cut, because turning
// the camera does not draw them anew.
export function qualitySteps() {
  return [
    { easing: { density: 2, miss: 0.8, still: true } },
    { easing: { density: 1.5, miss: 1, still: true } },
  ];
}

// Steps for a device that needs this many ms to draw one picture, tried out before anybody turns the machine.
const stepsFor = (cost) => (cost > 1000 / VERY_SLOW ? 2 : cost > 1000 / SLOW ? 1 : 0);

// The savings such a device used to get, for the performance test.
export const formerEasing = (cost) => qualitySteps()[stepsFor(cost) - 1]?.easing ?? EASING;

export function watchQuality(viewer) {
  const steps = qualitySteps();
  const all = steps.length;
  let paused = false;
  let settled = false;
  let last = 0;
  let spent = 0;
  let frames = 0;
  let slowWindows = 0;
  let firstRate = 0;
  let known = false; // that the graphics card is the slow part

  const restart = () => { last = spent = frames = slowWindows = 0; };
  // Resizing the canvas clears it, so this must not happen between drawing and showing a frame.
  const apply = (change) => {
    restart();
    setTimeout(() => viewer.setQuality(change));
  };

  // `moving` is false while only the dust drifts: that is drawn slowly on purpose.
  const listen = (time, moving = true) => {
    if (paused) return;
    if (!moving) { last = 0; return; }
    const gap = time - last;
    const first = !last;
    last = time;
    if (first || gap > PAUSE) return;
    spent += gap;
    frames += 1;
    if (spent < WINDOW) return;
    const rate = (frames * 1000) / spent;
    spent = frames = 0;
    slowWindows = rate < (settled ? SLOW : VERY_SLOW) ? slowWindows + 1 : 0;
    if (slowWindows < 2) return;
    firstRate ||= rate;
    if (steps.length) apply(Object.assign({}, ...steps.splice(0, rate < VERY_SLOW ? 2 : 1)));
    else {
      viewer.frameListeners.delete(listen);
      // Nothing helped: the limit is elsewhere, for example a phone in power saving mode. Keep the better picture.
      if (!known && rate < firstRate * USEFUL) {
        steps.push({}); // tells `level` that nothing is cut
        apply({ easing: EASING });
      }
    }
  };
  viewer.frameListeners.add(listen);

  return {
    // Otherwise the first turns of a slow device stutter until enough of them were judged.
    begin(cost) {
      if (steps.length < all || !stepsFor(cost)) return;
      known = true;
      apply(Object.assign({}, ...steps.splice(0, stepsFor(cost))));
    },
    steps: all,
    // How many of the steps were taken.
    level: () => (viewer.frameListeners.has(listen) || !steps.length ? all - steps.length : 0),
    // Everything is downloaded: from now on slow frames are the fault of the picture.
    settle() { settled = true; restart(); },
    // During the intro and the performance test nothing is judged.
    pause(on) { paused = on; restart(); },
  };
}

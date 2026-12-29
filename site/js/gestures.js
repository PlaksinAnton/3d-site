// Tells a tap from a rotation. OrbitControls gets every gesture as usual; this only
// reports the short, still ones. A press that starts on a point can therefore still rotate.
const SLOP = { mouse: 4, pen: 6, touch: 10 }; // CSS pixels a tap may wander
const MAX_TAP_MS = 400;
const STILL = 3; // and how far while it holds a key down: more may be the start of a turn
const HOLD_MS = 220; // a finger that rests this long is not going to turn the machine

// `onHold` may take a still press over by returning true. It then ends with `onRelease`, not with a
// tap, as soon as the finger lifts, wanders off or gets company.
export function watchTaps(element, { onTap, onHold, onRelease }) {
  let press = null;
  let fingers = 0;
  let timer = 0;

  const forget = () => {
    clearTimeout(timer);
    if (press?.held) onRelease();
    press = null;
  };

  element.addEventListener('pointerdown', (event) => {
    fingers += 1;
    forget();
    // A second finger means zoom, a second mouse button is not a tap either.
    if (fingers !== 1 || event.button !== 0) return;
    const now = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, target: event.target, held: false, asked: false, way: 0 };
    press = now;
    timer = setTimeout(() => {
      now.asked = true;
      now.held = now.way <= STILL && onHold(now);
    }, HOLD_MS);
  }, true);

  window.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    press.way = Math.max(press.way, Math.hypot(event.clientX - press.x, event.clientY - press.y));
    if (press.way > (SLOP[event.pointerType] ?? 10)) forget();
  }, true);

  const end = (event) => {
    fingers = Math.max(0, fingers - 1);
    if (!press || event.pointerId !== press.id) return;
    const tap = press;
    forget();
    if (tap.held || event.type !== 'pointerup') return;
    // A busy page may see the finger lift late, before it even noticed that it rested.
    if (!tap.asked || event.timeStamp - tap.time <= MAX_TAP_MS) onTap(tap);
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}

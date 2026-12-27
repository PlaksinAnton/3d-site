// Tells a tap from a rotation. OrbitControls gets every gesture as usual; this only
// reports the short, still ones. A press that starts on a point can therefore still rotate.
const SLOP = { mouse: 4, pen: 6, touch: 10 }; // CSS pixels a tap may wander
const MAX_TAP_MS = 400;

export function watchTaps(element, onTap) {
  let press = null;
  let fingers = 0;

  element.addEventListener('pointerdown', (event) => {
    fingers += 1;
    // A second finger means zoom, a second mouse button is not a tap either.
    press = fingers === 1 && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, target: event.target }
      : null;
  }, true);

  window.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > (SLOP[event.pointerType] ?? 10)) press = null;
  }, true);

  const end = (event) => {
    fingers = Math.max(0, fingers - 1);
    if (!press || event.pointerId !== press.id) return;
    const tap = press;
    press = null;
    if (event.type === 'pointerup' && event.timeStamp - tap.time <= MAX_TAP_MS) onTap(tap);
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}

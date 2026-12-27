// Arrival from the dark. First only dust and an outline against the light, then the lamp
// warms up, then the room. Stage 3 can hold the timeline at HOLD_AT until the model is ready.
export const INTRO_SECONDS = 7;
export const HOLD_AT = 2.6;

const ramp = (from, to, t) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

// calm drops the flicker, for people who asked for less motion.
export function introLevels(t, calm = false) {
  const lamp = ramp(3, 5.2, t);
  // An old bulb hesitates before it settles.
  const flicker = !calm && t > 3 && t < 4.6 ? 0.82 + 0.18 * Math.sin(t * 23) * Math.sin(t * 9.7) : 1;
  return {
    back: ramp(0.5, 2.6, t) * (1 - 0.65 * ramp(3.6, 6, t)),
    haze: ramp(0.3, 2.8, t) * (1 - 0.8 * ramp(3.6, 6.2, t)),
    dust: ramp(0.1, 1.6, t) * (1 - 0.45 * ramp(4.2, 6.8, t)),
    lamp: lamp * flicker,
    room: ramp(4.4, 7, t),
  };
}

// 0 is the far, low starting point of the camera, 1 is the resting view.
export const introTravel = (t) => ramp(0, 6.6, t);

export const REST_LEVELS = introLevels(INTRO_SECONDS);

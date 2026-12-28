// Walking up to the closed case, about 30 degrees above the table.
//   dark: the case stands in cold light from far behind.
//   lamp: the lamp goes on over it.
//   open: the case opens and the camera arrives. Waits until the real model is there.
// Each is the number of seconds spent in that part.
export const DARK_SECONDS = 1.1;
export const LAMP_SECONDS = 0.8; // before the case may open; the light keeps growing after that
export const OPEN_SECONDS = 2.3;

const ramp = (from, to, t) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

export function introLevels({ dark, lamp }) {
  // One hesitation of the bulb, then it warms up.
  const glow = lamp <= 0 ? 0 : lamp < 0.07 ? 0.35 : lamp < 0.17 ? 0.04 : ramp(0.17, 0.95, lamp);
  return {
    lamp: glow,
    // Never quite zero: the outline of the case is there in the first frame.
    back: (0.55 + 0.45 * ramp(0, 0.8, dark)) * (1 - 0.75 * ramp(0.17, 1.2, lamp)),
    dust: 0.55 * ramp(0.17, 1.4, lamp),
    room: ramp(0.2, 1.6, lamp),
  };
}

// Camera distance as a multiple of the resting distance. While it waits for the model it slows
// down but never quite stops, so a long download still feels like walking.
export function introDistance({ dark, lamp, open }) {
  const time = dark + lamp;
  const walk = 1.2 + 1.3 * Math.exp(-((time / 1.9) ** 2)) + 0.12 * Math.exp(-time / 6);
  return 1 + (walk - 1) * (1 - ramp(0, OPEN_SECONDS, open));
}

// While the lamp waits for the model it swings on its cord, and the viewer shifts a little from
// foot to foot. Both are angles; `time` is seconds since the lamp went on.
const SWING = 0.075;
export function lampSwing(time) {
  return SWING * ramp(0, 0.5, time) * (0.4 + 0.6 * Math.exp(-time / 9)) * Math.sin(time * 2.65);
}
export function introDrift({ lamp, open }) {
  return 0.13 * Math.sin(lamp * 0.42) * ramp(0, 1.5, lamp) * (1 - ramp(0, OPEN_SECONDS, open));
}

export const REST_LEVELS = introLevels({ dark: 60, lamp: 60 });

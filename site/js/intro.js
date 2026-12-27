// Walking up to the table in the dark, about 30 degrees above it.
//   dark: nothing, then grey outlines in cold light from far behind. Lasts until the model is loaded.
//   lamp: the lamp goes on; wood, metal and the room appear.
// `dark` and `lamp` are the seconds spent in each part; lamp is 0 until loading is done.
export const MIN_DARK_SECONDS = 3;
export const LAMP_SECONDS = 2;

const ramp = (from, to, t) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

export function introLevels({ dark, lamp }) {
  // One hesitation of the bulb, then it warms up.
  const glow = lamp <= 0 ? 0 : lamp < 0.09 ? 0.35 : lamp < 0.24 ? 0.04 : ramp(0.24, 1.1, lamp);
  return {
    lamp: glow,
    back: ramp(0.35, 2.6, dark) * (1 - 0.75 * ramp(0.24, 1.4, lamp)),
    dust: 0.55 * ramp(0.24, 1.6, lamp),
    room: ramp(0.3, 2, lamp),
  };
}

// Camera distance as a multiple of the resting distance. In the dark it slows down but never
// quite stops, so a long download still feels like walking.
export function introDistance({ dark, lamp }) {
  const walk = 1.25 + 1.95 * Math.exp(-((dark / 2.2) ** 2)) + 0.12 * Math.exp(-dark / 6);
  return 1 + (walk - 1) * (1 - ramp(0, LAMP_SECONDS, lamp));
}

export const REST_LEVELS = introLevels({ dark: 60, lamp: LAMP_SECONDS });

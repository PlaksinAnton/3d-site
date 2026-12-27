// Walking up to the table in the dark, about 30 degrees above it.
//   dark: nothing, then faint outlines against a pale light behind. Lasts until the model is loaded.
//   lamp: someone switches the lamp on; wood, metal and the room appear.
// `dark` and `lamp` are the seconds spent in each part; lamp is 0 until loading is done.
export const MIN_DARK_SECONDS = 6;
export const LAMP_SECONDS = 4;

const ramp = (from, to, t) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

export function introLevels({ dark, lamp }) {
  // One hesitation of the bulb, then it warms up.
  const glow = lamp <= 0 ? 0 : lamp < 0.12 ? 0.35 : lamp < 0.32 ? 0.04 : ramp(0.32, 1.7, lamp);
  return {
    lamp: glow,
    back: ramp(0.8, 5.5, dark) * (1 - 0.7 * ramp(0.4, 2.6, lamp)),
    haze: 0.75 * ramp(1, 5.5, dark) * (1 - 0.8 * ramp(0.4, 3, lamp)),
    dust: 0.6 * ramp(2, 6, dark) * (1 - 0.1 * ramp(1, 4, lamp)),
    room: ramp(0.6, 4, lamp),
  };
}

// Camera distance as a multiple of the resting distance. In the dark it slows down but never
// quite stops, so a long download still feels like walking.
export function introDistance({ dark, lamp }) {
  const walk = 1.25 + 1.95 * Math.exp(-((dark / 4.4) ** 2)) + 0.12 * Math.exp(-dark / 12);
  return 1 + (walk - 1) * (1 - ramp(0, LAMP_SECONDS, lamp));
}

// A trace of footsteps, in metres. It fades as the walk slows down.
export const introStep = ({ dark }) => 0.009 * Math.sin(dark * 7.5) * ramp(0, 0.8, dark) * (1 - ramp(2.5, 6, dark));

export const REST_LEVELS = introLevels({ dark: 60, lamp: LAMP_SECONDS });

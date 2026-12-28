// The drawing of the stepping mechanism on the page "How it's built": one press of a key, or a turn by hand.
const { PI, cos, max, min, sin } = Math;
const NOTCHES = 26;
const STEP = (2 * PI) / NOTCHES;

const root = document.querySelector('.mechanism');
const part = (name) => root.querySelector(`[data-part="${name}"]`);
const turn = (name, value) => part(name).setAttribute('transform', value);
const outline = (points) => `M${points.map(([r, a]) => `${(r * cos(a)).toFixed(2)} ${(-r * sin(a)).toFixed(2)}`).join('L')}Z`;

const wheel = Array.from({ length: 260 }, (_, i) => {
  const a = (i / 260) * 2 * PI;
  return [48.5 - 1.4 * cos(NOTCHES * (a - 0.42)), a];
});
const teeth = Array.from({ length: NOTCHES }, (_, i) => [[38.3, i * STEP + 0.05], [35, i * STEP + 0.25]]).flat();
part('wheel').setAttribute('d', outline(wheel));
part('teeth').setAttribute('d', outline(teeth));

// `press`: how far the key is down, 0 to 1. `steps`: how far the rotor has turned. `back`: the key is on its way up.
function draw(press, steps, back) {
  turn('key', `translate(0 ${11.5 * press})`);
  turn('frame', `rotate(${-6 * press} -60 38)`);
  const away = back ? 9 * min(1, press * 4 > 1 ? 0.5 : 1 - press * 2) : 9 * (1 - min(1, press * 4));
  turn('pawl', `translate(54 ${32 - 12 * press}) rotate(${away})`);
  turn('rotor', `rotate(${(-steps * 360) / NOTCHES})`);
  const crest = (1 - cos(2 * PI * (steps % 1))) / 2;
  turn('lever', `translate(74 -3) rotate(${-55.5 + crest * 5})`);
  turn('roll', `translate(0 -32) rotate(${steps * 170})`);
}

let done = 0;
let busy = false;
function run(byKey) {
  if (busy) return;
  busy = true;
  const time = byKey ? 1800 : 700;
  const start = performance.now();
  requestAnimationFrame(function frame(now) {
    const t = min(1, max(0, now - start) / time);
    if (byKey) {
      const down = t < 0.55;
      const press = down ? t / 0.55 : 1 - (t - 0.55) / 0.45;
      draw(press, done + (down ? max(0, (press - 0.25) / 0.75) : 1), !down);
    } else draw(0, done + t * t * (3 - 2 * t));
    if (t < 1) return requestAnimationFrame(frame);
    done += 1;
    draw(0, done);
    busy = false;
  });
}
for (const button of root.querySelectorAll('[data-step]')) button.addEventListener('click', () => run(button.dataset.step === 'key'));
draw(0, 0);

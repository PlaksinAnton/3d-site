// Checks when quality goes down: node tools/test-quality.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location = { search: '' };
globalThis.window = globalThis;
const { pickQuality, watchQuality } = await import('../site/js/quality.js');

const tick = () => new Promise((resolve) => setTimeout(resolve, 2));
const START = { tier: 'mobile', pixelRatio: 2, shadows: 'low', effects: true };

function setUp(start = START, settled = true) {
  const changes = [];
  const viewer = { frameListeners: new Set(), setQuality: (change) => changes.push(change) };
  const watch = watchQuality(viewer, start);
  if (settled) watch.settle();
  let now = 1000;
  const play = async (rate, seconds, moving = true) => {
    for (let i = 0; i < rate * seconds; i++) for (const listen of viewer.frameListeners) listen(now + 1000 / rate, moving), now += 1000 / rate;
    await tick();
  };
  return { changes, watch, play, wait: (ms) => { now += ms; } };
}

function device({ coarse, dpr, memory }) {
  globalThis.matchMedia = () => ({ matches: coarse });
  globalThis.devicePixelRatio = dpr;
  Object.defineProperty(globalThis, 'navigator', { value: { deviceMemory: memory }, configurable: true });
  return pickQuality();
}

test('phone and computer get their own files, density stops at 2', () => {
  assert.deepEqual(device({ coarse: true, dpr: 3 }), { tier: 'mobile', pixelRatio: 2, shadows: 'low', effects: true });
  assert.deepEqual(device({ coarse: false, dpr: 1, memory: 8 }), { tier: 'desktop', pixelRatio: 1, shadows: 'high', effects: true });
  assert.equal(device({ coarse: false, dpr: 1, memory: 4 }).tier, 'mobile');
});

test('a smooth picture is left alone', async () => {
  const { changes, play } = setUp();
  await play(58, 20);
  assert.deepEqual(changes, []);
});

test('a short dip is forgiven', async () => {
  const { changes, play } = setUp();
  await play(60, 4); await play(30, 1.4); await play(60, 6);
  assert.deepEqual(changes, []);
});

test('movement gets cheaper first, and it stops once the picture is smooth', async () => {
  const { changes, play, watch } = setUp();
  await play(30, 2.5);
  assert.deepEqual(changes.map(Object.keys), [['easing']]);
  assert.equal(watch.level(), 1);
  await play(55, 20);
  assert.equal(changes.length, 1);
});

test('a very slow device takes two steps at once', async () => {
  const { changes, play, watch } = setUp();
  await play(15, 2.7);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].easing.density, 1.15);
  assert.equal(watch.level(), 2);
});

test('shadows and dust go last', async () => {
  const { changes, play } = setUp({ ...START, shadows: 'high' });
  for (const rate of [23, 25, 27, 29, 31, 33]) await play(rate, 2.5);
  assert.deepEqual(changes.map((change) => Object.keys(change)[0]), ['easing', 'easing', 'easing', 'shadows', 'effects']);
});

test('if nothing helps, the better picture comes back', async () => {
  const { changes, play, watch } = setUp();
  for (let i = 0; i < 8; i++) await play(30, 2.6);
  assert.equal(changes.at(-1).easing.density, 2);
  assert.equal(watch.level(), 0);
});

test('while files arrive only a very slow picture counts', async () => {
  const { changes, play } = setUp(START, false);
  await play(30, 8);
  assert.deepEqual(changes, []);
  await play(15, 3);
  assert.equal(changes.length, 1);
});

test('pauses, drifting dust, the intro and the test itself are not judged', async () => {
  const { changes, watch, play, wait } = setUp();
  for (let i = 0; i < 40; i++) { await play(60, 0.3); await play(30, 1.5, false); wait(700); }
  watch.pause(true); await play(10, 20); watch.pause(false);
  await play(60, 5);
  assert.deepEqual(changes, []);
});

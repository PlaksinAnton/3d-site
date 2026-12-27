// Checks when quality goes down: node tools/test-quality.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location = { search: '' };
globalThis.window = globalThis;
const { pickQuality, watchQuality } = await import('../site/js/quality.js');

const tick = () => new Promise((resolve) => setTimeout(resolve, 2));
const START = { tier: 'mobile', pixelRatio: 2, shadows: 'low', effects: true };

function setUp(start = START) {
  const changes = [];
  const viewer = { frameListeners: new Set(), setQuality: (change) => changes.push(change) };
  const watch = watchQuality(viewer, start);
  let now = 1000;
  const play = async (rate, seconds) => {
    for (let i = 0; i < rate * seconds; i++) for (const listen of viewer.frameListeners) listen(now += 1000 / rate);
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
  await play(60, 4); await play(25, 1.8); await play(60, 6);
  assert.deepEqual(changes, []);
});

test('pixels go first, and it stops once the picture is smooth', async () => {
  const { changes, play } = setUp();
  await play(25, 4.5);
  assert.deepEqual(changes, [{ pixelRatio: 1.5 }]);
  await play(55, 20);
  assert.equal(changes.length, 1);
});

test('order: pixels, shadows, effects', async () => {
  const { changes, play } = setUp({ ...START, shadows: 'high' });
  for (const rate of [15, 17, 19, 21, 23, 25, 27]) await play(rate, 4.6);
  assert.deepEqual(changes, [{ pixelRatio: 1.5 }, { pixelRatio: 1.15 }, { shadows: 'low' }, { shadows: 'off' }, { effects: false }]);
});

test('if nothing helps, the better picture comes back', async () => {
  const { changes, play } = setUp();
  for (let i = 0; i < 8; i++) await play(30, 4.6);
  assert.deepEqual(changes.at(-1), { pixelRatio: 2, shadows: 'low', effects: true });
  assert.equal(changes.length, 5);
});

test('pauses, the intro and the test itself are not judged', async () => {
  const { changes, watch, play, wait } = setUp();
  for (let i = 0; i < 40; i++) { await play(60, 0.3); wait(700); }
  watch.pause(true); await play(10, 20); watch.pause(false);
  await play(60, 5);
  assert.deepEqual(changes, []);
});

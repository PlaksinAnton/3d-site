import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { UNSEEN, createLevels, orderParts } from './levels.js';
import { createNearestFirst } from './nearest.js';
import { MachineState } from './machine-state.js';
import { watchTaps } from './gestures.js';
import { createHitAreas } from './hit-areas.js';
import { tuneMaterials } from './materials.js';
import { shortenLight, shortenRoomLight } from './lean.js';
import { createRoom } from './room.js';
import { createStandIn } from './stand-in.js';
import { DARK_SECONDS, LAMP_SECONDS, OPEN_SECONDS, REST_LEVELS, introDistance, introDrift, introLevels } from './intro.js';

// Before the public launch: matchMedia('(prefers-reduced-motion: reduce)'), see docs/site-structure.md.
// With animations switched off in the system, every movement here would be one jump.
const reducedMotion = { matches: new URLSearchParams(location.search).has('calm') };
const HOME = { target: new THREE.Vector3(0, 0.15, 0.01), theta: 0.5, phi: 1.047 };
const STEADY_FRAMES = 6; // even frames in a row before the case may open
const REHEARSAL_TRIANGLES = 60000; // new ones per frame
const DUST_SETTLES = 1.5; // seconds the dust keeps drifting after the last movement
// Drawing is what heats a phone. Fast screens ask for 120 pictures a second at 3 pixels per point;
// in movement the eye sees no gain in so many pictures. Every one of them is as sharp as at rest.
const SMOOTH = 60; // pictures per second while something moves; screens between 60 and 120 keep their own pace
const CLEARLY = 0.95; // of the time, for another way of drawing to be worth it
const DRIFT = 30; // while only the dust moves
const SHARP = { density: 3, miss: UNSEEN }; // movement looks exactly like rest
const UPLOAD = 4e6; // bytes of textures per frame
const REHEARSAL_MS = 6; // spent on it in one frame
const [SWIPE, REST] = [1300, 500]; // ms: how the performance test turns the machine
const CALM = 120; // ms without movement before the full density comes back
const CALM_SLOW = 700; // on slow devices, where that heavy picture would hold up the next turn
const GLIDE = { seconds: 0.1, fastest: 4, memory: 80 }; // how long, radians per second, ms of the drag that count
const ROTOR_VIEW = { target: new THREE.Vector3(-0.022, 0.09, -0.07), theta: 0.25, phi: 0.72, distance: 0.42 };

// Points on the model: node they follow, place on that node, and what a tap does.
const POINTS = [
  { id: 'lid', on: 'Case_Lid', at: [0.06, 0, 0.341], atClosed: [0, 0.047, 0.17], open: 'Open lid', close: 'Close lid' },
  { id: 'flap', on: 'Case_Flap', at: [-0.08, 0.057, 0.01], open: 'Open front', close: 'Close front' },
  { id: 'cover', on: 'Cover', at: [0.088, 0.004, 0.045], open: 'Lift cover', close: 'Lower cover', when: (now, complete) => complete && now.lid > 0.6 },
  { id: 'rotors', on: 'Enigma', at: [-0.0224, 0.115, -0.075], open: 'Look at rotors', close: 'Step back', when: (now) => now.cover > 0.6 },
];
const TAP_PARTS = { Case_Lid: 'lid', Case_Flap: 'flap', Cover: 'cover', Rotor_Shield: 'shield' };

const SHORT = !new URLSearchParams(location.search).has('max');
if (SHORT) shortenLight();

export function createViewer(stage, pointLayer, { onChange, onIntro = () => {}, onLamp = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // turning the camera does not change shadows, moving parts do
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  // An empty canvas is black. Until the first frame is drawn, the picture behind it is seen.
  renderer.domElement.style.visibility = 'hidden';
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 30);
  const room = createRoom(scene, renderer);
  const nearest = createNearestFirst(renderer, scene);
  if (SHORT) shortenRoomLight(renderer, scene.environment);
  const machine = new MachineState();
  machine.onLamp = onLamp;
  let model = null;
  let standIn = createStandIn();
  scene.add(standIn);
  let complete = false; // false while the light version stands here, which has nothing under the inner cover
  let hits = null;
  let levels = null;
  let setOrder = null;
  let nearestFirst = false; // see nearest.js and tryNearest

  // The whole stage listens, not only the canvas, so a drag can begin on a point.
  const controls = new OrbitControls(camera, stage);
  controls.enableDamping = false; // under the finger nothing may lag; see glide
  controls.enablePan = false;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 1.5; // never below the table
  controls.minDistance = 0.28;
  controls.rotateSpeed = 0.9;

  let active = false;
  let onScreen = true;
  let effects = true;
  let frame = 0;
  let last = 0;
  let saving = true; // false: every frame of the screen in full density, for comparison
  let density = renderer.getPixelRatio();
  let ticks = 0; // refreshes of the screen since the last picture
  let tickTime = 0;
  const queue = []; // of the graphics card: pictures it may not have finished
  let queueTime = 0;
  let busyTime = -Infinity;
  let drifting = false;
  let full = true; // whether the picture is drawn as for rest, sharp and with the best shapes
  const gaps = []; // ms between refreshes, the latest few
  let freeAspect = 1; // of the part of the stage the menu leaves free
  let flight = null;
  let rotorView = false;
  let spin = null;
  let intro = null;
  let dustTime = 0;
  let easing = SHARP; // what movement may cost; less only for comparison, see quality.js
  const isEased = () => easing.density < density || easing.miss > UNSEEN;
  let stub = null;
  let modelChanged = true;
  let rehearsal = null;
  let tableLevel = null; // null until its pictures are here
  let viewMoved = false;
  let glide = null;
  let trail = null; // recent angles of the drag
  const frameListeners = new Set();

  const homeDistance = () => {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max(0.4 / half, 0.29 / (half * freeAspect));
  };

  function place(view) {
    const distance = view.distance ?? homeDistance();
    controls.target.copy(view.target);
    camera.position.setFromSphericalCoords(distance, view.phi, view.theta).add(view.target);
  }

  function currentView() {
    const offset = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    return { target: controls.target.clone(), theta: offset.theta, phi: offset.phi, distance: offset.radius };
  }

  function flyTo(view, seconds = 0.9) {
    const from = currentView();
    const to = { ...view, distance: view.distance ?? homeDistance() };
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)); // short way round
    drifting = false;
    flight = { from, to, progress: 0, seconds: reducedMotion.matches ? 0.001 : seconds };
    invalidate();
  }

  function updateFlight(dt) {
    if (!flight) return;
    flight.progress = Math.min(1, flight.progress + dt / flight.seconds);
    const t = 1 - (1 - flight.progress) ** 3;
    const { from, to } = flight;
    const mix = THREE.MathUtils.lerp;
    place({
      target: from.target.clone().lerp(to.target, t),
      theta: mix(from.theta, to.theta, t),
      phi: mix(from.phi, to.phi, t),
      // During the intro the distance belongs to the script.
      distance: intro ? currentView().distance : mix(from.distance, to.distance, t),
    });
    if (flight.progress === 1) flight = null;
  }

  // Let go while moving, and the machine turns on a little.
  function updateGlide(dt) {
    if (!glide) return;
    const view = currentView();
    const left = Math.exp(-dt / GLIDE.seconds);
    const step = GLIDE.seconds * (1 - left);
    place({
      ...view,
      theta: view.theta + glide.theta * step,
      phi: THREE.MathUtils.clamp(view.phi + glide.phi * step, controls.minPolarAngle, controls.maxPolarAngle),
    });
    glide.theta *= left;
    glide.phi *= left;
    if (Math.hypot(glide.theta, glide.phi) < 0.03) glide = null;
  }

  function startGlide() {
    const now = performance.now();
    const recent = (trail ?? []).filter(({ time }) => now - time < GLIDE.memory);
    trail = null;
    if (recent.length < 2 || reducedMotion.matches) return;
    const [from, to] = [recent[0], recent.at(-1)];
    const seconds = Math.max(0.016, (now - from.time) / 1000);
    const turn = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)) / seconds;
    const tilt = (to.phi - from.phi) / seconds;
    const scale = Math.min(1, GLIDE.fastest / (Math.hypot(turn, tilt) || 1));
    glide = { theta: turn * scale, phi: tilt * scale };
    invalidate();
  }

  // The script owns the distance. The angle belongs to the visitor, who can turn the
  // machine at any moment of the intro; zooming multiplies the scripted distance.
  function updateIntro(dt) {
    if (!intro) return;
    const step = dt * (intro.skipped ? 5 : 1);
    if (intro.lamp || (intro.dark >= DARK_SECONDS && (model || standIn.userData.lifelike))) intro.lamp += step;
    else intro.dark += step;
    // The first frames with the real model are the heaviest. They pass while nothing moves.
    if (intro.loaded) intro.steady = dt < 0.04 ? intro.steady + 1 : 0;
    if (intro.loaded) intro.since += dt;
    const steady = intro.steady >= STEADY_FRAMES || intro.since > 0.8;
    if (intro.open || (intro.loaded && steady && intro.lamp >= LAMP_SECONDS)) {
      if (!intro.open) {
        machine.setAll(true);
        changed();
      }
      intro.open += step;
    }
    if (tableLevel !== null && tableLevel < 1) {
      tableLevel = Math.min(1, tableLevel + dt / 0.5);
      room.table.show(tableLevel);
    }
    room.setLevels(introLevels(intro));
    const view = currentView();
    if (intro.placed) intro.zoom = THREE.MathUtils.clamp(intro.zoom * (view.distance / intro.placed), 0.6, 1.4);
    intro.placed = homeDistance() * (intro.calm ? 1 : introDistance(intro)) * intro.zoom;
    // Until the visitor takes over.
    const drift = intro.calm || intro.touched || flight ? intro.drift : introDrift(intro);
    place({ ...view, theta: view.theta + drift - intro.drift, distance: intro.placed });
    intro.drift = drift;
    if (intro.open >= OPEN_SECONDS) endIntro();
  }

  function endIntro() {
    intro = null;
    if (tableLevel !== null) room.table.show(tableLevel = 1);
    // A turn that outlives the intro keeps the distance where the intro left it.
    if (flight) flight.from.distance = flight.to.distance = currentView().distance;
    room.setLevels(REST_LEVELS);
    controls.maxDistance = homeDistance() * 1.5;
    stage.classList.remove('intro');
    onIntro(false);
    invalidate();
  }

  // `loaded` is a promise: the case stays closed until it resolves.
  // `calm` keeps the camera where it is and changes only the light.
  function playIntro({ loaded = Promise.resolve(), calm = false } = {}) {
    rotorView = false;
    machine.jumpTo(false);
    modelChanged = true;
    flight = glide = null;
    const run = { dark: 0, lamp: 0, open: 0, loaded: false, skipped: false, calm, zoom: 1, placed: 0, drift: 0, touched: false, steady: 0, since: 0 };
    intro = run;
    loaded.then(() => { run.loaded = true; }, () => {}); // a failed download is reported by the caller
    controls.maxDistance = Infinity;
    place(HOME);
    stage.classList.add('intro');
    onIntro(true);
    changed();
  }

  // Hurries through what is left. Without a model there is nothing to show yet, so it waits.
  function skipIntro() {
    if (intro) intro.skipped = true;
  }

  // Draw only when something changed.
  function invalidate() {
    if (active && onScreen && !frame) frame = requestAnimationFrame(draw);
  }

  // Skips refreshes of the screen that need no new picture. Whole steps keep the movement even.
  function isDue(time) {
    const gap = time - tickTime;
    tickTime = time;
    ticks += 1;
    if (!last || gap > 100) return true; // the first picture after a rest comes at once
    gaps.push(gap);
    if (gaps.length > 9) gaps.shift();
    if (!saving) return true;
    const usual = gaps.toSorted((a, b) => a - b)[gaps.length >> 1];
    ticks += Math.max(0, Math.round(gap / usual) - 1); // refreshes the browser missed count too
    const refresh = 1000 / usual;
    return ticks >= (drifting ? Math.round(refresh / DRIFT) : Math.floor(refresh / SMOOTH + 0.1));
  }

  // A slow graphics card takes in several pictures ahead and then holds everything up for as long as they
  // take together: a burst, then a stop. With only one waiting behind the one being drawn the pace is even.
  function isQueueFull() {
    const gl = renderer.getContext();
    while (queue.length && (gl.getSyncParameter(queue[0], gl.SYNC_STATUS) === gl.SIGNALED || queue.length > 4)) gl.deleteSync(queue.shift());
    const full = queue.length > 1 && performance.now() - queueTime < 500; // never wait forever
    if (!full && queue.length > 1) queue.splice(0).forEach((fence) => gl.deleteSync(fence));
    return full;
  }

  // Resizing empties the canvas, so this is only for the moment right before drawing.
  function setDensity(wanted) {
    if (renderer.getPixelRatio() !== wanted) renderer.setPixelRatio(wanted);
  }

  function chooseLevels() {
    camera.updateMatrixWorld();
    const { cover, shield } = machine.now;
    const shut = !cover && !shield;
    levels?.choose(camera, saving ? renderer.domElement.height : null, { miss: full ? UNSEEN : easing.miss, shut });
    setOrder?.(shut ? 'shut' : 'open');
  }

  function render() {
    if (nearestFirst && saving && model?.visible) nearest.draw(camera);
    else renderer.render(scene, camera);
  }

  function draw(time) {
    frame = 0;
    if (!isDue(time) || (saving && isQueueFull())) return invalidate();
    ticks = 0;
    const dt = last ? Math.min((time - last) / 1000, 0.05) : 1 / 60;
    last = time;
    updateIntro(dt);
    updateFlight(dt);
    updateGlide(dt);
    const spun = spin ? spin(time) : false;
    const moving = machine.update(reducedMotion.matches ? 10 : dt);
    if (machine.moved || modelChanged) {
      renderer.shadowMap.needsUpdate = true;
      room.setFill(machine.now.cover);
      room.table.setFlap(machine.now.flap);
    }
    modelChanged = false;
    const turned = controls.update() || viewMoved;
    viewMoved = false;
    // Dust hangs still at rest, so an idle page draws nothing.
    dustTime = moving || turned || flight || spun || intro ? DUST_SETTLES : Math.max(0, dustTime - dt);
    if (reducedMotion.matches && !intro) dustTime = 0;
    if (!effects) dustTime = 0;
    if (easing.still && !moving && !turned && !flight && !spun && !intro) dustTime = 0;
    if (dustTime) room.moveDust(dt * Math.min(1, dustTime / DUST_SETTLES));
    const busy = Boolean(moving || turned || flight || glide || spun || intro);
    if (busy || trail) busyTime = time; // a resting finger may move again at any moment
    drifting = !busy && !trail;
    full = !saving || !isEased() || time - busyTime >= (easing.still ? CALM_SLOW : CALM);
    setDensity(full ? density : Math.min(density, easing.density));
    chooseLevels();
    if (rehearsal) rehearseNext();
    render();
    renderer.domElement.style.visibility = '';
    if (saving) {
      const gl = renderer.getContext();
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (fence) queue.push(fence); // none after the context is lost
      gl.flush();
      queueTime = performance.now();
    }
    placePoints();
    for (const listener of frameListeners) listener(time, busy);
    if (busy || rehearsal || dustTime || (!full && !trail)) invalidate();
    else last = 0;
  }

  // Points
  const points = POINTS.map((point) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'point';
    button.dataset.point = point.id;
    button.append(Object.assign(document.createElement('span'), { className: 'point-label' }));
    pointLayer.append(button);
    // Pointer taps are handled by watchTaps; this is for keyboards and screen readers.
    button.addEventListener('click', () => {
      if (performance.now() - lastPointerUp > 500) activate(point.id);
    });
    return { ...point, button, node: null, at: new THREE.Vector3(...point.at), atClosed: new THREE.Vector3(...(point.atClosed ?? point.at)) };
  });
  let lastPointerUp = -Infinity;
  window.addEventListener('pointerup', () => { lastPointerUp = performance.now(); }, true);

  function placePoints() {
    if (!model || intro) return;
    const { clientWidth: width, clientHeight: height } = stage;
    for (const { id, on, button, node, at, atClosed, when } of points) {
      const shown = !when || when(machine.now, complete);
      button.hidden = !shown;
      if (!shown) continue;
      const position = node.localToWorld(atClosed.clone().lerp(at, machine.now[id] ?? 1));
      button.classList.toggle('behind', hits.hides(position, camera, on));
      position.project(camera);
      const x = (position.x * 0.5 + 0.5) * width;
      const y = (-position.y * 0.5 + 0.5) * height;
      button.classList.toggle('flip', x > width - 140);
      button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  function changed() {
    for (const { id, button, open, close } of points) {
      const on = id === 'rotors' ? rotorView : machine.isOpen(id);
      button.firstChild.textContent = on ? close : open;
    }
    onChange({ caseOpen: machine.isOpen('lid') || machine.isOpen('flap') });
    invalidate();
  }

  function setRotorView(on) {
    if (rotorView === on) return;
    rotorView = on;
    flyTo(on ? ROTOR_VIEW : HOME);
  }

  function setPart(part, open) {
    if (/^(cover|shield)$/.test(part) && open && !complete) return;
    machine.set(part, open);
    if (!machine.isOpen('cover')) setRotorView(false);
    changed();
  }

  function activate(id) {
    if (id === 'rotors') {
      setRotorView(!rotorView);
      changed();
    } else setPart(id, !machine.isOpen(id));
  }

  // Taps on the model itself
  function partUnder(x, y) {
    if (!hits) return null;
    const box = stage.getBoundingClientRect();
    const found = hits.at(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), camera);
    return found?.part === 'Enigma' ? null : found;
  }

  const keyUnder = ({ x, y, target }) => (target === renderer.domElement && !intro && partUnder(x, y)?.letter) || null;
  function press(letter, held) {
    machine.press(letter, held);
    invalidate();
  }
  function release(letter) {
    machine.release(letter);
    invalidate();
  }

  function onTap({ x, y, target }) {
    if (intro) return;
    const button = target.closest?.('.point');
    if (button) return activate(button.dataset.point);
    if (target !== renderer.domElement) return;
    const { part: name, letter } = partUnder(x, y) ?? {};
    if (!name) return;
    if (letter) press(letter);
    else if (name in machine.rotors) {
      machine.stepRotor(name);
      invalidate();
    } else setPart(TAP_PARTS[name], !machine.isOpen(TAP_PARTS[name]));
  }

  watchTaps(stage, {
    onTap,
    // A finger resting on a key holds it down, and the lamp stays on.
    onHold(at) {
      const letter = keyUnder(at);
      if (letter) press(letter, true);
      return Boolean(letter);
    },
    onRelease: () => release(),
  });

  // Typing on a real keyboard. With letters that are not Latin the place of the key counts.
  const letterOf = ({ key, code }) => (/^[a-z]$/i.test(key) ? key : /^Key([A-Z])$/.exec(code)?.[1])?.toUpperCase();
  window.addEventListener('keydown', (event) => {
    if (!active || intro || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    const letter = letterOf(event);
    if (letter) press(letter, true);
  });
  window.addEventListener('keyup', (event) => {
    const letter = letterOf(event);
    if (letter) release(letter);
  });
  window.addEventListener('blur', () => release());

  stage.addEventListener('pointermove', (event) => {
    if (intro || event.pointerType !== 'mouse' || event.buttons || event.target !== renderer.domElement) return;
    stage.classList.toggle('can-tap', Boolean(partUnder(event.clientX, event.clientY)));
  });
  stage.addEventListener('pointerdown', () => {
    flight = glide = null;
    if (intro) intro.touched = true;
  }, true);
  stage.addEventListener('wheel', () => { flight = null; }, { capture: true, passive: true });
  controls.addEventListener('start', () => { trail = []; stage.classList.add('rotating'); invalidate(); });
  controls.addEventListener('end', () => { stage.classList.remove('rotating'); startGlide(); invalidate(); });
  controls.addEventListener('change', () => {
    viewMoved = true;
    drifting = false; // the finger does not wait for the slow pace of the dust
    if (trail) {
      const { theta, phi } = currentView();
      trail.push({ time: performance.now(), theta, phi });
      if (trail.length > 60) trail.shift();
    }
    invalidate();
  });

  function turn(angle, tilt = 0) {
    if (intro) intro.touched = true;
    const view = flight ? flight.to : currentView();
    flyTo({
      ...view,
      theta: view.theta + angle,
      phi: THREE.MathUtils.clamp(view.phi + tilt, controls.minPolarAngle, controls.maxPolarAngle),
    }, 0.5);
  }
  stage.addEventListener('keydown', (event) => {
    if (event.target !== stage) return;
    const step = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[event.key];
    if (!step) return;
    event.preventDefault();
    turn(...step);
  });

  let sized = false;
  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    const zoom = sized ? currentView().distance / homeDistance() : 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // The menu lies over the left edge of the scene; centre the machine in what is left.
    const covered = parseFloat(getComputedStyle(stage).getPropertyValue('--covered')) || 0;
    freeAspect = (width - covered) / height;
    camera.setViewOffset(width, height, -covered / 2, 0, width, height);
    if (!intro) controls.maxDistance = homeDistance() * 1.5;
    if (intro) intro.placed = 0; // a new size is not a zoom by the visitor
    place(sized ? { ...currentView(), distance: rotorView ? currentView().distance : homeDistance() * zoom } : HOME);
    sized = true;
    invalidate();
  }).observe(stage);

  // Scrolled away or covered by another page: stop drawing altogether.
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (!onScreen) endRehearsal();
    last = 0;
    invalidate();
  }).observe(stage);

  // Phones may take the graphics context away from a hidden tab. three.js uploads
  // the model again by itself; what was rendered once has to be rendered again.
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    queue.length = 0;
    room.restore();
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  });

  const nextFrame = () => new Promise((resolve) => {
    // Hidden tabs get no frames; loading must not hang on that.
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
  });

  // Compiles shaders and uploads textures one per frame, before the object is shown.
  async function warmUp(root) {
    await renderer.compileAsync(root, camera, scene);
    const textures = new Set();
    root.traverse((object) => {
      for (const material of [object.material ?? []].flat()) {
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
    });
    let bytes = 0;
    for (const texture of textures) {
      renderer.initTexture(texture);
      bytes += texture.mipmaps?.reduce((sum, { data }) => sum + (data?.byteLength ?? 0), 0) ?? 0;
      if (bytes < UPLOAD) continue;
      bytes = 0;
      await nextFrame();
    }
    await nextFrame();
  }

  // Prepares the programs of the graphics card with a machine of single triangles.
  async function setShaders(root) {
    if (model) return;
    stub = root;
    tuneMaterials(root);
    machine.prepare(root);
    await renderer.compileAsync(root, camera, scene);
  }

  // The first drawing of the machine is slow: a million triangles go to the graphics card and it
  // finishes the shaders. So the parts are drawn a few per frame, for real, into one pixel
  // that the picture of the same frame then covers.
  async function rehearse(root) {
    const batches = [[]];
    const seen = new Set();
    let triangles = 0;
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.visible = false;
      triangles += ((mesh.geometry.index?.count ?? 0) / 3) * (mesh.count ?? 1);
      if (triangles > REHEARSAL_TRIANGLES || !seen.has(mesh.material)) {
        triangles = 0;
        batches.push([]);
      }
      seen.add(mesh.material);
      batches.at(-1).push(mesh);
    });
    await new Promise((resolve) => {
      rehearsal = { root, batches, resolve };
      invalidate();
      if (!frame) endRehearsal(); // nobody is looking
    });
  }

  function rehearseNext() {
    const { batches } = rehearsal;
    const start = performance.now();
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    do rehearseBatch(rehearsal.root, batches.shift());
    while (batches.length && performance.now() - start < REHEARSAL_MS);
    renderer.setScissorTest(false);
    if (!model) renderer.shadowMap.needsUpdate = true;
    if (!batches.length) endRehearsal();
  }

  function rehearseBatch(root, batch) {
    const show = (on) => batch.forEach((mesh) => { mesh.visible = on; });
    const culled = batch.map((mesh) => mesh.frustumCulled);
    show(true);
    batch.forEach((mesh) => { mesh.frustumCulled = false; });
    scene.add(root);
    // A machine that is already on the table keeps its shadow and is left out of this drawing.
    if (model) model.visible = false;
    else renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    if (model) model.visible = true;
    scene.remove(root);
    show(false);
    batch.forEach((mesh, i) => { mesh.frustumCulled = culled[i]; });
  }

  function endRehearsal() {
    if (!rehearsal) return;
    const { root, resolve } = rehearsal;
    rehearsal = null;
    root.traverse((object) => { if (object.isMesh) object.visible = true; });
    resolve();
  }

  async function setTable(images) {
    const textures = images.map((image) => {
      const texture = new THREE.Texture(image);
      texture.flipY = false; // already turned while decoding
      texture.needsUpdate = true;
      return texture;
    });
    for (const texture of textures) {
      renderer.initTexture(texture);
      await nextFrame();
    }
    room.table.setPictures(...textures);
    tableLevel = intro ? 0 : 1;
    room.table.show(tableLevel);
    invalidate();
  }

  // A light model of the closed case, good enough to be seen under the lamp.
  async function setCase(root) {
    tuneMaterials(root);
    await warmUp(root);
    if (model) return; // the real one was faster
    scene.remove(standIn);
    standIn = root;
    standIn.userData.lifelike = true;
    scene.add(root);
    modelChanged = true;
    invalidate();
  }

  // Comes twice: first the light version, then the full one in its place, in the same position.
  async function setMachine(root, { light = false } = {}) {
    tuneMaterials(root);
    const nodes = machine.prepare(root); // before the shaders are compiled: it changes those of the cables
    await warmUp(root);
    root.updateMatrixWorld(true);
    const newLevels = createLevels(root);
    const newOrder = orderParts(root);
    nearest.mark(root);
    await nearest.prepare(camera);
    nodes.setCablesGone(0); // absent at the start, but they have to be ready too
    await rehearse(root);
    machine.take(nodes);
    levels?.choose(camera, null); // so that the old full shapes are freed too
    levels = newLevels;
    setOrder = newOrder;
    complete = !light;
    scene.remove(standIn);
    if (model) {
      scene.remove(model);
      free(model);
    }
    if (stub) free(stub);
    stub = null;
    model = root;
    scene.add(root);
    hits = createHitAreas(root);
    for (const point of points) point.node = root.name === point.on ? root : root.getObjectByName(point.on);
    modelChanged = true;
    changed();
  }

  // Gives the memory of the graphics card back.
  function free(root) {
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.dispatchEvent({ type: 'dispose' }); // the places of the copies
      for (const geometry of [mesh.geometry, ...(mesh.userData.levels ?? []).map((level) => level.geometry)]) geometry.dispose();
      mesh.customDepthMaterial?.dispose();
      for (const value of Object.values(mesh.material)) if (value?.isTexture) value.dispose();
      mesh.material.dispose();
    });
  }

  function setQuality({ pixelRatio, shadows, effects: showEffects, saving: save, easing: ease, nearestFirst: nearestOne }) {
    if (ease) easing = ease;
    if (save !== undefined) saving = save;
    if (nearestOne !== undefined) nearestFirst = nearestOne;
    if (pixelRatio !== undefined) density = Math.min(pixelRatio, 3);
    if (shadows !== undefined) {
      room.setShadows(shadows);
      renderer.shadowMap.needsUpdate = true;
    }
    if (showEffects !== undefined) {
      effects = showEffects;
      room.setEffects(showEffects);
    }
    invalidate();
  }

  room.setLevels(introLevels({ dark: 0, lamp: 0 }));
  machine.jumpTo(false);
  changed();

  return {
    renderer,
    playIntro,
    skipIntro,
    setCase,
    setShaders,
    setTable,
    setMachine,
    setQuality,
    easing: () => easing,
    prepare: () => renderer.compileAsync(scene, camera),
    // Milliseconds the graphics card needs for one picture as in movement. Waits for it, so only for moments of rest.
    costOfFrame(pictures = 2) {
      const gl = renderer.getContext();
      full = !isEased();
      setDensity(full ? density : Math.min(density, easing.density));
      chooseLevels();
      const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      render(); // empties the queue and wakes the graphics card
      finish();
      const start = performance.now();
      for (let i = 0; i < pictures; i++) render();
      finish();
      invalidate();
      return (performance.now() - start) / pictures;
    },
    nearestFirst: () => nearestFirst,
    // Draws the open machine both ways and keeps the faster one. Only while the case is still shut in the dark:
    // the last picture is the usual one again, and only that is shown.
    tryNearest() {
      const { now } = machine;
      const before = { ...now };
      Object.assign(now, { lid: 1, flap: 1, cables: 1 });
      machine.apply();
      const cost = [0, 0];
      for (const way of [0, 1, 0, 1]) {
        nearestFirst = Boolean(way);
        cost[way] += this.costOfFrame();
      }
      nearestFirst = cost[1] < cost[0] * CLEARLY;
      Object.assign(now, before);
      machine.apply();
      renderer.shadowMap.needsUpdate = true;
      chooseLevels();
      render();
      return cost[Number(nearestFirst)] / 2;
    },
    // Shows one frozen moment of the intro, for tuning it.
    previewIntro(dark, lamp = 0, open = 0) {
      if (!intro) this.playIntro();
      Object.assign(intro, { dark, lamp, open, zoom: 1, placed: 0 });
      this.setActive(false);
      updateIntro(0);
      controls.update();
      renderer.shadowMap.needsUpdate = true;
      render();
    },
    // One picture from a given place, for screenshots.
    still({ target, ...view }) {
      full = true;
      setDensity(density);
      place({ ...view, target: new THREE.Vector3(...target) });
      controls.update();
      chooseLevels();
      renderer.shadowMap.needsUpdate = true;
      render();
    },
    lowerCover() {
      machine.set('cover', false);
      place({ ...HOME, distance: homeDistance() });
      changed();
    },
    stillRotors() {
      full = true;
      setDensity(density);
      place(ROTOR_VIEW);
      controls.update();
      chooseLevels();
      room.setFill(machine.now.cover);
      renderer.shadowMap.needsUpdate = true;
      render();
      return renderer.domElement.toDataURL('image/jpeg', 0.92);
    },
    finishIntro() {
      machine.jumpTo(true);
      modelChanged = true;
      changed();
      place(HOME);
      endIntro();
    },
    showPart(part) {
      setPart(part, true);
      setRotorView(false);
      flyTo(HOME);
      changed();
    },
    machine,
    press,
    turn,
    frameListeners,
    // Read-only helpers for browser tests.
    cameraAngle: () => new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
    lampLevel: () => (intro ? introLevels(intro).lamp : REST_LEVELS.lamp),
    screenPoint(name, at) {
      const point = model.getObjectByName(name).localToWorld(new THREE.Vector3(...at)).project(camera);
      const box = stage.getBoundingClientRect();
      return [box.left + (point.x * 0.5 + 0.5) * box.width, box.top + (-point.y * 0.5 + 0.5) * box.height];
    },
    setActive(on) {
      active = on;
      last = 0;
      if (on) invalidate();
      else { cancelAnimationFrame(frame); frame = 0; endRehearsal(); }
    },
    setCaseOpen(open) {
      machine.setAll(open);
      if (!open) setRotorView(false);
      changed();
    },
    resetView() {
      rotorView = false;
      flyTo(HOME);
      changed();
    },
    lookAtRotors() {
      machine.set('cover', true);
      setRotorView(true);
      changed();
    },
    // One even turn, used by the performance test. Resolves when it is over or cancelled.
    spinOnce(seconds, { swipes = false, cover = false } = {}) {
      return new Promise((resolve) => {
        // Always the same picture: open case, home view. Otherwise two runs cannot be compared.
        machine.setAll(true);
        machine.set('cover', cover);
        rotorView = false;
        flight = null;
        changed();
        const view = { ...HOME, distance: homeDistance() };
        let start = 0;
        let turned = 0; // ms
        let before = 0; // null at rest
        spin = (time) => {
          start ||= time;
          // `swipes`: as a finger does it, with a rest after each turn. Returns true while it turns.
          const phase = (time - start) % SWIPE;
          const resting = swipes && phase < REST;
          if (resting && before !== null) setTimeout(invalidate, REST - phase); // the page may stop drawing until then
          if (!resting) {
            turned += time - (before || time);
            place({ ...view, theta: view.theta + Math.min(1, turned / (seconds * 1000)) * Math.PI * 2 });
          }
          before = resting ? null : time;
          if (turned >= seconds * 1000) { spin = null; resolve(); }
          return !resting;
        };
        invalidate();
      });
    },
  };
}

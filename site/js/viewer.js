import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { RoomEnvironment } from '../vendor/three/RoomEnvironment.js';
import { createPlaceholder } from './placeholder.js';
import { MachineState } from './machine-state.js';
import { watchTaps } from './gestures.js';
import { createRoom } from './room.js';
import { INTRO_SECONDS, REST_LEVELS, introLevels, introTravel } from './intro.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const HOME = { target: new THREE.Vector3(0, 0.15, 0.01), theta: 0.5, phi: 1.08 };
const INTRO_START = { theta: -0.35, phi: 1.4, distance: 1.6 }; // distance is a multiple of the home distance
const DUST_SETTLES = 4; // seconds the dust keeps drifting after the last movement
const ROTOR_VIEW = { target: new THREE.Vector3(-0.015, 0.09, -0.07), theta: 0.25, phi: 0.72, distance: 0.42 };

// Points on the model: node they follow, place on that node, and what a tap does.
const POINTS = [
  { id: 'lid', node: 'Case_Lid', at: [0.06, 0, 0.349], atClosed: [0, 0.047, 0.17], open: 'Open lid', close: 'Close lid' },
  { id: 'flap', node: 'Case_Flap', at: [-0.08, 0.055, 0.001], open: 'Open front', close: 'Close front' },
  { id: 'cover', node: 'Cover', at: [-0.085, 0.003, 0.13], open: 'Lift cover', close: 'Lower cover', when: (now) => now.lid > 0.6 },
  { id: 'rotors', node: 'Enigma', at: [-0.014, 0.115, -0.075], open: 'Look at rotors', close: 'Step back', when: (now) => now.cover > 0.6 },
];
const TAP_PARTS = { Case_Lid: 'lid', Case_Flap: 'flap', Cover: 'cover' };

export function createViewer(stage, pointLayer, { onChange }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 10);
  const room = createRoom(scene);
  const model = createPlaceholder();
  scene.add(model);
  const machine = new MachineState(model);

  // The whole stage listens, not only the canvas, so a drag can begin on a point.
  const controls = new OrbitControls(camera, stage);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 1.5; // never below the table
  controls.minDistance = 0.28;
  controls.rotateSpeed = 0.9;

  let active = false;
  let frame = 0;
  let last = 0;
  let freeAspect = 1; // of the part of the stage the menu leaves free
  let flight = null;
  let rotorView = false;
  let spin = null;
  let intro = null;
  let dustTime = 0;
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
      distance: mix(from.distance, to.distance, t),
    });
    if (flight.progress === 1) flight = null;
  }

  function updateIntro(dt) {
    if (!intro) return;
    intro.time = Math.min(INTRO_SECONDS, intro.time + dt * (intro.skipped ? 6 : 1));
    room.setLevels(introLevels(intro.time, intro.calm));
    if (!intro.skipped && !intro.calm) {
      const t = introTravel(intro.time);
      const mix = (from, to) => from + (to - from) * t;
      place({
        target: HOME.target,
        theta: mix(INTRO_START.theta, HOME.theta),
        phi: mix(INTRO_START.phi, HOME.phi),
        distance: homeDistance() * mix(INTRO_START.distance, 1),
      });
    }
    if (intro.time === INTRO_SECONDS) endIntro();
  }

  function endIntro() {
    intro = null;
    room.setLevels(REST_LEVELS);
    controls.enabled = true;
    controls.maxDistance = homeDistance() * 1.5;
    stage.classList.remove('intro');
  }

  // With reduced motion the page opens with light only and the camera stands still.
  // Replay intro is an explicit request, so it always plays in full.
  function playIntro({ requested = false } = {}) {
    rotorView = false;
    machine.set('cover', false);
    machine.setAll(true);
    flight = null;
    intro = { time: 0, skipped: false, calm: reducedMotion.matches && !requested };
    if (intro.calm) place(HOME);
    controls.enabled = false;
    controls.maxDistance = Infinity;
    stage.classList.add('intro');
    changed();
  }

  // Any touch hands the machine over at once; the light catches up quickly.
  function skipIntro() {
    if (!intro || intro.skipped) return;
    intro.skipped = true;
    controls.enabled = true;
    flyTo(HOME, 0.7);
  }

  // Draw only when something changed.
  function invalidate() {
    if (active && !frame) frame = requestAnimationFrame(draw);
  }

  function draw(time) {
    frame = 0;
    const dt = last ? Math.min((time - last) / 1000, 0.05) : 1 / 60;
    last = time;
    updateIntro(dt);
    updateFlight(dt);
    if (spin) spin(time);
    const moving = machine.update(reducedMotion.matches ? 10 : dt);
    const turned = controls.update();
    // Dust hangs still at rest, so an idle page draws nothing.
    dustTime = moving || turned || flight || spin || intro ? DUST_SETTLES : Math.max(0, dustTime - dt);
    if (reducedMotion.matches && !(intro && !intro.calm)) dustTime = 0;
    if (dustTime) room.moveDust(dt * Math.min(1, dustTime / 2));
    room.faceCamera(camera);
    renderer.render(scene, camera);
    placePoints();
    for (const listener of frameListeners) listener(time);
    if (moving || turned || flight || spin || intro || dustTime) invalidate();
    else last = 0;
  }

  // Points
  const raycaster = new THREE.Raycaster();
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
    return { ...point, button, node: model.name === point.node ? model : model.getObjectByName(point.node), at: new THREE.Vector3(...point.at), atClosed: new THREE.Vector3(...(point.atClosed ?? point.at)) };
  });
  let lastPointerUp = -Infinity;
  window.addEventListener('pointerup', () => { lastPointerUp = performance.now(); }, true);

  function placePoints() {
    const { clientWidth: width, clientHeight: height } = stage;
    for (const { id, button, node, at, atClosed, when } of points) {
      const shown = !when || when(machine.now);
      button.hidden = !shown;
      if (!shown) continue;
      const position = node.localToWorld(atClosed.clone().lerp(at, machine.now[id] ?? 1));
      const distance = position.distanceTo(camera.position);
      raycaster.set(camera.position, position.clone().sub(camera.position).normalize());
      const hit = raycaster.intersectObject(model, true)[0];
      button.classList.toggle('behind', Boolean(hit) && hit.distance < distance - 0.02);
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
    const box = stage.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), camera);
    const hit = raycaster.intersectObject(model, true).find(({ object }) => isVisible(object));
    for (let node = hit?.object; node; node = node.parent) {
      if (TAP_PARTS[node.name] || node.name.startsWith('Rotor_')) return node.name;
    }
    return null;
  }
  function isVisible(object) {
    for (let node = object; node; node = node.parent) if (!node.visible) return false;
    return true;
  }

  watchTaps(stage, ({ x, y, target }) => {
    if (intro) return;
    const button = target.closest?.('.point');
    if (button) return activate(button.dataset.point);
    if (target !== renderer.domElement) return;
    const name = partUnder(x, y);
    if (!name) return;
    if (name.startsWith('Rotor_')) {
      machine.stepRotor(name);
      invalidate();
    } else setPart(TAP_PARTS[name], !machine.isOpen(TAP_PARTS[name]));
  });

  stage.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons || event.target !== renderer.domElement) return;
    stage.classList.toggle('can-tap', Boolean(partUnder(event.clientX, event.clientY)));
  });
  stage.addEventListener('pointerdown', () => { if (intro) skipIntro(); else flight = null; }, true);
  stage.addEventListener('wheel', () => { if (intro) skipIntro(); else flight = null; }, { capture: true, passive: true });
  controls.addEventListener('start', () => { stage.classList.add('rotating'); invalidate(); });
  controls.addEventListener('end', () => stage.classList.remove('rotating'));
  controls.addEventListener('change', invalidate);

  function turn(angle, tilt = 0) {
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
    place(sized ? { ...currentView(), distance: rotorView ? currentView().distance : homeDistance() * zoom } : HOME);
    sized = true;
    invalidate();
  }).observe(stage);

  room.setLevels(introLevels(0));
  changed();

  return {
    renderer,
    playIntro,
    // Shows one frozen moment of the intro, for tuning it.
    previewIntro(time) {
      if (!intro) this.playIntro();
      intro.time = time;
      this.setActive(false);
      updateIntro(0);
      controls.update();
      room.faceCamera(camera);
      renderer.render(scene, camera);
    },
    finishIntro() {
      if (intro) place(HOME);
      endIntro();
    },
    showPart(part) {
      setPart(part, true);
      setRotorView(false);
      flyTo(HOME);
      changed();
    },
    // Shaders and textures reach the GPU while the screen is still black.
    warmUp: () => renderer.compileAsync(scene, camera),
    machine,
    turn,
    frameListeners,
    // Read-only helpers for browser tests.
    cameraAngle: () => new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
    screenPoint(name, at) {
      const point = model.getObjectByName(name).localToWorld(new THREE.Vector3(...at)).project(camera);
      const box = stage.getBoundingClientRect();
      return [box.left + (point.x * 0.5 + 0.5) * box.width, box.top + (-point.y * 0.5 + 0.5) * box.height];
    },
    setActive(on) {
      active = on;
      last = 0;
      if (on) invalidate();
      else { cancelAnimationFrame(frame); frame = 0; }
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
    spinOnce(seconds) {
      return new Promise((resolve) => {
        // Always the same picture: open case, home view. Otherwise two runs cannot be compared.
        machine.set('cover', false);
        machine.setAll(true);
        rotorView = false;
        flight = null;
        changed();
        const view = { ...HOME, distance: homeDistance() };
        let start = 0;
        spin = (time) => {
          start ||= time;
          const t = Math.min(1, (time - start) / (seconds * 1000));
          place({ ...view, theta: view.theta + t * Math.PI * 2 });
          if (t === 1) { spin = null; resolve(); }
        };
        invalidate();
      });
    },
  };
}

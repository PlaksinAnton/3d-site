import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { MachineState } from './machine-state.js';
import { watchTaps } from './gestures.js';
import { createHitAreas } from './hit-areas.js';
import { tuneMaterials } from './materials.js';
import { createRoom } from './room.js';
import { createStandIn } from './stand-in.js';
import { DARK_SECONDS, LAMP_SECONDS, OPEN_SECONDS, REST_LEVELS, introDistance, introLevels } from './intro.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const HOME = { target: new THREE.Vector3(0, 0.15, 0.01), theta: 0.5, phi: 1.047 };
const DUST_SETTLES = 4; // seconds the dust keeps drifting after the last movement
const GLIDE = { seconds: 0.1, fastest: 4, memory: 80 }; // how long, radians per second, ms of the drag that count
const ROTOR_VIEW = { target: new THREE.Vector3(-0.015, 0.09, -0.07), theta: 0.25, phi: 0.72, distance: 0.42 };

// Points on the model: node they follow, place on that node, and what a tap does.
const POINTS = [
  { id: 'lid', on: 'Case_Lid', at: [0.06, 0, 0.349], atClosed: [0, 0.047, 0.17], open: 'Open lid', close: 'Close lid' },
  { id: 'flap', on: 'Case_Flap', at: [-0.08, 0.055, 0.001], open: 'Open front', close: 'Close front' },
  { id: 'cover', on: 'Cover', at: [-0.085, 0.003, 0.13], open: 'Lift cover', close: 'Lower cover', when: (now) => now.lid > 0.6 },
  { id: 'rotors', on: 'Enigma', at: [-0.014, 0.115, -0.075], open: 'Look at rotors', close: 'Step back', when: (now) => now.cover > 0.6 },
];
const TAP_PARTS = { Case_Lid: 'lid', Case_Flap: 'flap', Cover: 'cover' };

export function createViewer(stage, pointLayer, { onChange, onIntro = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
  const machine = new MachineState();
  let model = null;
  let standIn = createStandIn();
  scene.add(standIn);
  let hits = null;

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
  let freeAspect = 1; // of the part of the stage the menu leaves free
  let flight = null;
  let rotorView = false;
  let spin = null;
  let intro = null;
  let dustTime = 0;
  let modelChanged = true;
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
    if (intro.loaded && intro.lamp >= LAMP_SECONDS) {
      if (!intro.open) {
        machine.setAll(true);
        changed();
      }
      intro.open += step;
    }
    if (tableLevel !== null && tableLevel < 1) {
      tableLevel = Math.min(1, tableLevel + dt / 0.5);
      room.showTable(tableLevel);
    }
    room.setLevels(introLevels(intro));
    const view = currentView();
    if (intro.placed) intro.zoom = THREE.MathUtils.clamp(intro.zoom * (view.distance / intro.placed), 0.6, 1.4);
    intro.placed = homeDistance() * (intro.calm ? 1 : introDistance(intro)) * intro.zoom;
    place({ ...view, distance: intro.placed });
    if (intro.open >= OPEN_SECONDS) endIntro();
  }

  function endIntro() {
    intro = null;
    if (tableLevel !== null) room.showTable(tableLevel = 1);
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
    const run = { dark: 0, lamp: 0, open: 0, loaded: false, skipped: false, calm, zoom: 1, placed: 0 };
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

  function draw(time) {
    frame = 0;
    const dt = last ? Math.min((time - last) / 1000, 0.05) : 1 / 60;
    last = time;
    updateIntro(dt);
    updateFlight(dt);
    updateGlide(dt);
    if (spin) spin(time);
    const moving = machine.update(reducedMotion.matches ? 10 : dt);
    if (machine.moved || modelChanged) {
      renderer.shadowMap.needsUpdate = true;
      room.setFill(machine.now.cover);
    }
    modelChanged = false;
    const turned = controls.update() || viewMoved;
    viewMoved = false;
    // Dust hangs still at rest, so an idle page draws nothing.
    dustTime = moving || turned || flight || spin || intro ? DUST_SETTLES : Math.max(0, dustTime - dt);
    if (reducedMotion.matches && !intro) dustTime = 0;
    if (!effects) dustTime = 0;
    if (dustTime) room.moveDust(dt * Math.min(1, dustTime / 2));
    renderer.render(scene, camera);
    renderer.domElement.style.visibility = '';
    placePoints();
    for (const listener of frameListeners) listener(time);
    if (moving || turned || flight || spin || intro || dustTime) invalidate();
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
      const shown = !when || when(machine.now);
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
    const name = hits.at(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), camera);
    return name === 'Enigma' ? null : name;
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
    if (intro || event.pointerType !== 'mouse' || event.buttons || event.target !== renderer.domElement) return;
    stage.classList.toggle('can-tap', Boolean(partUnder(event.clientX, event.clientY)));
  });
  stage.addEventListener('pointerdown', () => { flight = glide = null; }, true);
  stage.addEventListener('wheel', () => { flight = null; }, { capture: true, passive: true });
  controls.addEventListener('start', () => { trail = []; stage.classList.add('rotating'); invalidate(); });
  controls.addEventListener('end', () => { stage.classList.remove('rotating'); startGlide(); });
  controls.addEventListener('change', () => {
    viewMoved = true;
    if (trail) {
      const { theta, phi } = currentView();
      trail.push({ time: performance.now(), theta, phi });
      if (trail.length > 60) trail.shift();
    }
    invalidate();
  });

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
    if (intro) intro.placed = 0; // a new size is not a zoom by the visitor
    place(sized ? { ...currentView(), distance: rotorView ? currentView().distance : homeDistance() * zoom } : HOME);
    sized = true;
    invalidate();
  }).observe(stage);

  // Scrolled away or covered by another page: stop drawing altogether.
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    last = 0;
    invalidate();
  }).observe(stage);

  // Phones may take the graphics context away from a hidden tab. three.js uploads
  // the model again by itself; what was rendered once has to be rendered again.
  renderer.domElement.addEventListener('webglcontextrestored', () => {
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
    for (const texture of textures) {
      renderer.initTexture(texture);
      await nextFrame();
    }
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
    room.setTable(...textures);
    tableLevel = intro ? 0 : 1;
    room.showTable(tableLevel);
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

  async function setMachine(root) {
    tuneMaterials(root);
    await warmUp(root);
    scene.remove(standIn);
    if (model) scene.remove(model);
    model = root;
    scene.add(root);
    machine.bind(root);
    hits = createHitAreas(root);
    for (const point of points) point.node = root.name === point.on ? root : root.getObjectByName(point.on);
    modelChanged = true;
    changed();
  }

  function setQuality({ pixelRatio, shadows, effects: showEffects }) {
    if (pixelRatio !== undefined) renderer.setPixelRatio(Math.min(pixelRatio, 2));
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
    setTable,
    setMachine,
    setQuality,
    // Shows one frozen moment of the intro, for tuning it.
    previewIntro(dark, lamp = 0, open = 0) {
      if (!intro) this.playIntro();
      Object.assign(intro, { dark, lamp, open, zoom: 1, placed: 0 });
      this.setActive(false);
      updateIntro(0);
      controls.update();
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
    },
    // One picture from a given place, for screenshots.
    still({ target, ...view }) {
      place({ ...view, target: new THREE.Vector3(...target) });
      controls.update();
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
    },
    stillRotors() {
      place(ROTOR_VIEW);
      controls.update();
      room.setFill(machine.now.cover);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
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

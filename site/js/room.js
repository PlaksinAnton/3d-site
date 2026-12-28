// The dark room around the machine: a plank table, one lamp above it, a light behind,
// a blurred dugout in the distance and dust in the air.
import * as THREE from 'three';

const DUST_COUNT = 260;

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function texture(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function contactShadow() {
  return texture(128, 128, (ctx) => {
    ctx.shadowColor = 'rgba(0,0,0,.85)';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#000';
    ctx.fillRect(24, 24, 80, 80);
  });
}

const TABLE = [1.7, 0.045, 1.15]; // metres
const TABLE_TINT = 0x6c665f; // darkens the raw wood

function createTable() {
  // One picture for the whole top. The edges show a strip of it in the same scale.
  const geometry = new THREE.BoxGeometry(...TABLE);
  const { uv, normal } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    if (normal.getY(i) === 0) uv.setY(i, uv.getY(i) * (TABLE[1] / TABLE[2]));
  }
  // Old dry planks. Nearly no shine, or in low light the whole top glows like a sheet of
  // plastic. Only the pale, worn fibres are a little smoother.
  const material = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 1, specularIntensity: 0.35 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_MAP
        roughnessFactor = mix(1.0, 0.55, smoothstep(0.25, 0.6, dot(sampledDiffuseColor.rgb, vec3(0.4, 0.5, 0.1))));
      #endif`);
  };
  const table = new THREE.Mesh(geometry, material);
  table.name = 'Table';
  table.position.set(0, -0.0225, 0.02);
  table.receiveShadow = true;

  // Soft darkness where the case meets the table: cheap, and it takes the weight.
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.52).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: contactShadow(), transparent: true, depthWrite: false }),
  );
  contact.position.set(0, 0.0235, -0.028);
  table.add(contact);
  return table;
}

// Painted once, already out of focus: timber posts, plank walls, two far lights.
function createBackdrop() {
  const random = seeded(23);
  const small = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const ctx = small.getContext('2d');
  ctx.fillStyle = '#1e1c17';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 40; y < 200; y += 14) {
    ctx.fillStyle = random() > 0.5 ? '#2d2a23' : '#171612';
    ctx.fillRect(0, y, 512, 12);
  }
  for (let x = 12; x < 512; x += 64) {
    ctx.fillStyle = '#46331f';
    ctx.fillRect(x + random() * 14, 30, 13, 180);
    ctx.fillStyle = '#0a0603';
    ctx.fillRect(x + 27, 30, 8, 180);
  }
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(0, 36, 512, 12);
  for (const [x, y, radius, alpha, core, rim] of [[150, 96, 60, 0.42, '249,157,27', '150,84,30'], [392, 92, 60, 0.24, '160,168,158', '80,86,78']]) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(${core},${alpha})`);
    glow.addColorStop(0.3, `rgba(${rim},${alpha * 0.45})`);
    glow.addColorStop(1, `rgba(${rim},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 256);
  }
  // Scaling down and up blurs in every browser; canvas filters do not exist in Safari.
  const tiny = Object.assign(document.createElement('canvas'), { width: 64, height: 32 });
  tiny.getContext('2d').drawImage(small, 0, 0, 64, 32);
  const map = texture(512, 256, (out, w, h) => {
    out.imageSmoothingQuality = 'high';
    out.drawImage(tiny, 0, 0, w, h);
    const fade = out.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(5,4,3,1)');
    fade.addColorStop(0.35, 'rgba(5,4,3,0)');
    fade.addColorStop(0.55, 'rgba(5,4,3,.1)');
    fade.addColorStop(0.8, 'rgba(5,4,3,1)');
    out.fillStyle = fade;
    out.fillRect(0, 0, w, h);
  });
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(14, 40, 24),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, toneMapped: false, depthWrite: false }),
  );
  backdrop.renderOrder = -2;
  return backdrop;
}

function softDot(stops) {
  return texture(128, 128, (ctx) => {
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of stops) glow.addColorStop(at, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
  });
}

function createDust() {
  const random = seeded(5);
  const positions = new Float32Array(DUST_COUNT * 3);
  const colors = new Float32Array(DUST_COUNT * 3);
  const drift = [];
  // Thickest near the lamp's cone, thinning out, so it reads as dust and not as stars.
  const spread = () => (random() + random() + random() - 1.5) * 0.75;
  for (let i = 0; i < DUST_COUNT; i++) {
    positions[i * 3] = spread();
    positions[i * 3 + 1] = 0.02 + random() * 0.75;
    positions[i * 3 + 2] = spread();
    colors.fill(0.12 + 0.88 * random() ** 3, i * 3, i * 3 + 3);
    drift.push([random() * 6.28, 0.004 + random() * 0.012, 0.3 + random() * 0.7]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dust = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: softDot([[0, 1], [0.4, 0.5], [1, 0]]), color: 0xffcf8a, size: 0.012, vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dust.frustumCulled = false;
  let clock = 0;
  dust.userData.move = (dt) => {
    clock += dt;
    for (let i = 0; i < DUST_COUNT; i++) {
      const [phase, speed, rate] = drift[i];
      positions[i * 3] += Math.sin(clock * rate + phase) * speed * dt;
      positions[i * 3 + 1] -= speed * 0.5 * dt;
      positions[i * 3 + 2] += Math.cos(clock * rate * 0.8 + phase) * speed * dt;
      if (positions[i * 3 + 1] < 0.01) positions[i * 3 + 1] = 0.75;
    }
    geometry.attributes.position.needsUpdate = true;
  };
  return dust;
}

// What metal and glass reflect: this room, not a photo studio. A warm lamp above,
// timber-dark walls and a pale slit far behind.
function createReflections(renderer) {
  const scene = new THREE.Scene();
  const glow = (color, strength) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
  const panel = (material, width, height, position) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x2a241c, side: THREE.BackSide })));
  panel(glow(0x4a2f18, 1), 10, 10, [0, -2.9, 0]); // table and floor
  panel(glow(0xffd29a, 14), 1.5, 1.5, [0.6, 2.8, 0.9]);
  panel(glow(0xf0a050, 1.6), 2.5, 1.6, [-4.6, 0.8, 1.6]);
  panel(glow(0xc3cbc4, 2.2), 0.8, 3, [2.4, 0.6, -4.7]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture: map } = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  return map;
}

export function createRoom(scene, renderer) {
  scene.environment = createReflections(renderer);

  const lamp = new THREE.SpotLight(0xffd29a, 0, 3.2, 0.42, 1, 1.6);
  lamp.position.set(0.22, 1.25, 0.34);
  lamp.target.position.set(0, 0.04, 0.02);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, { near: 0.5, far: 2 });
  lamp.shadow.normalBias = 0.004;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 5;

  // Cold light from far behind the scene. It has no visible source: only edges catch it.
  const back = new THREE.DirectionalLight(0xb9c4cc, 0);
  back.position.set(-0.5, 0.3, -1);
  const backSide = new THREE.DirectionalLight(0xb9c4cc, 0);
  backSide.position.set(1, 0.22, -0.55);

  const backdrop = createBackdrop();
  const dust = createDust();
  const table = createTable();
  scene.add(table, lamp, lamp.target, back, backSide, backdrop, dust);

  let roomLevel = 0;
  let fill = 0;
  const showFill = () => { scene.environmentIntensity = 0.5 * roomLevel * (1 + 3 * fill); };

  return {
    moveDust: dust.userData.move,
    // Every level is 0..1.
    setLevels({ lamp: lampLevel, back: backLevel, room, dust: dustLevel }) {
      lamp.intensity = 11 * lampLevel;
      back.intensity = 1.9 * backLevel;
      backSide.intensity = 1.3 * backLevel;
      backdrop.material.color.setScalar(room);
      roomLevel = room;
      showFill();
      dust.material.opacity = dustLevel;
    },
    // 'high', 'low' or 'off'
    setShadows(level) {
      lamp.castShadow = level !== 'off';
      const size = level === 'high' ? 2048 : 1024;
      if (lamp.shadow.mapSize.x === size) return;
      lamp.shadow.mapSize.set(size, size);
      lamp.shadow.map?.dispose();
      lamp.shadow.map = null;
    },
    // The raised cover keeps the lamp off the rotors, so the room gives more light there.
    setFill(level) {
      fill = level;
      showFill();
    },
    // 0..1: it comes out of the dark instead of popping up.
    showTable(level) { table.material.color.set(TABLE_TINT).multiplyScalar(level); },
    // Until its pictures are here the table stays black, which nobody sees in the dark.
    setTable(map, normalMap) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = normalMap.anisotropy = 16;
      table.material.map = map;
      table.material.normalMap = normalMap;
      table.material.normalScale.setScalar(1.6);
      table.material.needsUpdate = true;
    },
    setEffects(on) { dust.visible = on; },
    // The reflections exist only on the graphics card and are lost with its context.
    restore() { scene.environment = createReflections(renderer); },
  };
}

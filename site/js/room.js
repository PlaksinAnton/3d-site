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

function createTable() {
  const random = seeded(11);
  const map = texture(1024, 1024, (ctx, w, h) => {
    const planks = 7;
    for (let p = 0; p < planks; p++) {
      const y = (p * h) / planks;
      const tone = 44 + random() * 16;
      ctx.fillStyle = `rgb(${tone + 12}, ${tone - 6}, ${tone - 24})`;
      ctx.fillRect(0, y, w, h / planks);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, w, h / planks);
      ctx.clip();
      for (let i = 0; i < 90; i++) {
        const gy = y + random() * (h / planks);
        ctx.strokeStyle = random() > 0.35 ? 'rgba(16,8,3,.2)' : 'rgba(150,104,62,.07)';
        ctx.lineWidth = 0.5 + random() * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.3, gy + random() * 14 - 7, w * 0.7, gy + random() * 14 - 7, w, gy);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(6,3,1,.9)';
      ctx.fillRect(0, y, w, 4);
    }
  });
  map.anisotropy = 8;
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.045, 1.15),
    new THREE.MeshStandardMaterial({ map, roughness: 0.78 }),
  );
  table.name = 'Table';
  table.position.set(0, -0.0225, 0.02);
  table.receiveShadow = true;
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

export function createRoom(scene) {
  const lamp = new THREE.SpotLight(0xffd29a, 0, 3.2, 0.42, 1, 1.6);
  lamp.position.set(0.22, 1.25, 0.34);
  lamp.target.position.set(0, 0.04, 0.02);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, { near: 0.5, far: 2 });
  lamp.shadow.normalBias = 0.002;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 5;

  const back = new THREE.DirectionalLight(0xc9c6b4, 0);
  back.position.set(-0.5, 0.3, -1);

  // Lit air behind the machine: its outline reads against this glow.
  const haze = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softDot([[0, 0.9], [0.25, 0.5], [0.6, 0.12], [1, 0]]), color: 0x6f6a58,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  haze.scale.set(2.3, 1.5, 1);
  haze.renderOrder = -1;

  const backdrop = createBackdrop();
  const dust = createDust();
  scene.add(createTable(), lamp, lamp.target, back, haze, backdrop, dust);

  return {
    moveDust: dust.userData.move,
    // Every level is 0..1.
    setLevels({ lamp: lampLevel, back: backLevel, haze: hazeLevel, room, dust: dustLevel }) {
      lamp.intensity = 11 * lampLevel;
      back.intensity = 1.5 * backLevel;
      haze.material.opacity = hazeLevel;
      backdrop.material.color.setScalar(room);
      scene.environmentIntensity = 0.02 * backLevel + 0.13 * room;
      dust.material.opacity = dustLevel;
    },
    // The glow always stays on the far side of the machine.
    faceCamera(camera) {
      haze.position.set(-camera.position.x, 0, -camera.position.z).normalize().multiplyScalar(1.15).setY(0.2);
    },
  };
}

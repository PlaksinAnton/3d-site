// Stage 2 stand-in for the real model. It uses the node names, hierarchy, pivots and
// metre scale of model/Enigma_I_web.glb, so the GLB can replace it (docs/site-structure.md).
import * as THREE from 'three';

const KEY_ROWS = [
  { letters: 'QWERTZUIO', x: -0.096, keyY: 0.117, keyZ: 0.078, lampZ: 0, socketY: 0.072 },
  { letters: 'ASDFGHJK', x: -0.084, keyY: 0.114, keyZ: 0.098, lampZ: 0.02, socketY: 0.046 },
  { letters: 'PYXCVBNML', x: -0.096, keyY: 0.1115, keyZ: 0.118, lampZ: 0.04, socketY: 0.02 },
];
const KEY_STEP = 0.024;
const LETTERS = KEY_ROWS.flatMap((row) =>
  [...row.letters].map((letter, i) => ({ ...row, letter, x: row.x + i * KEY_STEP })));

// name, position, length of the forward bulge, plugs as [letter, x, y]
const CABLES = [
  ['Cable_1', [-0.006, 0.023, 0.15], 0.032, ['A', -0.078, 0.023], ['M', 0.078, -0.003]],
  ['Cable_2', [-0.006, 0.049, 0.15], 0.04, ['F', -0.006, -0.003], ['T', 0.006, 0.023]],
  ['Cable_3', [-0.06, 0.036, 0.15], 0.047, ['W', -0.012, 0.036], ['X', 0.012, -0.016]],
  ['Cable_4', [0.054, 0.049, 0.15], 0.055, ['G', -0.042, -0.003], ['O', 0.042, 0.023]],
  ['Cable_5', [0.09, 0.023, 0.15], 0.062, ['K', -0.006, 0.023], ['L', 0.006, -0.003]],
  ['Cable_6', [-0.018, 0.023, 0.15], 0.07, ['B', 0.042, -0.003], ['S', -0.042, 0.023]],
];

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function woodTexture() {
  // Fixed seed: the grain looks the same on every load.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const texture = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6b4220';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const y = random() * h;
      ctx.strokeStyle = random() > 0.5 ? 'rgba(35,18,6,.22)' : 'rgba(176,116,58,.16)';
      ctx.lineWidth = 0.5 + random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + random() * 8 - 4, w * 0.6, y + random() * 8 - 4, w, y);
      ctx.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function createMaterials() {
  const standard = (name, options) => Object.assign(new THREE.MeshStandardMaterial(options), { name });
  return {
    wood: standard('Enigma_Wood', { map: woodTexture(), roughness: 0.5 }),
    paint: standard('Enigma_Paint', { color: 0x1b1a18, roughness: 0.55, metalness: 0.35 }),
    parts: standard('Enigma_Parts', { color: 0x0f0e0d, roughness: 0.35, metalness: 0.2 }),
    metal: standard('Metal_Plain', { color: 0xa39c8e, roughness: 0.32, metalness: 0.95 }),
    white: standard('Paint_White', { color: 0xd8cfb8, roughness: 0.6 }),
    glass: standard('Glass_Bulb', { color: 0xf3d9a0, roughness: 0.12, transparent: true, opacity: 0.75 }),
    // Cables fade out before the flap closes, so they do not share a material with fixed parts.
    cable: standard('Enigma_Cable', { color: 0x2b1a10, roughness: 0.7, transparent: true }),
    plug: standard('Enigma_Cable', { color: 0x141210, roughness: 0.4, transparent: true }),
  };
}

export function createPlaceholder() {
  const mat = createMaterials();
  const root = new THREE.Group();
  root.name = 'Enigma';
  root.position.y = 0.004;

  const group = (name, position = [0, 0, 0], parent = root) => {
    const node = new THREE.Group();
    node.name = name;
    node.position.set(...position);
    parent.add(node);
    return node;
  };
  const add = (parent, geometry, material, position = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  // Box given by its min and max corners, like the bounds listed for the GLB nodes.
  const box = (parent, material, min, max) => add(parent,
    new THREE.BoxGeometry(...max.map((v, i) => v - min[i])), material,
    max.map((v, i) => (v + min[i]) / 2));
  // Cylinder lying along the rotor axis (X).
  const drum = (parent, material, radius, width, x = 0, segments = 48) => {
    const geometry = new THREE.CylinderGeometry(radius, radius, width, segments);
    geometry.rotateZ(-Math.PI / 2);
    return add(parent, geometry, material, [x, 0, 0]);
  };

  // Case
  const base = group('Case_Base');
  box(base, mat.wood, [-0.144, -0.004, -0.178], [0.144, 0.006, 0.161]);
  box(base, mat.wood, [-0.144, 0.006, -0.178], [-0.134, 0.108, 0.161]);
  box(base, mat.wood, [0.134, 0.006, -0.178], [0.144, 0.108, 0.161]);
  box(base, mat.wood, [-0.134, 0.006, -0.178], [0.134, 0.108, -0.168]);
  for (const x of [-0.09, 0.09]) box(base, mat.metal, [x - 0.015, 0.09, -0.181], [x + 0.015, 0.11, -0.178]);

  const lid = group('Case_Lid', [0, 0.108, -0.173]);
  box(lid, mat.wood, [-0.145, 0.037, 0], [0.145, 0.045, 0.347]);
  box(lid, mat.wood, [-0.145, 0, 0], [-0.136, 0.037, 0.347]);
  box(lid, mat.wood, [0.136, 0, 0], [0.145, 0.037, 0.347]);
  box(lid, mat.wood, [-0.136, 0, 0.338], [0.136, 0.037, 0.347]);
  box(lid, mat.wood, [-0.136, 0, 0], [0.136, 0.037, 0.008]);
  box(lid, mat.white, [-0.06, 0.0355, 0.12], [0.06, 0.037, 0.24]);
  for (const x of [-0.09, 0.09]) box(lid, mat.metal, [x - 0.01, 0.003, 0.347], [x + 0.01, 0.027, 0.35]);

  const flap = group('Case_Flap', [0, 0, 0.17]);
  box(flap, mat.wood, [-0.14, 0, -0.008], [0.14, 0.1065, 0]);
  for (const x of [-0.09, 0.09]) box(flap, mat.metal, [x - 0.01, 0.086, 0], [x + 0.01, 0.104, 0.003]);

  // Body
  const chassis = group('Chassis');
  box(chassis, mat.paint, [-0.128, 0.009, -0.16], [0.128, 0.013, 0.128]);
  box(chassis, mat.paint, [-0.128, 0.013, -0.16], [-0.124, 0.095, 0.056]);
  box(chassis, mat.paint, [0.124, 0.013, -0.16], [0.128, 0.095, 0.056]);
  box(chassis, mat.paint, [-0.124, 0.013, -0.16], [0.124, 0.095, -0.157]);
  box(chassis, mat.paint, [-0.124, 0.013, 0.056], [0.124, 0.09, 0.128]);
  for (const x of [-0.108, 0.064]) box(chassis, mat.metal, [x - 0.002, 0.013, -0.09], [x + 0.002, 0.075, -0.06]);

  box(group('Keyboard_Plate'), mat.paint, [-0.128, 0.09, 0.058], [0.128, 0.0965, 0.136]);
  const plugboard = group('Plugboard');
  box(plugboard, mat.parts, [-0.125, 0.011, 0.129], [0.125, 0.089, 0.136]);
  const socket = new THREE.CylinderGeometry(0.0028, 0.0028, 0.002, 12).rotateX(Math.PI / 2);
  for (const { x, socketY } of LETTERS) {
    add(plugboard, socket, mat.metal, [x, socketY + 0.006, 0.1365]);
    add(plugboard, socket, mat.metal, [x, socketY - 0.006, 0.1365]);
  }
  box(group('Lamp_Board'), mat.parts, [-0.12, 0.08, -0.013], [0.12, 0.084, 0.053]);
  const wiring = group('Wiring');
  for (let i = 0; i < 9; i++) {
    const x = -0.096 + i * KEY_STEP;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x, 0.078, 0.02), new THREE.Vector3(x, 0.02, 0), new THREE.Vector3(x * 0.6, 0.025, -0.02));
    add(wiring, new THREE.TubeGeometry(curve, 10, 0.0012, 5), mat.cable.clone());
  }

  const battery = group('Battery_Box');
  box(battery, mat.wood, [0.075, 0.015, -0.153], [0.121, 0.094, -0.078]);
  box(group('Battery_Lid', [0.098, 0.097, -0.156], battery), mat.metal, [-0.025, -0.003, 0], [0.025, -0.001, 0.08]);

  // Keys and lamps
  const cell = 128;
  const keyFaces = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: canvasTexture(cell * 26, cell, (ctx) => {
      ctx.fillStyle = '#12100e';
      ctx.fillRect(0, 0, cell * 26, cell);
      ctx.fillStyle = '#f0e2c0';
      ctx.font = '600 72px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      LETTERS.forEach(({ letter }, i) => ctx.fillText(letter, (i + 0.5) * cell, cell / 2 + 4));
    }),
  });
  const cap = new THREE.CylinderGeometry(0.0078, 0.0082, 0.005, 28).translate(0, -0.0027, 0);
  const stem = new THREE.CylinderGeometry(0.002, 0.002, 0.03, 8).translate(0, -0.02, 0);
  const rim = new THREE.TorusGeometry(0.0074, 0.0007, 6, 28).rotateX(Math.PI / 2);
  const bulb = new THREE.SphereGeometry(0.005, 16, 10).translate(0, 0.007, 0);
  LETTERS.forEach(({ letter, x, keyY, keyZ, lampZ }, i) => {
    const key = group(`Key_${letter}`, [x, keyY, keyZ]);
    add(key, cap, mat.parts);
    add(key, stem, mat.metal);
    add(key, rim, mat.metal);
    const face = new THREE.CircleGeometry(0.007, 24).rotateX(-Math.PI / 2);
    const uv = face.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + i) / 26);
    add(key, face, keyFaces, [0, 0.0002, 0]);
    add(group(`Lamp_${letter}`, [x, 0.083, lampZ]), bulb, mat.glass);
  });

  // Rotors: a full turn is 26 steps, so the ring carries 26 numbers.
  const ringTexture = canvasTexture(2080, 80, (ctx, w, h) => {
    ctx.fillStyle = '#d8cfb8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#17130e';
    ctx.font = '700 46px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 26; i++) {
      ctx.save();
      ctx.translate((i + 0.5) * 80, h / 2);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(String(i + 1).padStart(2, '0'), 0, 0);
      ctx.restore();
    }
  });
  const ringMaterial = new THREE.MeshStandardMaterial({ map: ringTexture, roughness: 0.6 });
  const wheelShape = new THREE.Shape();
  for (let i = 0; i <= 104; i++) {
    const angle = (i / 104) * Math.PI * 2;
    const radius = i % 4 < 2 ? 0.05 : 0.0475;
    wheelShape[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  const wheel = new THREE.ExtrudeGeometry(wheelShape, { depth: 0.005, bevelEnabled: false })
    .translate(0, 0, -0.0025).rotateY(Math.PI / 2);
  for (const [name, x] of [['Rotor_Left', -0.052], ['Rotor_Middle', -0.014], ['Rotor_Right', 0.024]]) {
    const rotor = group(name, [x, 0.063, -0.075]);
    drum(rotor, mat.parts, 0.034, 0.03, 0);
    drum(rotor, ringMaterial, 0.0372, 0.013, -0.004, 78);
    add(rotor, wheel, mat.metal, [0.009, 0, 0]);
  }
  const reflector = group('Reflector', [-0.086, 0.063, -0.075]);
  drum(reflector, mat.metal, 0.0365, 0.022);
  drum(group('Entry_Disc', [0.05, 0.063, -0.075]), mat.parts, 0.036, 0.013);
  drum(group('Spindle', [0, 0.063, -0.075]), mat.metal, 0.006, 0.19, -0.021, 20);

  // Cover: a plate with slots for the thumbwheels, small windows and the letter film.
  const cover = group('Cover', [0, 0.101, -0.158]);
  const plate = new THREE.Shape([[-0.124, 0], [0.124, 0], [0.124, -0.212], [-0.124, -0.212]].map((p) => new THREE.Vector2(...p)));
  const hole = (x0, z0, x1, z1) => plate.holes.push(
    new THREE.Path([[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]].map((p) => new THREE.Vector2(...p))));
  for (const x of [-0.052, -0.014, 0.024]) {
    hole(x + 0.005, 0.046, x + 0.013, 0.12);
    hole(x - 0.011, 0.076, x + 0.003, 0.09);
  }
  const plateGeometry = new THREE.ExtrudeGeometry(plate, { depth: 0.002, bevelEnabled: false }).rotateX(-Math.PI / 2);
  add(cover, plateGeometry, mat.paint);
  const film = group('Letter_Film', [0, 0, 0.178], cover);
  const filmTexture = canvasTexture(1856, 480, (ctx, w, h) => {
    ctx.fillStyle = '#0d0c0b';
    ctx.fillRect(0, 0, w, h);
    ctx.font = '600 74px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { letter, x, lampZ } of LETTERS) {
      const px = ((x + 0.116) / 0.232) * w;
      const py = ((lampZ + 0.01) / 0.06) * h;
      ctx.fillStyle = '#b9a77c';
      ctx.beginPath();
      ctx.arc(px, py, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1610';
      ctx.fillText(letter, px, py + 5);
    }
  });
  add(film, new THREE.PlaneGeometry(0.232, 0.06).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: filmTexture, roughness: 0.3 }), [0, 0.0024, 0]);
  const bolt = new THREE.CylinderGeometry(0.005, 0.005, 0.004, 20);
  add(group('Bolt_L', [-0.112, 0.003, 0.14], cover), bolt, mat.metal);
  add(group('Bolt_R', [0.112, 0.003, 0.14], cover), bolt, mat.metal);
  const power = group('Power_Panel', [0.1, 0.003, 0.09], cover);
  box(power, mat.metal, [-0.02, -0.001, -0.026], [0.02, 0.001, 0.026]);
  add(group('Power_Switch', [0, 0.001, 0], power), new THREE.CylinderGeometry(0.007, 0.008, 0.007, 20), mat.parts, [0, 0.0035, 0]);

  // Plugboard cables
  const plugBody = new THREE.BoxGeometry(0.011, 0.025, 0.018).translate(0, -0.001, 0.004);
  for (const [name, position, bulge, a, b] of CABLES) {
    const cable = group(name, position);
    for (const [letter, x, y] of [a, b]) add(group(`Plug_${letter}`, [x, y, -0.006], cable), plugBody, mat.plug);
    const low = Math.min(a[2], b[2]) - 0.022;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a[1], a[2], 0.004), new THREE.Vector3(a[1] * 0.8 + b[1] * 0.2, (a[2] + low) / 2, bulge * 0.8),
      new THREE.Vector3(a[1] * 0.2 + b[1] * 0.8, (b[2] + low) / 2, bulge * 0.8), new THREE.Vector3(b[1], b[2], 0.004),
    ]);
    add(cable, new THREE.TubeGeometry(curve, 32, 0.0024, 8), mat.cable);
  }
  return root;
}

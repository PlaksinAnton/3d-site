// The table: seven separate planks on a frame with four legs, and the floor it stands on.
// The top of the planks is y = 0 where the machine stands. One mesh, one material.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';

const LENGTH = 1.7;
const THICK = 0.036;
const GAP = 0.0035;
const CENTRE_Z = 0.02;
const FLOOR = -0.75;
// The sheet (tools/table.py): rows where one photographed board ends and the next begins.
const SHEET = 3600;
const ROWS = [14, 560, 1024, 1520, 1938, 2358, 2852, 3262];
const ROW_METRES = 1.5 / 4096;
const END_GRAIN = [3290, 3590];
const TINT = 0x6c665f; // darkens the raw wood

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Smooth random curve, -1..1.
function wave(random) {
  const parts = [1, 2.3, 4.9, 11].map((rate) => [rate * (0.8 + 0.4 * random()), random() * 6.28, 1 / rate ** 0.6]);
  return (x) => parts.reduce((sum, [rate, phase, size]) => sum + Math.sin(x * rate * 6.28 + phase) * size, 0) / 2;
}

const ramp = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
// 0 where the machine and its open front stand, so nothing there rises or sinks; 1 further out.
const away = (x, z) => Math.max(ramp(0.17, 0.32, Math.abs(x)), ramp(0.2, 0.34, Math.abs(z - 0.05)));

function builder() {
  const position = [];
  const uv = [];
  const color = [];
  const index = [];
  return {
    point(x, y, z, u, v, light) {
      position.push(x, y, z);
      uv.push(u, v);
      color.push(light, light, light);
      return position.length / 3 - 1;
    },
    quad(a, b, c, d) { index.push(a, b, c, a, c, d); },
    finish() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

const row = (pixel) => 1 - pixel / SHEET;

// A sawn plank with worn, uneven edges. Its cross-section is swept along x.
function plank(number, zFrom, zTo, random) {
  const build = builder();
  const width = zTo - zFrom;
  const [top, bottom] = [ROWS[number], ROWS[number + 1]];
  const bend = wave(random);
  const wear = [wave(random), wave(random)];
  const edge = [wave(random), wave(random)];
  const sink = 0.0022 * random();
  const cup = 0.0012 * (random() - 0.3);
  const from = -LENGTH / 2 + 0.012 * random();
  const to = LENGTH / 2 - 0.012 * random();
  const steps = 110;
  // Across the plank: side, three points around the worn corner, the flat, and the same back.
  const across = [[0, -THICK], [0, -0.008], [0, 0.45], [0.35, 0.12], [1, 0], ...[0.14, 0.32, 0.5, 0.68, 0.86].map((t) => [t]), [-1, 0], [-0.35, 0.12], [0, 0.45], [0, -0.008], [0, -THICK]];
  const middle = across.length / 2;
  const rows = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from + (to - from) * t;
    const line = across.map(([a, b], j) => {
      const side = j < middle ? 0 : 1;
      const radius = 0.0028 + 0.0024 * Math.max(0, wear[side](x * 1.7)) + 0.004 * Math.max(0, wear[side](x * 5 + 3) - 0.55);
      const inset = 0.0011 * (1 + edge[side](x * 1.3)); // the saw did not run quite straight
      let z;
      let y;
      if (b === undefined) { z = zFrom + width * a; y = 0; } else {
        z = side ? zTo - inset - Math.abs(a) * radius : zFrom + inset + a * radius;
        y = b < 0 ? b : -b * radius;
      }
      const flat = (z - zFrom) / width;
      if (y > -THICK) y -= away(x, z) * (sink + 0.0009 * (1 + bend(x)) + cup * (2 * flat - 1) ** 2);
      // Sides show the same board a little further in: the grain runs on around the corner.
      const down = b !== undefined && b < 0 ? -b : 0;
      const v = side ? bottom - 6 - ((zTo - z) + down) / ROW_METRES : top + 6 + ((z - zFrom) + down) / ROW_METRES;
      const light = b < -0.02 ? 0.12 : b < 0 ? 0.35 : b > 0.2 ? 0.6 : 1; // little light gets between the planks
      return build.point(x, y, z, 0.004 + 0.992 * t, row(v), light);
    });
    rows.push(line);
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < across.length - 1; j++) build.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    build.quad(rows[i].at(-1), rows[i][0], rows[i + 1][0], rows[i + 1].at(-1)); // underside
  }
  const body = build.finish();

  // Sawn ends: separate points, so the corner stays sharp, and the grain is seen from its end.
  const ends = builder();
  const { position } = body.attributes;
  for (const [line, facing] of [[rows[0], 0], [rows.at(-1), 1]]) {
    const ring = line.map((p) => {
      const [x, y, z] = [position.getX(p), position.getY(p), position.getZ(p)];
      const u = (number + 0.03 + 0.94 * ((z - zFrom) / width)) / 7;
      return ends.point(x, y, z, facing ? u : (2 * number + 1) / 7 - u, row(END_GRAIN[0] + (-y / THICK) * (END_GRAIN[1] - END_GRAIN[0])), 0.85);
    });
    for (let a = 0, b = ring.length - 1; a + 1 < b; a++, b--) {
      if (facing) ends.quad(ring[a], ring[a + 1], ring[b - 1], ring[b]);
      else ends.quad(ring[a], ring[b], ring[b - 1], ring[a + 1]);
    }
  }
  return [body, ends.finish()];
}

// A straight timber of the frame. The grain follows its longest side.
function beam([x0, x1], [y0, y1], [z0, z1], number, lightTop, lightBottom) {
  const geometry = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const { position, normal, uv } = geometry.attributes;
  const size = [x1 - x0, y1 - y0, z1 - z0];
  const long = size.indexOf(Math.max(...size));
  const color = [];
  for (let i = 0; i < position.count; i++) {
    const at = [position.getX(i) - x0, position.getY(i) - y0, position.getZ(i) - z0];
    const facing = [normal.getX(i), normal.getY(i), normal.getZ(i)].findIndex((n) => Math.abs(n) > 0.5);
    const side = [0, 1, 2].filter((axis) => axis !== facing);
    const across = side.find((axis) => axis !== long);
    if (facing === long) uv.setXY(i, (number + 0.1 + at[side[0]] * 4) / 7, row(END_GRAIN[0] + 20 + at[side[1]] * 2000));
    else uv.setXY(i, 0.02 + at[long] / 1.7, row(ROWS[number] + 30 + at[across] / ROW_METRES + facing * 60));
    const light = at[1] > size[1] / 2 ? lightTop : lightBottom;
    color.push(light, light, light);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

function createGeometry() {
  const random = seeded(77);
  const parts = [];
  const widths = ROWS.slice(1).map((end, i) => (end - ROWS[i]) * ROW_METRES);
  const depth = widths.reduce((sum, w) => sum + w + GAP, -GAP);
  let z = CENTRE_Z - depth / 2;
  const edges = [z, z + depth];
  widths.forEach((width, i) => {
    parts.push(...plank(i, z, z + width, random));
    z += width + GAP;
  });
  const under = -THICK - 0.001;
  const [back, front] = [edges[0] + 0.05, edges[1] - 0.05];
  for (const side of [-1, 1]) {
    const x = side * 0.76;
    for (const [i, at] of [back, front].entries()) {
      parts.push(beam([x - 0.036, x + 0.036], [FLOOR, under], [at - 0.036, at + 0.036], 1 + i + (side > 0 ? 2 : 0), 0.3, 0.8)); // leg
    }
    parts.push(beam([x - 0.014, x + 0.014], [under - 0.1, under], [back, front], 5, 0.2, 0.6));
  }
  parts.push(beam([-0.03, 0.03], [under - 0.03, under], [back, front], 3, 0.12, 0.25)); // batten seen through the gaps
  for (const at of [back, front]) parts.push(beam([-0.76, 0.76], [under - 0.1, under], [at - 0.014, at + 0.014], 4, 0.2, 0.6));
  return mergeGeometries(parts);
}

// Darkness where something stands on the wood. The tight dark line right at the edge is what
// tells the eye that it touches; the wide soft part gives it weight.
function contact(width, depth) {
  const margin = 0.07;
  const scale = 1000; // pixels per metre
  const canvas = Object.assign(document.createElement('canvas'), { width: (width + 2 * margin) * scale, height: (depth + 2 * margin) * scale });
  const ctx = canvas.getContext('2d');
  for (const [blur, alpha] of [[90, 0.6], [26, 0.65], [5, 0.8]]) {
    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.shadowBlur = blur;
    ctx.fillRect(margin * scale, margin * scale, width * scale, depth * scale);
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 2 * margin, depth + 2 * margin).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  mesh.position.y = 0.0004;
  return mesh;
}

function createFloor() {
  const geometry = new THREE.CircleGeometry(3.6, 48).rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFar = length(position.xz);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(1.2, 3.5, vFar);');
  };
  const floor = new THREE.Mesh(geometry, material);
  floor.position.y = FLOOR;
  floor.receiveShadow = true;
  floor.renderOrder = -1; // right after the backdrop it fades into
  return floor;
}

export function createTable() {
  // Old dry planks. Nearly no shine, or in low light the whole top glows like a sheet of
  // plastic. Only the pale, worn fibres are a little smoother.
  const material = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 1, specularIntensity: 0.35, vertexColors: true });
  const uFibres = { value: null };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFibres = uFibres;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFibres;').replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        // Close up, fibres and pores finer than the photograph. From afar they average out to nothing.
        float fibre = texture2D(uFibres, vMapUv * vec2(${(LENGTH / 0.16).toFixed(3)}, ${(SHEET * ROW_METRES / 0.16).toFixed(3)})).r - 0.5;
        float endGrain = step(vMapUv.y, ${row(END_GRAIN[0] - 10).toFixed(4)});
        diffuseColor.rgb *= 1.0 + 1.5 * fibre * (1.0 - endGrain);
      #endif`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_MAP
        roughnessFactor = mix(1.0, 0.55, smoothstep(0.25, 0.6, dot(sampledDiffuseColor.rgb, vec3(0.4, 0.5, 0.1))));
      #endif`);
  };
  const top = new THREE.Mesh(createGeometry(), material);
  top.name = 'Table';
  top.castShadow = top.receiveShadow = true;
  const underCase = contact(0.274, 0.325);
  underCase.position.z = -0.0045; // the closed front hangs a little above the table, ahead of the case
  const underFlap = contact(0.274, 0.093);
  underFlap.position.z = 0.2105;
  underFlap.visible = false;
  const floor = createFloor();
  const group = new THREE.Group();
  group.add(top, underCase, underFlap, floor);

  return {
    group,
    // Until its pictures are here the table stays black, which nobody sees in the dark.
    setPictures(map, normalMap, fibres, floorMap) {
      map.colorSpace = floorMap.colorSpace = THREE.SRGBColorSpace;
      fibres.wrapS = fibres.wrapT = THREE.RepeatWrapping;
      uFibres.value = fibres;
      map.anisotropy = normalMap.anisotropy = fibres.anisotropy = floorMap.anisotropy = 8;
      floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping;
      floorMap.repeat.set(2.4, 2.4); // the photograph shows three metres
      material.map = map;
      material.normalMap = normalMap;
      material.normalScale.setScalar(1.6);
      floor.material.map = floorMap;
      material.needsUpdate = floor.material.needsUpdate = true;
    },
    // 0..1: it comes out of the dark instead of popping up.
    show(level) {
      material.color.set(TINT).multiplyScalar(level);
      floor.material.color.set(0x4a443e).multiplyScalar(level);
    },
    // How flat the front of the case lies on the table, 0..1.
    setFlap(open) {
      underFlap.material.opacity = ramp(0.8, 1, open);
      underFlap.visible = open > 0.8;
    },
  };
}

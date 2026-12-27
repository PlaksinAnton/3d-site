// Builds site/assets/enigma-{mobile,desktop,outline}.glb from model/Enigma_I_web.glb.
// See docs/model-pipeline.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { BODY, MOVING, bounds, readSource } from './source.mjs';
import { buildLabels, isText } from './labels.mjs';
import { dropTriangles, join, simplify, simplifyTube } from './simplify.mjs';
import { coverage, readPixels, repairNormals, shrink, toKtx2 } from './textures.mjs';

const ASSETS = new URL('../../site/assets/', import.meta.url).pathname;
mkdirSync(ASSETS, { recursive: true });
const HIDDEN = JSON.parse(readFileSync(new URL('hidden.json', import.meta.url)));
const only = process.argv[2]; // build one file: mobile, desktop or outline

const VARIANTS = {
  // error: allowed distance from the source surface, in mm
  // precise: textures kept in the larger, more exact format
  mobile: { size: 1024, error: 0.085, precise: ['Enigma_Parts_BaseColor'], color: 255, orm: 128, normal: 160, label: 200, uvBits: 13 },
  desktop: { size: 2048, error: 0.04, precise: ['Enigma_Parts_BaseColor', 'Enigma_Parts_ORM'], color: 255, orm: 160, normal: 200, label: 200, uvBits: 14 },
};

// Parts that are thin, round or deep inside take more.
const COARSER = [
  [/^Key_.*Metal_Plain/, 6], // springs under the keyboard plate
  [/^Wiring/, 2.5], [/Metal_Plain/, 2], [/Glass/, 2], [/Enigma_Cable/, 1.5],
];
const factor = (id) => COARSER.find(([pattern]) => pattern.test(id))?.[1] ?? 1;

// Plain colours move into free places of the parts atlas, so they need no draw calls of their own.
const PLAIN = {
  Metal_Plain: { color: [0.5, 0.49, 0.47], orm: [1, 0.3, 1] },
  Wire_Red: { color: [0.3, 0.03, 0.02], orm: [1, 0.6, 0] },
  Wire_Grey: { color: [0.13, 0.12, 0.11], orm: [1, 0.65, 0] },
};
const SWATCH = 128;
const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

const source = await readSource();
// The rotors differ only in how far the ring of numbers is turned, so all three use the mesh of the right one.
const STEP = (2 * Math.PI) / 26;
const ringTurn = Object.fromEntries(['Rotor_Left', 'Rotor_Middle', 'Rotor_Right'].map((name) => [name, ringTurnOf(name)]));
const used = source.parts.filter((part) => !/^Rotor_(Left|Middle)$/.test(part.group));
const labels = buildLabels(used);
// The cables stay whole: they hang in the light and their undersides are needed for the shadow.
const solid = used.filter((part) => !isText(part)).map((part) => (part.material === 'Enigma_Cable' ? part : dropTriangles(part, HIDDEN[part.id])));

function ringTurnOf(name) {
  // A digit is known by its triangle count, its place by the step on the ring.
  const ring = (group) => {
    const steps = Array.from({ length: 26 }, () => 0);
    for (const part of source.parts.filter((p) => p.group === group && isText(p))) {
      let y = 0, z = 0;
      for (let i = 0; i < part.position.length; i += 3) { y += part.position[i + 1]; z += part.position[i + 2]; }
      steps[(Math.round(Math.atan2(z, y) / STEP) + 26) % 26] += part.index.length;
    }
    return steps;
  };
  const from = ring('Rotor_Right'), to = ring(name);
  const turn = from.findIndex((_, k) => from.every((count, i) => count === to[(i + k) % 26]));
  if (turn < 0) throw new Error(`${name} has another ring of numbers`);
  return turn * STEP;
}

const original = Object.fromEntries(source.document.getRoot().listTextures().map((t) => [t.getName(), t.getImage()]));
const ATLASES = ['Enigma_Wood', 'Enigma_Paint', 'Enigma_Parts'];
const masks = Object.fromEntries(ATLASES.map((name) => [name, coverage(solid.filter((part) => part.material === name), 4096)]));
const swatches = placeSwatches(masks.Enigma_Parts);
const shadingMasks = {}; // for shading and metal only: some brass that is in view is as dark as the contacts
for (const name of ATLASES) shadingMasks[name] = skipContacts(masks[name].slice(), await readPixels(original[`${name}_ORM`]));
for (const part of solid) if (PLAIN[part.material]) {
  part.source = part.material;
  part.material = 'Enigma_Parts';
  const { x, y } = swatches[part.source];
  for (let i = 0; i < part.uv.length; i += 2) { part.uv[i] = (x + SWATCH / 2) / 4096; part.uv[i + 1] = (y + SWATCH / 2) / 4096; }
}

// Where parts touch, the source has dull dirt with no light at all. Nobody sees it, but in a smaller texture
// it creeps out as torn light patches. It is filled from around, unless a whole area is like that.
function skipContacts(mask, { data }) {
  const BLOCK = 64;
  for (let y = 0; y < 4096; y += BLOCK) for (let x = 0; x < 4096; x += BLOCK) {
    const dark = [];
    let lit = 0;
    for (let j = y; j < y + BLOCK; j++) for (let i = x; i < x + BLOCK; i++) {
      const p = j * 4096 + i;
      if (!mask[p]) continue;
      const shade = data[p * 3], metal = data[p * 3 + 2];
      if (shade < 60 || (metal > 30 && metal < 225)) dark.push(p); else lit++; // half metal is the rim of the dirt
    }
    if (lit > dark.length / 4) for (const p of dark) mask[p] = 0;
  }
  return mask;
}

function placeSwatches(mask) {
  const found = {}, names = Object.keys(PLAIN);
  for (let y = 0; y < 4096 && names.length; y += SWATCH) for (let x = 0; x < 4096 && names.length; x += SWATCH) {
    let empty = true;
    for (let j = 0; j < SWATCH && empty; j++) for (let i = 0; i < SWATCH; i++) if (mask[(y + j) * 4096 + x + i]) { empty = false; break; }
    if (!empty) continue;
    found[names.shift()] = { x, y };
    for (let j = 0; j < SWATCH; j++) mask.fill(1, (y + j) * 4096 + x, (y + j) * 4096 + x + SWATCH);
  }
  if (names.length) throw new Error('No room for plain colours');
  return found;
}

function paintSwatches({ data }, kind) {
  for (const [name, { x, y }] of Object.entries(swatches)) {
    const { color, orm } = PLAIN[name];
    const value = { BaseColor: color.map(srgb), ORM: orm.map((v) => Math.round(v * 255)), Normal: [128, 128, 255] }[kind];
    for (let j = 0; j < SWATCH; j++) for (let i = 0; i < SWATCH; i++) data.set(value, ((y + j) * 4096 + x + i) * 3);
  }
}

// The source wood is evenly half glossy (0.46 to 0.51), which reads as plastic in a cold side light.
function roughenWood({ data }) {
  for (let i = 1; i < data.length; i += 3) {
    data[i] = Math.max(110, Math.min(235, 158 + (data[i] - 123)));
    data[i + 1] = data[i]; // wood is never metal, and the texture packs better when channels agree
  }
}

// ETC1S lets all channels of a small block rise and fall together, so strong contact shading
// would pull the metal value down with it. Metal keeps a third of that shading.
function calmMetalShade({ data }) {
  for (let i = 0; i < data.length; i += 3) if (data[i + 2] > 128) data[i] = 170 + data[i] / 3;
}

// Stretches every channel to the full range and returns the factors that undo it in the material.
// Wood uses little blue, and ETC1S has only 32 steps per channel: stretched, the steps stay invisible.
function balance({ data }, mask) {
  const linear = Float64Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return [0, 1, 2].map((channel) => {
    const count = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) { count[data[i * 3 + channel]]++; total++; }
    let top = 255;
    for (let above = 0; top > 1 && (above += count[top]) < total * 0.001; top--);
    const table = Array.from(linear, (v) => Math.min(255, srgb(v / linear[top])));
    for (let i = channel; i < data.length; i += 3) data[i] = table[data[i]];
    return linear[top];
  });
}

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const [name, settings] of Object.entries(VARIANTS)) if (!only || only === name) await buildModel(name, settings);
if (!only || only === 'outline') await buildOutline();

async function buildModel(name, settings) {
  const document = new Document();
  document.createExtension(KHRTextureBasisu).setRequired(true);
  const encoding = [];
  const texture = (label, pixels, options) => {
    const result = document.createTexture(label).setMimeType('image/ktx2');
    encoding.push(toKtx2(pixels, options).then((image) => result.setImage(image)));
    return result;
  };
  const materials = {};
  // One-sided, unlike the source. Two-sided walls show their dark inside at every edge as dotted lines.
  const material = (key) => (materials[key] ??= document.createMaterial(key));

  for (const atlas of [...ATLASES, 'Enigma_Cable']) {
    const maps = {};
    for (const kind of ['BaseColor', 'ORM', 'Normal']) {
      // Squeezed, the fine pores in the relief of the wood turn into dark squares. The colour carries them better.
      if (atlas === 'Enigma_Wood' && kind === 'Normal') continue;
      let pixels = await readPixels(original[`${atlas}_${kind}`]);
      if (atlas === 'Enigma_Cable') pixels = shrink(pixels, new Uint8Array(pixels.size ** 2).fill(1), settings.size / 4);
      else {
        if (kind === 'Normal') repairNormals(pixels);
        if (atlas === 'Enigma_Wood' && kind === 'ORM') roughenWood(pixels);
        if (atlas === 'Enigma_Wood' && kind === 'BaseColor') material(atlas).setBaseColorFactor([...balance(pixels, masks[atlas]), 1]);
        if (atlas !== 'Enigma_Wood' && kind === 'ORM') calmMetalShade(pixels);
        if (atlas === 'Enigma_Parts') paintSwatches(pixels, kind);
        pixels = shrink(pixels, (kind === 'ORM' ? shadingMasks : masks)[atlas], atlas !== 'Enigma_Wood' ? settings.size : { BaseColor: 2048, ORM: 1024 }[kind]);
      }
      // The small format has few dark shades and turns the dark brown of the parts purple.
      const quality = settings.precise.includes(`${atlas}_${kind}`) ? 'uastc' : settings[{ BaseColor: 'color', ORM: 'orm', Normal: 'normal' }[kind]];
      maps[kind] = texture(`${atlas}_${kind}`, pixels, { srgb: kind === 'BaseColor', quality });
    }
    for (const key of atlas === 'Enigma_Parts' ? [atlas, 'Enigma_Plug'] : [atlas]) {
      if (key === 'Enigma_Wood') material(key).setMetallicFactor(0); // so compression noise cannot make it metallic
      material(key).setBaseColorTexture(maps.BaseColor).setNormalTexture(maps.Normal ?? null).setMetallicRoughnessTexture(maps.ORM).setOcclusionTexture(maps.ORM);
    }
  }
  const glass = (key, color, roughness) => material(key).setBaseColorFactor(color).setRoughnessFactor(roughness).setMetallicFactor(0).setAlphaMode('BLEND');
  glass('Glass_Window', [1, 1, 1, 0.12], 0.04);
  glass('Glass_Bulb', [1, 1, 1, 0.18], 0.02);
  glass('Filter_Green', [0.004, 0.09, 0.02, 0.85], 0.12);

  // Letters: white with alpha; the colour sits in the vertices.
  let sheet = labels.alpha, size = labels.size;
  while (size > settings.size) { sheet = halfAlpha(sheet, size); size /= 2; }
  const rgba = Buffer.alloc(size * size * 4, 255);
  for (let i = 0; i < size * size; i++) rgba[i * 4 + 3] = sheet[i];
  material('Enigma_Label').setBaseColorTexture(texture('Enigma_Label', { data: rgba, size, channels: 4 }, { srgb: true, quality: settings.label }))
    .setAlphaMode('BLEND').setRoughnessFactor(0.5).setMetallicFactor(0);

  const parts = solid.map((part) => 

    (part.material === 'Enigma_Cable' ? simplifyTube : simplify)(part, settings.error * factor(part.id)));
  assemble(document, [...parts, ...labels.meshes], material);
  await Promise.all(encoding);
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: settings.uvBits, quantizeColor: 8 }));
  await save(document, `enigma-${name}.glb`);
}

function halfAlpha(alpha, size) {
  const n = size / 2, out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = 2 * y * size + 2 * x;
    out[y * n + x] = (alpha[p] + alpha[p + 1] + alpha[p + size] + alpha[p + size + 1] + 2) >> 2;
  }
  return out;
}

// Nodes that move keep the name, place and turn they have in the source. The meshes hang below them.
function assemble(document, parts, material) {
  const buffer = document.createBuffer();
  const enigma = document.createNode('Enigma').setTranslation(source.rootTranslation);
  document.createScene('Enigma').addChild(enigma);
  const meshes = {};
  const meshOf = (part) => (part.group === 'Rotor_Right' && part.material === 'Enigma_Label' ? 'Rotor_Numbers' : part.group);
  for (const [group, all] of Map.groupBy(parts, meshOf)) {
    const mesh = meshes[group] = document.createMesh(group);
    // Glass comes last, so that it is drawn over the letters.
    const byMaterial = [...Map.groupBy(all, (part) => (group.startsWith('Cable_') && part.material === 'Enigma_Parts' ? 'Enigma_Plug' : part.material))]
      .sort(([a], [b]) => rank(a) - rank(b));
    for (const [key, same] of byMaterial) {
      const joined = join(same);
      if (!joined.index.length) continue;
      const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
      const primitive = document.createPrimitive().setMaterial(material(key))
        .setIndices(accessor('SCALAR', joined.index))
        .setAttribute('POSITION', accessor('VEC3', joined.position))
        .setAttribute('NORMAL', accessor('VEC3', joined.normal));
      if (!/Glass|Filter/.test(key)) primitive.setAttribute('TEXCOORD_0', accessor('VEC2', joined.uv));
      if (joined.color) primitive.setAttribute('COLOR_0', accessor('VEC3', joined.color));
      mesh.addPrimitive(primitive);
    }
  }
  for (const group of [BODY, ...MOVING]) {
    const rotor = group.startsWith('Rotor_');
    const node = document.createNode(group).addChild(document.createNode(`${group}_Mesh`).setMesh(meshes[rotor ? 'Rotor_Right' : group]));
    if (rotor) {
      const half = ringTurn[group] / 2;
      node.addChild(document.createNode(`${group}_Numbers`).setMesh(meshes.Rotor_Numbers).setRotation([Math.sin(half), 0, 0, Math.cos(half)]));
    }
    const at = source.groups[group];
    if (at) node.setTranslation(at.translation).setRotation(at.rotation);
    enigma.addChild(node);
  }
}
function rank(material) { return /Glass|Filter/.test(material) ? 2 : material === 'Enigma_Label' ? 1 : 0; }

// The dark shape shown while the model loads: one object, no textures, case open.
async function buildOutline() {
  const document = new Document();
  const material = document.createMaterial('Enigma_Outline').setBaseColorFactor([0.03, 0.03, 0.03, 1]).setRoughnessFactor(0.6).setMetallicFactor(0);
  const placed = [];
  for (const part of solid) {
    if (/^(Wiring|Lamp_|Chassis|Spindle|Entry_Disc|Reflector|Battery_Box|Bolt_)|Glass|Metal_Plain/.test(part.id)) continue;
    const { min, max } = bounds(part.position);
    if (Math.hypot(...max.map((v, k) => v - min[k])) < 0.012) continue; // screws and pins
    const coarse = simplify(part, 0.8, { prune: true, textured: false });
    if (coarse.index.length < 3) continue;
    for (const group of part.group.startsWith('Rotor_') ? MOVING.filter((n) => n.startsWith('Rotor_')) : [part.group]) placed.push(place(coarse, source.groups[group]));
  }
  const mesh = join(placed.map((part) => ({ ...part, uv: new Float32Array(part.uv.length) })));
  const buffer = document.createBuffer();
  const primitive = document.createPrimitive().setMaterial(material)
    .setIndices(document.createAccessor().setType('SCALAR').setArray(mesh.index).setBuffer(buffer))
    .setAttribute('POSITION', document.createAccessor().setType('VEC3').setArray(mesh.position).setBuffer(buffer))
    .setAttribute('NORMAL', document.createAccessor().setType('VEC3').setArray(mesh.normal).setBuffer(buffer));
  const shape = document.createNode('Outline').setMesh(document.createMesh('Outline').addPrimitive(primitive));
  document.createScene('Enigma').addChild(document.createNode('Enigma').setTranslation(source.rootTranslation).addChild(shape));
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 12, quantizeNormal: 8 }));
  await save(document, 'enigma-outline.glb');
}

function place(part, at) {
  if (!at) return part;
  const [x, y, z, w] = at.rotation;
  const turn = ([a, b, c]) => {
    const u = [y * c - z * b + w * a, z * a - x * c + w * b, x * b - y * a + w * c];
    return [a + 2 * (y * u[2] - z * u[1]), b + 2 * (z * u[0] - x * u[2]), c + 2 * (x * u[1] - y * u[0])];
  };
  const position = part.position.slice(), normal = part.normal.slice();
  for (let i = 0; i < position.length; i += 3) {
    position.set(turn(position.subarray(i, i + 3)).map((v, k) => v + at.translation[k]), i);
    normal.set(turn(normal.subarray(i, i + 3)), i);
  }
  return { ...part, position, normal };
}

async function save(document, file) {
  const bytes = await io.writeBinary(document);
  writeFileSync(ASSETS + file, bytes);
  let triangles = 0;
  const table = {};
  for (const node of document.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const n = p.getIndices().getCount() / 3;
    triangles += n;
    table[p.getMaterial().getName()] = (table[p.getMaterial().getName()] ?? 0) + n;
  }
  const images = document.getRoot().listTextures().map((t) => [t.getName(), t.getImage().length]);
  console.log(file, `${(bytes.length / 1e6).toFixed(2)} MB`, { triangles, textures: images.reduce((a, [, b]) => a + b, 0) });
  console.log(table, Object.fromEntries(images));
}

// Builds site/assets/enigma-{mobile,desktop,case}.glb. See docs/model-pipeline.md.
//   KTX=/path/to/ktx node build.mjs [mobile|desktop|case]
import { mkdirSync, writeFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing, EXTTextureWebP, KHRTextureBasisu, KHRTextureTransform } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { BODY, MOVING } from './source.mjs';
import { NOTCH_AT, WINDOW } from '../../site/js/stroke.js';
import { SPREAD, buildLabels } from './labels.mjs';
import { bakeWear } from './bake.mjs';
import { GROUPS, machine } from './redesign.mjs';
import { placed, times, turn } from './shapes.mjs';
import { join } from './simplify.mjs';
import { readPixels, resize, toKtx2 } from './textures.mjs';

const ASSETS = new URL('../../site/assets/', import.meta.url).pathname;
const TILES = new URL('out/tiles/', import.meta.url).pathname;
mkdirSync(ASSETS, { recursive: true });
const only = process.argv[2];

const VARIANTS = {
  // detail: how far, in mm, a part taken from the source may move; segments: sides of a round key; bulbs: sides of a lamp
  // the rest are sizes of textures in pixels, and the quality of the small format, 1 to 255
  mobile: { shape: { detail: 0.08, segments: 48, bulbs: 24, fine: 2 }, wood: 2048, tile: 1024, orm: 512, normal: 512, woodNormal: 1024, wear: 2048, wearQuality: 100, label: 2048, quality: 170 },
  // The best picture, whatever it weighs. Every device loads this one until the look is approved.
  desktop: { shape: { detail: 0.01, segments: 128, bulbs: 64, fine: 5 }, wood: 3072, tile: 2048, orm: 1024, normal: 2048, woodNormal: 2048, wear: 4096, wearQuality: 255, label: 4096, quality: 255, fine: true },
};
const NAMES = { wood: 'Enigma_Wood', paint: 'Enigma_Paint', enamel: 'Enigma_Enamel', end: 'Enigma_EndGrain', metal: 'Enigma_Metal', satin: 'Enigma_Satin', bakelite: 'Enigma_Bakelite', cable: 'Enigma_Cable', wire: 'Enigma_Wire', glass: 'Glass_Window', bulb: 'Glass_Bulb', filter: 'Filter_Green' };
const FILES = { end: 'endgrain' };
const CLEAR = ['glass', 'bulb', 'filter'];
const mm = 1000;
const rank = (key) => (CLEAR.includes(key) ? 2 : key === 'label' || key === 'engraving' ? 1 : 0);

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const [name, settings] of Object.entries(VARIANTS)) if (!only || only === name) await buildModel(name, settings);
if (!only || only === 'case') await buildCase();

async function buildModel(name, settings) {
  const model = await machine(settings.shape);
  const wearFile = await bakeWear(model, settings.wear);
  const document = new Document();
  document.createExtension(KHRTextureBasisu).setRequired(true);
  const encoding = [];
  const texture = (label, pixels, options) => {
    const result = document.createTexture(label).setMimeType('image/ktx2');
    encoding.push(toKtx2(pixels, { ...options, repeat: !/^Enigma_/.test(label) }).then((image) => result.setImage(image)));
    return result;
  };

  // Few rays per point leave grain in the baked picture; it would look like mottled dirt on clean metal.
  const wear = texture('Enigma_Wear', await readPixels(await sharp(wearFile).median(3).png({ compressionLevel: 1 }).toBuffer()), { srgb: false, quality: settings.wearQuality });
  const maps = {};
  // The cut ends of boards are small, half the size holds all of their rings and pores. Satin metal is smooth: its relief needs no more either.
  const size = (surface, wood, other) => (surface === 'wood' ? settings[wood] : surface === 'end' || (surface === 'satin' && other === 'normal') ? settings[other] / 2 : settings[other]);
  const tile = async (surface) => (maps[surface] ??= {
    color: texture(`${surface}_color`, await resize(`${TILES}${FILES[surface] ?? surface}_color.png`, size(surface, 'wood', 'tile')), { srgb: true, quality: settings.quality }),
    orm: texture(`${surface}_orm`, await resize(`${TILES}${FILES[surface] ?? surface}_orm.png`, settings.orm), { srgb: false, quality: settings.quality }),
    normal: texture(`${surface}_normal`, await resize(`${TILES}${FILES[surface] ?? surface}_normal.png`, size(surface, 'woodNormal', 'normal')), { srgb: false, quality: 'uastc', rdo: 3.5 }),
  });
  const materials = {};
  // `key` tells apart the plugs of the cables: they fade, so they share no material with the rest.
  const material = async (surface, plug) => {
    const key = plug ? `plug ${surface}` : surface;
    if (materials[key]) return materials[key];
    const made = materials[key] = document.createMaterial(plug ? 'Enigma_Plug' : NAMES[surface]);
    if (surface === 'glass') return made.setBaseColorFactor([1, 1, 1, 0.12]).setRoughnessFactor(0.04).setMetallicFactor(0).setAlphaMode('BLEND');
    if (surface === 'bulb') return made.setBaseColorFactor([1, 1, 1, 0.18]).setRoughnessFactor(0.02).setMetallicFactor(0).setAlphaMode('BLEND');
    if (surface === 'filter') return made.setBaseColorFactor([0.004, 0.09, 0.02, 0.85]).setRoughnessFactor(0.12).setMetallicFactor(0).setAlphaMode('BLEND');
    if (surface === 'cable' || surface === 'wire') {
      const image = (kind) => model.source.document.getRoot().listTextures().find((t) => t.getName() === `Enigma_Cable_${kind}`).getImage();
      const shared = maps.cable ??= {
        orm: texture('cable_orm', await resize(image('ORM'), 256), { srgb: false, quality: 200 }),
        normal: texture('cable_normal', await resize(image('Normal'), 256), { srgb: false, quality: 'uastc' }),
      };
      // The wires inside have the same weave, pale, so that each can have a colour of its own.
      const weave = surface === 'cable' ? image('BaseColor') : await sharp(image('BaseColor')).greyscale().linear(3.2, 0).toColourspace('srgb').png().toBuffer();
      made.setBaseColorTexture(texture(`${surface}_color`, await resize(weave, 256), { srgb: true, quality: 255 }))
        .setMetallicRoughnessTexture(shared.orm).setNormalTexture(shared.normal).setMetallicFactor(0);
      if (surface === 'cable') made.setBaseColorFactor([0.5, 0.52, 0.58, 1]); // the cords of the front are black
    } else {
      const { color, orm, normal } = await tile(surface === 'enamel' ? 'bakelite' : surface);
      made.setBaseColorTexture(color).setMetallicRoughnessTexture(orm).setNormalTexture(normal).setMetallicFactor(surface === 'metal' || surface === 'satin' ? 1 : 0);
      made.setExtras({ wear: NAMES[surface] });
      if (surface === 'enamel') made.setRoughnessFactor(0.8);
    }
    made.setOcclusionTexture(wear).getOcclusionTextureInfo().setTexCoord(1);
    return made;
  };

  const labels = buildLabels(model.source.parts.filter((part) => !/^Rotor_(Left|Middle)$/.test(part.group)));
  const label = document.createMaterial('Enigma_Label').setAlphaMode('BLEND').setRoughnessFactor(0.5).setMetallicFactor(0)
    .setBaseColorTexture(texture('Enigma_Label', letterSheet(labels, settings.label), { srgb: false, quality: 255 }));

  // The numbers of the rotors are cut into the metal; the site draws the cut (site/js/surface.js).
  const engraving = label.clone().setName('Enigma_Engraving');
  await assemble(document, model, labels, material, label, engraving);
  fitTiles(document);
  await Promise.all(encoding);
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: settings.fine ? 16 : 14, quantizeNormal: settings.fine ? 12 : 10, quantizeTexcoord: settings.fine ? 16 : 14, quantizeColor: 12, quantizationVolume: 'mesh' }));
  await save(document, `enigma-${name}.glb`);
}

// Letters as distances: 0.5 on the edge, more inside. SPREAD is the distance, in pixels, that fills the range.
function letterSheet({ alpha, size }, target) {
  const k = size / target, inside = distances(alpha, size, (v) => v < 128), outside = distances(alpha, size, (v) => v >= 128);
  const data = Buffer.alloc(target * target * 3);
  for (let y = 0; y < target; y++) for (let x = 0; x < target; x++) {
    let sum = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const p = (y * k + j) * size + x * k + i; sum += Math.max(0, inside[p] - 0.5) - Math.max(0, outside[p] - 0.5); }
    data.fill(Math.max(0, Math.min(255, Math.round(255 * (0.5 + sum / (k * k) / k / SPREAD / 2)))), (y * target + x) * 3, (y * target + x) * 3 + 3);
  }
  return { data, size: target };
}

// Distance from every pixel to the nearest one for which test() holds.
function distances(field, size, test) {
  const far = 1e9, grid = Float64Array.from(field, (v) => (test(v) ? 0 : far));
  const line = new Float64Array(size), where = new Int32Array(size), from = new Float64Array(size + 1);
  const pass = (start, stride) => {
    for (let i = 0; i < size; i++) line[i] = grid[start + i * stride];
    let k = 0;
    where[0] = 0; from[0] = -Infinity; from[1] = Infinity;
    for (let q = 1; q < size; q++) {
      let s;
      do { const v = where[k]; s = (line[q] + q * q - line[v] - v * v) / (2 * q - 2 * v); } while (s <= from[k] && --k > -1);
      where[++k] = q; from[k] = s; from[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < size; q++) { while (from[k + 1] < q) k++; grid[start + q * stride] = (q - where[k]) ** 2 + line[where[k]]; }
  };
  for (let x = 0; x < size; x++) pass(x, size);
  for (let y = 0; y < size; y++) pass(y * size, 1);
  return grid.map(Math.sqrt);
}

function tinted(piece) {
  const count = piece.shape.position.length / 3, wanted = ['metal', 'satin', 'bakelite', 'enamel', 'wire'].includes(piece.surface);
  if (!wanted) return piece.shape;
  const color = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.set(piece.tint, i * 3);
  return { ...piece.shape, color };
}

// Nodes that move keep the name, place and turn they have in the source. The meshes hang below them.
async function assemble(document, { source, pieces }, labels, material, label, engraving) {
  const buffer = document.createBuffer();
  const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const enigma = document.createNode('Enigma').setTranslation(source.rootTranslation);
  document.createScene('Enigma').addChild(enigma);
  const nodes = {};
  const groups = [BODY, ...MOVING, ...Object.keys(GROUPS)];
  for (const group of groups) {
    nodes[group] = document.createNode(group);
    const at = source.groups[group];
    if (at) nodes[group].setTranslation(at.translation).setRotation(at.rotation);
  }
  for (const group of groups) (nodes[source.groups[group]?.parent] ?? enigma).addChild(nodes[group]);

  const primitive = (shapes, made, clear) => {
    const joined = join(shapes);
    const out = document.createPrimitive().setMaterial(made).setIndices(accessor('SCALAR', joined.index))
      .setAttribute('POSITION', accessor('VEC3', joined.position.map((v) => v / mm))).setAttribute('NORMAL', accessor('VEC3', joined.normal));
    if (!clear) out.setAttribute('TEXCOORD_0', accessor('VEC2', joined.uv));
    if (joined.wear) out.setAttribute('TEXCOORD_1', accessor('VEC2', joined.wear));
    if (joined.color) out.setAttribute('COLOR_0', accessor('VEC3', joined.color));
    return out;
  };
  // One mesh with one part per material. Glass comes last, so that it is drawn over the letters.
  const meshOf = async (name, entries, plug) => {
    const mesh = document.createMesh(name);
    for (const [surface, same] of [...Map.groupBy(entries, (e) => e.surface)].sort(([a], [b]) => rank(a) - rank(b))) {
      mesh.addPrimitive(primitive(same.map((e) => e.shape), surface === 'label' ? label : surface === 'engraving' ? engraving : await material(surface, plug && surface !== 'cable'), CLEAR.includes(surface)));
    }
    return mesh;
  };

  const rotor = (group) => /^Rotor_(Left|Middle|Right)$/.test(group);
  const fixed = pieces.filter((p) => !p.copies), sets = Map.groupBy(pieces.filter((p) => p.copies), (p) => p.name.replace(/_\d+$/, ''));
  let rotorMesh;
  const rimMesh = await meshOf('Rotor_Rim', fixed.filter((p) => p.places[0].group === 'Rim').map((p) => ({ surface: p.surface, shape: tinted(p) })));
  for (const group of groups) {
    if (!rotor(group) || !rotorMesh) {
      const entries = fixed.flatMap((p) => {
        const shape = tinted(p);
        return p.places.filter((at) => at.group === group).map(({ matrix }) => ({ surface: p.surface, shape: placed(shape, matrix) }));
      });
      const letters = labels.meshes.filter((m) => m.group === (rotor(group) ? 'Rotor_Right' : group)).map((m) => ({ surface: m.engraved ? 'engraving' : 'label', shape: { ...m, position: m.position.map((v) => v * mm) } }));
      if (!rotor(group)) entries.push(...letters);
      if (!entries.length) continue; // a point where another part is fixed
      const mesh = await meshOf(rotor(group) ? 'Rotor' : group, entries, group.startsWith('Cable_'));
      if (rotor(group)) rotorMesh = mesh;
      else nodes[group].addChild(document.createNode(`${group}_Mesh`).setMesh(mesh));
    }
    if (rotor(group)) {
      const ring = ringTurn(source, group) + WINDOW, half = ring / 2, notch = notchTurn(group) / 2;
      // The ring turns with its numbers; the marks on the body do not, so they are turned back.
      const marks = (part, turned) => labels.meshes.filter((m) => m.group === part).map((m) => ({ surface: 'engraving', shape: placed({ ...m, position: m.position.map((v) => v * mm) }, turn('x', turned)) }));
      const numbers = await meshOf(`${group}_Numbers`, [...marks('Rotor_Right', 0), ...marks(`${group}:marks`, -ring)]);
      nodes[group].addChild(document.createNode(`${group}_Mesh`).setMesh(rotorMesh))
        .addChild(document.createNode(`${group}_Numbers`).setMesh(numbers).setRotation([Math.sin(half), 0, 0, Math.cos(half)]))
        .addChild(document.createNode(`${group}_Rim`).setMesh(rimMesh).setRotation([Math.sin(notch), 0, 0, Math.cos(notch)]));
    }
  }

  // Keys, lamps, windows and jacks: one shape, drawn 26 times by a single command.
  const instancing = document.createExtension(EXTMeshGPUInstancing).setRequired(true);
  for (const [name, set] of sets) {
    const mesh = await meshOf(name, set.map((p) => ({ surface: p.surface, shape: tinted(p) })));
    for (const [group, places] of Map.groupBy(set[0].places, (p) => p.group)) {
      const translation = new Float32Array(places.length * 3), rotation = new Float32Array(places.length * 4);
      places.forEach(({ matrix: m }, i) => {
        translation.set([m[12] / mm, m[13] / mm, m[14] / mm], i * 3);
        rotation.set(quaternion(m), i * 4);
      });
      const batch = instancing.createInstancedMesh().setAttribute('TRANSLATION', accessor('VEC3', translation)).setAttribute('ROTATION', accessor('VEC4', rotation));
      const first = group === set[0].places[0].group;
      nodes[group].addChild(document.createNode(first ? `${name}_All` : `${name}_${group}`).setMesh(mesh).setExtension('EXT_mesh_gpu_instancing', batch));
    }
  }
}

// Texture places that count tiles go beyond 0..1 and could not be packed small. They are scaled into
// that range, and the material scales them back.
function fitTiles(document) {
  const transform = document.createExtension(KHRTextureTransform).setRequired(true);
  const root = document.getRoot();
  for (const material of root.listMaterials()) {
    const infos = [material.getBaseColorTextureInfo(), material.getMetallicRoughnessTextureInfo(), material.getNormalTextureInfo()].filter(Boolean);
    const places = root.listMeshes().flatMap((m) => m.listPrimitives()).filter((p) => p.getMaterial() === material).map((p) => p.getAttribute('TEXCOORD_0')).filter(Boolean);
    if (!infos.length || !places.length || /Label|Engraving/.test(material.getName())) continue;
    let widest = 1;
    const e = [];
    const corners = places.map((a) => [a.getMin([]).map(Math.floor), a.getMax([])]);
    for (const [min, max] of corners) widest = Math.max(widest, Math.ceil(Math.max(max[0] - min[0], max[1] - min[1])));
    places.forEach((a, i) => { for (let v = 0; v < a.getCount(); v++) { a.getElement(v, e); a.setElement(v, [(e[0] - corners[i][0][0]) / widest, (e[1] - corners[i][0][1]) / widest]); } });
    for (const info of infos) info.setExtension('KHR_texture_transform', transform.createTransform().setScale([widest, widest]));
  }
}

function quaternion(m) {
  const x = m[0], y = m[5], z = m[10];
  // The largest of the four parts is found first, so that a half turn about any axis is safe.
  const rows = [[1 + x - y - z, m[1] + m[4], m[8] + m[2], m[6] - m[9]], [m[1] + m[4], 1 - x + y - z, m[6] + m[9], m[8] - m[2]],
    [m[8] + m[2], m[6] + m[9], 1 - x - y + z, m[1] - m[4]], [m[6] - m[9], m[8] - m[2], m[1] - m[4], 1 + x + y + z]];
  const q = rows.reduce((best, row, i) => (row[i] > best[0] ? [row[i], row] : best), [0])[1];
  const l = Math.hypot(...q);
  return q.map((v) => v / l);
}

// The notch lies at Y on rotor I, at M on II and at D on III, says the museum. It meets the pawl eight letters
// earlier, while the window shows Q, E or V. At rest the windows show 05, 14 and 22; higher numbers lie further back.
function notchTurn(group) {
  const [last, shown] = { Rotor_Left: [17, 5], Rotor_Middle: [5, 14], Rotor_Right: [22, 22] }[group];
  return NOTCH_AT - ((last - shown) * 2 * Math.PI) / 26;
}

// The rotors differ only in how far the ring of numbers is turned, so all three use the numbers of the right one.
// A digit is known by its triangle count, its place by the step on the ring.
function ringTurn(source, name) {
  const STEP = (2 * Math.PI) / 26;
  const ring = (group) => {
    const steps = Array.from({ length: 26 }, () => 0);
    for (const part of source.parts.filter((p) => p.group === group && p.material === 'Paint_White')) {
      let y = 0, z = 0;
      for (let i = 0; i < part.position.length; i += 3) { y += part.position[i + 1]; z += part.position[i + 2]; }
      steps[(Math.round(Math.atan2(z, y) / STEP) + 26) % 26] += part.index.length;
    }
    return steps;
  };
  const from = ring('Rotor_Right'), to = ring(name);
  const found = from.findIndex((_, k) => from.every((count, i) => count === to[(i + k) % 26]));
  if (found < 0) throw new Error(`${name} has another ring of numbers`);
  return found * STEP;
}

// The closed case that stands on the table in the first second: the outside of the box only.
// Its picture is WebP, so the page needs no unpacker to show it.
async function buildCase() {
  const { source, pieces } = await machine({ detail: 0.25 });
  const document = new Document();
  document.createExtension(EXTTextureWebP).setRequired(true);
  const buffer = document.createBuffer();
  const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const placeOf = (group) => { const at = source.groups[group]; return at ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...at.translation.map((v) => v * mm), 1] : turn('x', 0); };
  const wood = [], ends = [], fittings = [], matte = [];
  for (const piece of pieces) if (/^Case_/.test(piece.name) || (piece.name.startsWith('screw') && piece.places.some((p) => /^Case_/.test(p.group)))) {
    if (CLEAR.includes(piece.surface)) continue;
    for (const { group, matrix } of piece.places) {
      if (!/^Case_/.test(group) && !/^Case_/.test(piece.name)) continue;
      const shape = placed(piece.shape, times(placeOf(group), matrix)); // turned back: closed
      const kept = outside(shape);
      if (!kept.index.length) continue;
      if (piece.surface === 'wood') wood.push(kept);
      else if (piece.surface === 'end') ends.push(kept);
      else if (piece.surface === 'bakelite') matte.push(tinted({ ...piece, shape: kept }));
      else fittings.push(tinted({ ...piece, surface: 'metal', tint: caseTint(piece), shape: kept }));
    }
  }
  const picture = await sharp(`${TILES}wood_color.png`).resize(640, 640).webp({ quality: 45 }).toBuffer();
  const grain = await sharp(`${TILES}wood_normal.png`).resize(640, 640).webp({ quality: 50 }).toBuffer();
  const image = (name, bytes) => document.createTexture(name).setMimeType('image/webp').setImage(bytes);
  const mesh = document.createMesh('Case');
  const put = (shapes, material, textured) => {
    const joined = join(shapes);
    const out = document.createPrimitive().setMaterial(material).setIndices(accessor('SCALAR', joined.index))
      .setAttribute('POSITION', accessor('VEC3', joined.position.map((v) => v / mm))).setAttribute('NORMAL', accessor('VEC3', joined.normal));
    if (textured) out.setAttribute('TEXCOORD_0', accessor('VEC2', joined.uv)); else out.setAttribute('COLOR_0', accessor('VEC3', joined.color));
    mesh.addPrimitive(out);
  };
  put(wood, document.createMaterial('Case_Wood').setRoughnessFactor(0.5).setMetallicFactor(0)
    .setBaseColorTexture(image('case_wood', picture)).setNormalTexture(image('case_grain', grain)).setNormalScale(1.5), true);
  const cut = await sharp(`${TILES}endgrain_color.png`).resize(320, 320).webp({ quality: 45 }).toBuffer();
  put(ends, document.createMaterial('Case_EndGrain').setRoughnessFactor(0.62).setMetallicFactor(0).setBaseColorTexture(image('case_end', cut)), true);
  put(fittings, document.createMaterial('Case_Fittings').setRoughnessFactor(0.5).setMetallicFactor(0.92), false);
  put(matte, document.createMaterial('Case_Matte').setRoughnessFactor(0.5).setMetallicFactor(0), false);
  document.createScene('Enigma').addChild(document.createNode('Enigma').setTranslation(source.rootTranslation).addChild(document.createNode('Case').setMesh(mesh)));
  fitTiles(document);
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 13, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8 }));
  await save(document, 'enigma-case.glb');
}

// Without dirt and scratches plain metal looks lighter than in the model, so it is darkened here. Brass keeps more.
function caseTint({ surface, tint }) {
  if (surface === 'paint') return [0.015, 0.015, 0.014];
  return tint.map((v) => v * (tint[0] > tint[2] * 2 ? 0.55 : 0.44));
}

// Drops the faces of the closed case that look into it.
function outside(shape) {
  const index = [];
  for (let t = 0; t < shape.index.length; t += 3) {
    const v = [shape.index[t], shape.index[t + 1], shape.index[t + 2]];
    const middle = [0, 1, 2].map((k) => v.reduce((s, i) => s + shape.position[i * 3 + k], 0) / 3);
    const [x, y, z] = middle;
    const inside = Math.abs(x) < 138.5 && y > 0.5 && y < 151.5 && z > -169 && z < (y < 16 ? 150 : 168.5); // the sill shows in the slit under the front board
    if (!inside) index.push(...v);
  }
  return { ...shape, index: Uint32Array.from(index) };
}

async function save(document, file) {
  const bytes = await io.writeBinary(document);
  writeFileSync(ASSETS + file, bytes);
  const table = {};
  let triangles = 0, commands = 0;
  for (const node of document.getRoot().listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const copies = node.getExtension('EXT_mesh_gpu_instancing')?.getAttribute('TRANSLATION').getCount() ?? 1;
    const n = (p.getIndices().getCount() / 3) * copies;
    triangles += n; commands++;
    table[p.getMaterial().getName()] = (table[p.getMaterial().getName()] ?? 0) + n;
  }
  const images = Object.fromEntries(document.getRoot().listTextures().map((t) => [t.getName(), Math.round(t.getImage().length / 1000)]));
  console.log(file, `${(bytes.length / 1e6).toFixed(2)} MB`, { triangles, commands }, table, 'textures, KB:', images);
}

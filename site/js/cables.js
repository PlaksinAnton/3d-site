// The plugboard cables coming out: the plugs are pulled first, the wire follows late and hangs
// limp between them, then the whole cable crumbles into the air. Everything is one formula of
// `gone` (0 plugged in, 1 gone), so it runs backwards too and costs no physics.
import * as THREE from 'three';

const MOVE = /* glsl */`
  attribute float aFree; // 0 at the plugs, 1 in the middle of the wire
  attribute float aSeed; // differs per cable
  uniform float uGone;
  varying vec3 vDissolve;
  vec3 cableShift(float gone) {
    float wait = 0.10 * aSeed; // not all at once
    float plugs = clamp((gone - wait) / (1.0 - wait), 0.0, 1.0);
    float wire = max(0.0, plugs - 0.16 * aFree); // the slack takes up the pull first
    float out_ = 0.055 * smoothstep(0.0, 0.5, plugs) * (1.0 - aFree) + 0.055 * smoothstep(0.0, 0.5, wire) * aFree;
    float lift = 0.045 * smoothstep(0.12, 0.75, plugs);
    float limp = smoothstep(0.12, 0.75, wire);
    // The middle stays behind and swings to rest; it never sinks below where it lay.
    float swing = sin(wire * 19.0 + aSeed * 5.0) * limp * (1.0 - smoothstep(0.35, 1.0, wire));
    float y = lift * (1.0 - 0.85 * aFree) + 0.004 * aFree * abs(swing);
    return vec3(aFree * 0.007 * swing, y, out_ + aFree * 0.006 * swing);
  }
`;
const DISSOLVE = /* glsl */`
  uniform float uGone;
  varying vec3 vDissolve;
  float grain(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float cloud(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(grain(i), grain(i + e.yxx), f.x), mix(grain(i + e.xyx), grain(i + e.yyx), f.x), f.y),
      mix(mix(grain(i + e.xxy), grain(i + e.yxy), f.x), mix(grain(i + e.xyy), grain(i + e.yyy), f.x), f.y), f.z);
  }
`;
const DISSOLVE_MAIN = /* glsl */`
  float left = smoothstep(0.5, 0.97, uGone);
  if (left > 0.0 && 0.4 * cloud(vDissolve * 260.0) + 0.6 * cloud(vDissolve * 1500.0) < left * 1.05) discard;
`;

function bend(material, uGone) {
  const { onBeforeCompile: before, customProgramCacheKey: key } = material; // keep what others added
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uGone = uGone;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDissolve = (modelMatrix * vec4(position, 1.0)).xyz;
        // The shift is in metres of the scene; undo the scale the mesh was packed with.
        transformed += (cableShift(uGone) * mat3(modelMatrix)) / dot(modelMatrix[0].xyz, modelMatrix[0].xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DISSOLVE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${DISSOLVE_MAIN}`);
  };
  material.customProgramCacheKey = () => `${key.call(material)} cable`;
  return material;
}

// The points of the two plugs, one list for each.
function splitPlugs(points) {
  const far = (from) => points.reduce((best, p) => (p.distanceToSquared(from) > best.distanceToSquared(from) ? p : best));
  const a = far(points[0]);
  const b = far(a);
  const first = (p) => p.distanceToSquared(a) < p.distanceToSquared(b);
  return [points.filter(first), points.filter((p) => !first(p))];
}

// How freely each point of a wire hangs: 0 at both plugs, 1 half way. Measured along the wire,
// from where it comes out of the plug, so its ends keep to the plugs whatever its shape.
function freedom(mesh, points, plugs) {
  const same = new Map(); // points on a seam exist several times
  const id = points.map((p) => {
    const key = p.toArray().map((x) => Math.round(x * 1e6)).join();
    if (!same.has(key)) same.set(key, same.size);
    return same.get(key);
  });
  const at = [];
  id.forEach((n, i) => { at[n] = points[i]; });
  const near = at.map(() => new Set());
  const index = mesh.geometry.index.array;
  for (let i = 0; i < index.length; i++) {
    const a = id[index[i]];
    const b = id[index[i % 3 === 2 ? i - 2 : i + 1]];
    near[a].add(b);
    near[b].add(a);
  }
  const [fromA, fromB] = plugs.map((plug) => {
    const box = new THREE.Box3().setFromPoints(plug).expandByScalar(0.0005);
    const way = at.map((p) => (box.containsPoint(p) ? 0 : Infinity));
    const queue = way.flatMap((d, n) => (d === 0 ? [n] : []));
    for (const n of queue) {
      for (const next of near[n]) {
        const d = way[n] + at[n].distanceTo(at[next]);
        if (d < way[next] - 1e-7) {
          way[next] = d;
          queue.push(next);
        }
      }
    }
    return way;
  });
  return Float32Array.from(id, (n) => {
    const s = fromA[n] / (fromA[n] + fromB[n]);
    return (4 * s * (1 - s)) ** 2;
  });
}

function scenePoints(mesh) {
  const { position } = mesh.geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
}

// `cables` are the nodes Cable_1..Cable_6: a wire and its plugs. Returns set(gone).
export function createCables(cables) {
  const uGone = { value: 0 };
  const bent = new Set();
  const shadow = bend(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uGone);
  cables.forEach((cable, index) => {
    cable.updateWorldMatrix(true, true);
    const meshes = [];
    cable.traverse((object) => { if (object.isMesh) meshes.push(object); });
    const isPlug = (mesh) => mesh.material.name === 'Enigma_Plug';
    const plugs = splitPlugs(meshes.filter(isPlug).flatMap(scenePoints));
    for (const mesh of meshes) {
      const free = isPlug(mesh)
        ? new Float32Array(mesh.geometry.attributes.position.count)
        : freedom(mesh, scenePoints(mesh), plugs);
      mesh.geometry.setAttribute('aFree', new THREE.BufferAttribute(free, 1));
      mesh.geometry.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(free.length).fill(((index * 3) % 7) / 7), 1));
      mesh.customDepthMaterial = shadow;
      mesh.frustumCulled = false; // the shader moves it out of its measured box
      if (!bent.has(mesh.material)) bent.add(bend(mesh.material, uGone));
    }
  });
  return (gone) => {
    uGone.value = gone;
    for (const cable of cables) cable.visible = gone < 1;
  };
}

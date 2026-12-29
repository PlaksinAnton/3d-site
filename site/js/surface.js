// Fine detail that stays sharp at any distance. The model repeats small material textures and carries
// one shared picture of wear on its second texture places: red is shade (the usual aoMap),
// green lies along edges that hands have rubbed, blue lies in corners where dirt gathers.
import * as THREE from 'three';

// What shows through on worn edges, and how far the wear goes.
// Keys are what the model writes into its materials as `wear`.
const WORN = {
  Enigma_Paint: { color: 0x9a948a, metal: 1, rough: 0.38, from: 0.5, to: 0.78, dirt: 0.25, chips: 0.7 },
  Enigma_Enamel: { color: 0x9a948a, metal: 1, rough: 0.38, from: 0.4, to: 0.64, dirt: 0.2, chips: 0.8 },
  Enigma_Metal: { color: null, metal: 1, rough: 0.2, from: 0.3, to: 0.8, dirt: 0.32, chips: 0.35 },
  Enigma_Satin: { color: null, metal: 1, rough: 0.25, from: 0.35, to: 0.9, dirt: 0.3, chips: 0.1, clean: 0.45 },
  Enigma_Bakelite: { color: 0x4a3a2c, metal: 0, rough: 0.3, from: 0.45, to: 0.9, dirt: 0.3 },
  Enigma_EndGrain: { color: 0x8a6038, metal: 0, rough: 0.6, from: 0.45, to: 0.95, dirt: 0.6 },
  Enigma_Wood: { color: 0xb98a55, metal: 0, rough: 0.6, from: 0.40, to: 0.85, dirt: 0.65 },
};

// How much the varnish of the case shines. In the cold light before the lamp goes on its full shine would
// be the one white spot in a dark room.
export const varnish = { value: 1 };

export function addWear(material) {
  const look = WORN[material.userData.wear];
  if (!look || !material.aoMap || !material.roughnessMap) return;
  const { color, metal, rough, from, to, dirt, chips = 0.9, clean = 0.25 } = look; // below `clean` a corner holds no dirt
  const { r, g, b } = new THREE.Color(color ?? 0xffffff);
  const vec = (...v) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
  const num = (n) => n.toFixed(3);
  const varnished = material.userData.wear === 'Enigma_Wood';
  material.onBeforeCompile = (shader) => {
    if (varnished) {
      shader.uniforms.varnish = varnish;
      shader.fragmentShader = `uniform float varnish;\n${shader.fragmentShader}`.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor *= varnish;
        material.specularColorBlended *= varnish;
        material.specularF90 *= varnish;`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wearAt = texture2D(aoMap, vAoMapUv).rgb;
        // The uneven pattern of the material breaks the soft edge of the wear into chips.
        vec4 texelRoughness = texture2D(roughnessMap, vRoughnessMapUv);
        float chips = texelRoughness.r - 0.5;
        float worn = smoothstep(${num(from)}, ${num(to)}, wearAt.g + chips * ${num(chips)});
        float dirt = smoothstep(${num(clean)}, 1.05, wearAt.b + chips * 0.25) * ${num(dirt)};
        #ifdef USE_COLOR
          if (vColor.r > vColor.g * 6.0) { worn = 0.0; dirt *= 0.4; } // red enamel marks stay whole
          if (${color === null ? 'false' : 'min(vColor.r, vColor.b) > 0.4'}) worn = 0.0; // so does white glass
          if (vColor.b > vColor.r * 1.1) worn = 0.0; // and the thin sheet with the lamp letters
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, ${color === null ? 'min(diffuseColor.rgb * 1.12, vec3(1.0))' : vec(r, g, b)}, worn);
        diffuseColor.rgb *= 1.0 - dirt * vec3(0.72, 0.8, 0.9);`)
      // These two textures were read above already.
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r', 'wearAt.r'))
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * texelRoughness.g;
        roughnessFactor = mix(mix(roughnessFactor, ${num(rough)}, worn), 0.85, dirt * 0.6);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, ${num(metal)}, worn) * (1.0 - dirt * 0.5);`);
  };
  material.customProgramCacheKey = () => `wear-${material.userData.wear}`;
}

// Thin glass is clear in the middle and shows itself at its rim.
export function rimGlass(material, rim) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float facing = abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a = mix(diffuseColor.a, ${rim.toFixed(3)}, pow(1.0 - facing, 3.0));`);
  };
  material.customProgramCacheKey = () => `glass-${rim}`;
}

const SPREAD = 8; // the same as in tools/model/labels.mjs

// The sheet of letters holds the distance to the edge of each letter, not the letter itself,
// so a small texture gives clean edges however close the camera comes.
export function sharpenLetters(material) {
  material.map.colorSpace = THREE.NoColorSpace; // distances, not colours
  material.map.needsUpdate = true;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float edge = texture2D(map, vMapUv).g - 0.5;
      // One pixel of the screen in distances. Far away the letters fade instead of breaking up.
      vec2 step_ = fwidth(vMapUv) * float(textureSize(map, 0).x);
      float soft = clamp(max(step_.x, step_.y) / ${2 * SPREAD}.0, 0.004, 0.5);
      diffuseColor.a *= clamp(edge / soft + 0.5, 0.0, 1.0);`);
  };
  material.customProgramCacheKey = () => 'letters';
}

// The numbers of the rotors: cut into the metal and filled with black, which has partly worn out.
// Drawn over the ring, from the same sheet of distances.
export function engrave(material) {
  material.map.colorSpace = THREE.NoColorSpace;
  material.map.needsUpdate = true;
  material.metalness = 1;
  material.roughness = 1;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float grit(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `
        vec2 spot = vMapUv * vec2(textureSize(map, 0));
        float inside_ = (texture2D(map, vMapUv).g - 0.5) * ${2 * SPREAD}.0; // pixels of the sheet from the edge of the figure
        vec2 step_ = fwidth(spot);
        float pixel = max(max(step_.x, step_.y), 0.06);
        float near = 1.0 - smoothstep(4.0, 12.0, pixel); // the cut is seen only from close by
        // The hand of the engraver and years of rubbing: the line of a figure is not even.
        float uneven = (grit(spot * 0.09) - 0.5) * 3.0 + (grit(spot * 0.3) - 0.5) * 1.5;
        float ink = clamp((inside_ + uneven * near - mix(0.0, 3.0, near)) / pixel + 0.5, 0.0, 1.0);
        float slope = clamp((inside_ + 4.0) / pixel + 0.5, 0.0, 1.0) * near;
        float grime = smoothstep(-8.0, -3.0, inside_) * smoothstep(0.35, 0.75, grit(spot * 0.05)) * 0.35;
        // Black paint is lost in crumbs, first along the edges and more in some places than in others.
        // Where it is gone the bare metal of the ring shows, a little darker.
        float crumbs = grit(spot * 0.11) * 0.45 + grit(spot * 0.27) * 0.35 + grit(spot * 0.7) * 0.2;
        float lost = smoothstep(0.55, 0.66, crumbs + 0.14 * (1.0 - smoothstep(0.0, 7.0, inside_)) + 0.4 * (grit(spot * 0.013) - 0.5));
        vec3 paint_ = vec3(0.045, 0.042, 0.037) * (0.6 + 1.1 * grit(spot * 0.12));
        diffuseColor.rgb = mix(mix(vec3(0.10, 0.085, 0.065), vec3(0.74, 0.71, 0.65), slope), mix(paint_, vec3(0.30, 0.27, 0.22), lost), ink);
        // Red paint keeps better and is whole, with dirt in the cut around it.
        if (vColor.r > vColor.g * 6.0) { lost *= 0.35; diffuseColor.rgb = mix(vec3(0.16), vec3(0.8 + 0.4 * grit(spot * 0.12)) * (1.0 - 0.5 * lost), ink); }
        if (vColor.g > 0.4) diffuseColor.rgb = mix(vec3(0.02), vec3(0.62, 0.59, 0.5) * (1.0 - 0.5 * lost), ink); // white in black resin
        diffuseColor.a = max(max(ink * mix(0.96, 0.5, lost), slope * 0.9 * (1.0 - ink)), grime * near);
        float cut = -0.00018 * smoothstep(-4.5, 3.5, inside_) * near; // metres`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.30, mix(0.85, 0.55, lost), ink);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(0.9, lost * 0.7, ink);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
        vec3 r1 = cross(alongY, normal), r2 = cross(normal, alongX);
        float area = dot(alongX, r1);
        normal = normalize(abs(area) * normal - sign(area) * (dFdx(cut) * r1 + dFdy(cut) * r2));`);
  };
  material.customProgramCacheKey = () => 'engraving';
}

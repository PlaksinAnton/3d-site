// Fine detail that stays sharp at any distance. The model repeats small material textures and carries
// one shared picture of wear on its second texture places: red is shade (the usual aoMap),
// green lies along edges that hands have rubbed, blue lies in corners where dirt gathers.
import * as THREE from 'three';

// What shows through on worn edges, and how far the wear goes.
// Keys are what the model writes into its materials as `wear`.
const WORN = {
  Enigma_Paint: { color: 0x9a948a, metal: 1, rough: 0.38, from: 0.5, to: 0.78, dirt: 0.25, chips: 0.7 },
  Enigma_Metal: { color: null, metal: 1, rough: 0.2, from: 0.3, to: 0.8, dirt: 0.32, chips: 0.35 },
  Enigma_Satin: { color: null, metal: 1, rough: 0.28, from: 0.35, to: 0.9, dirt: 0.45, chips: 0.2 },
  Enigma_Bakelite: { color: 0x4a3a2c, metal: 0, rough: 0.3, from: 0.45, to: 0.9, dirt: 0.3 },
  Enigma_Wood: { color: 0xb98a55, metal: 0, rough: 0.6, from: 0.40, to: 0.85, dirt: 0.65 },
};

export function addWear(material) {
  const look = WORN[material.userData.wear];
  if (!look || !material.aoMap || !material.roughnessMap) return;
  const { color, metal, rough, from, to, dirt, chips = 0.9 } = look;
  const { r, g, b } = new THREE.Color(color ?? 0xffffff);
  const vec = (...v) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
  const num = (n) => n.toFixed(3);
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wearAt = texture2D(aoMap, vAoMapUv).rgb;
        // The uneven pattern of the material breaks the soft edge of the wear into chips.
        float chips = texture2D(roughnessMap, vRoughnessMapUv).r - 0.5;
        float worn = smoothstep(${num(from)}, ${num(to)}, wearAt.g + chips * ${num(chips)});
        float dirt = smoothstep(0.25, 1.05, wearAt.b + chips * 0.25) * ${num(dirt)};
        #ifdef USE_COLOR
          if (vColor.r > vColor.g * 6.0) { worn = 0.0; dirt *= 0.4; } // red enamel marks stay whole
          if (${color === null ? 'false' : 'min(vColor.r, vColor.b) > 0.4'}) worn = 0.0; // so does white glass
          if (vColor.b > vColor.r * 1.1) worn = 0.0; // and the thin sheet with the lamp letters
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, ${color === null ? 'min(diffuseColor.rgb * 1.12, vec3(1.0))' : vec(r, g, b)}, worn);
        diffuseColor.rgb *= 1.0 - dirt * vec3(0.72, 0.8, 0.9);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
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
      float soft = clamp(max(step_.x, step_.y) / 6.0, 0.01, 0.5);
      diffuseColor.a *= clamp(edge / soft + 0.5, 0.0, 1.0);`);
  };
  material.customProgramCacheKey = () => 'letters';
}

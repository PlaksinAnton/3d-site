// The one lamp that is lit: its glass, the letter over it and a little light around. The materials
// ask whether they are close to it, so it costs no light source and nothing while it is dark.
import * as THREE from 'three';
import { placeOf } from './layout.js';

const GLASS_Y = 0.0885; // the lamps stand under the inner cover
const LETTER_Y = 0.1042; // just over that cover
const ROW_Z = 0.02;
const lamp = { value: new THREE.Vector4() }; // place in the scene, brightness 0..1

export function addGlow(material, kind) {
  const { onBeforeCompile: before, customProgramCacheKey: key } = material;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uLamp = lamp;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n uniform vec4 uLamp;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uLamp.w > 0.0) {
          vec3 toLamp = (viewMatrix * vec4(uLamp.xyz, 1.0)).xyz + vViewPosition;
          float away = length(toLamp);
          ${kind === 'glass'
    ? `float hot = uLamp.w * (1.0 - smoothstep(0.0, 0.0085, away));
          totalEmissiveRadiance += vec3(5.0, 2.3, 0.55) * hot;
          diffuseColor.a = max(diffuseColor.a, min(1.0, hot * 1.6));`
    : `// The letters are pale by day too, so the lit one also takes the colour of the lamp.
          float lit = uLamp.w * (1.0 - smoothstep(0.0062, 0.0072, away));
          diffuseColor.rgb *= 1.0 - lit;
          totalEmissiveRadiance += vec3(4.2, 1.75, 0.28) * lit;`}
        }`);
  };
  material.customProgramCacheKey = () => `${key.call(material)} lamp`;
}

function createHalo() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uLamp: lamp },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec4 uLamp; varying vec2 vAt;
      void main() {
        float away = length(vAt); // the window ends at 0.42
        float around = 1.0 - min(1.0, away);
        float light = 0.34 * (1.0 - smoothstep(0.1, 0.46, away)) + 0.22 * around * around;
        gl_FragColor = vec4(vec3(1.0, 0.45, 0.1) * light * uLamp.w, 1.0);
      }`,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.034).rotateX(-Math.PI / 2), material);
  halo.name = 'Lamp_Halo';
  halo.renderOrder = 3;
  return halo;
}

// Returns set(letter, brightness, cover), where cover is 0 with the inner cover shut.
export function createLampGlow(root) {
  const halo = createHalo();
  root.add(halo);
  return (letter, level, cover) => {
    halo.visible = level > 0;
    lamp.value.w = level;
    if (!level) return;
    const { x, row } = placeOf(letter);
    lamp.value.set(x, cover > 0 ? GLASS_Y : LETTER_Y - 0.0035, row * ROW_Z, level);
    halo.position.set(x, cover > 0 ? GLASS_Y + 0.003 : LETTER_Y, row * ROW_Z);
  };
}

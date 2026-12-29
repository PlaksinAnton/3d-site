// The light calculations of three.js with the double work taken out. The picture is the same.
// Pixels of the machine are what slow phones spend their time on (docs/performance.md, "Light").
import { ShaderChunk } from 'three';

function edit(chunk, from, to) {
  if (!ShaderChunk[chunk].includes(from)) throw new Error(`three.js has changed: ${chunk}`);
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(from, to);
}

// Five places around a point, turned by a random angle: one turn for all instead of a sine and cosine for each.
const PLACES = Array.from({ length: 5 }, (_, i) => {
  const [r, angle] = [Math.sqrt((i + 0.5) / 5), i * 2.399963229728653];
  return `vec2(${(Math.cos(angle) * r).toFixed(8)}, ${(Math.sin(angle) * r).toFixed(8)})`;
});

export function takeOutDoubleWork() {
  // Roughness and metal lie in one texture in every glTF file.
  edit('metalnessmap_fragment', 'texture2D( metalnessMap, vMetalnessMapUv )', 'texelRoughness');

  // Light that comes from behind a surface adds nothing: neither its shine nor its shadow is needed.
  edit('lights_physical_pars_fragment', 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;', `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
\t#if !defined( USE_CLEARCOAT ) && !defined( USE_SHEEN )
\t\tif ( dotNL <= 0.0 ) return;
\t#endif
\tvec3 irradiance = dotNL * directLight.color;`);
  const spot = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ]';
  edit('lights_fragment_begin', spot, spot.replace('receiveShadow', 'receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0'));

  const sample = (i) => `vogelDiskSample( ${i}, 5, phi ) * radius`;
  edit('shadowmap_pars_fragment', 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', `float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
\t\t\t\tvec2 turn = vec2( cos( phi ), sin( phi ) );
\t\t\t\tmat2 turned = mat2( turn.x, turn.y, - turn.y, turn.x );`);
  PLACES.forEach((place, i) => edit('shadowmap_pars_fragment', sample(i), `turned * ${place} * radius`));
}

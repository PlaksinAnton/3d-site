// The light of three.js, calculated the short way. Pixels of the machine are what slow phones spend
// their time on (docs/performance.md, "Light"). The formulas are those of three.js 0.187 for this scene:
// one lamp with a shadow, lights far away and the reflections of the room. ?max uses the original.
import { Mesh, OrthographicCamera, PlaneGeometry, ShaderChunk, ShaderMaterial, WebGLRenderTarget } from 'three';

function edit(chunk, from, to) {
  if (!ShaderChunk[chunk].includes(from)) throw new Error(`three.js has changed: ${chunk}`);
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(from, to);
}

// `mediump` numbers have 16 bits. The graphics cards of phones calculate them up to twice as fast.
// Places, texture coordinates and the peak of a highlight need all 32.
const START = `
highp vec3 geometryPosition = - vViewPosition;
mediump vec3 geometryNormal = normal;
mediump vec3 geometryViewDir = normalize( vViewPosition );
mediump float rough = material.roughness;
mediump float alpha = rough * rough;
mediump float a2 = alpha * alpha;
mediump float NoV = clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 );
mediump vec2 dfg = texture2D( dfgLUT, vec2( rough, NoV ) ).rg;
mediump vec3 shine = material.specularColorBlended;
mediump vec3 shineBelow = material.specularColor;
mediump float edge90 = material.specularF90;
mediump float scattered = 1.0 / ( dfg.x + dfg.y ) - 1.0;
mediump float viewPart = sqrt( a2 + ( 1.0 - a2 ) * NoV * NoV );
mediump vec3 lightDiffuse = vec3( 0.0 );
mediump vec3 lightShine = vec3( 0.0 );
`;

// Adds one light: `direction` and `color` are GLSL, `shadow` changes `power`.
const light = (direction, color, shadow = '') => `{
	mediump vec3 L = ${direction};
	mediump float NoL = dot( geometryNormal, L );
	if ( NoL > 0.0 ) { // light from behind adds nothing
		mediump vec3 power = min( NoL, 1.0 ) * ${color};
		${shadow}
		mediump vec3 H = normalize( L + geometryViewDir );
		mediump float NoH = dot( geometryNormal, H );
		mediump float VoH = clamp( dot( geometryViewDir, H ), 0.0, 1.0 );
		mediump float f = exp2( ( - 5.55473 * VoH - 6.98316 ) * VoH );
		// The usual form of this peak subtracts two numbers close to 1. The cross product keeps it exact.
		highp vec3 off = cross( geometryNormal, H );
		highp float along = NoH * alpha;
		highp float k = alpha / ( dot( off, off ) + along * along );
		mediump float peak = min( RECIPROCAL_PI * k * k, 60000.0 );
		mediump float seen = 0.5 / max( NoL * viewPart + NoV * sqrt( a2 + ( 1.0 - a2 ) * NoL * NoL ), 0.001 );
		lightShine += power * ( shine * ( 1.0 - f ) + edge90 * f ) * min( peak * seen, 2000.0 );
		lightDiffuse += power * ( 1.0 - shineBelow * ( 1.0 - f ) - edge90 * f );
	}
}`;

const LIGHTS = `${START}
#if NUM_SPOT_LIGHTS > 0
{
	highp vec3 toLamp = spotLights[ 0 ].position - geometryPosition;
	mediump vec3 lampDir = normalize( toLamp );
	mediump float cone = smoothstep( spotLights[ 0 ].coneCos, spotLights[ 0 ].penumbraCos, dot( normalize( toLamp ), spotLights[ 0 ].direction ) );
	if ( cone > 0.0 ) {
		mediump float reach = cone * getDistanceAttenuation( length( toLamp ), spotLights[ 0 ].distance, spotLights[ 0 ].decay );
		${light('lampDir', '( spotLights[ 0 ].color * reach )', `
		#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
			if ( receiveShadow ) power *= getShadow( spotShadowMap[ 0 ], spotLightShadows[ 0 ].shadowMapSize, spotLightShadows[ 0 ].shadowIntensity, spotLightShadows[ 0 ].shadowBias, spotLightShadows[ 0 ].shadowRadius, vSpotLightCoord[ 0 ] );
		#endif`)}
	}
}
#endif
#if NUM_DIR_LIGHTS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		${light('directionalLights[ i ].direction', 'directionalLights[ i ].color')}
	}
	#pragma unroll_loop_end
#endif
mediump vec3 diffusePart = material.diffuseContribution;
reflectedLight.directDiffuse = lightDiffuse * diffusePart * RECIPROCAL_PI;
reflectedLight.directSpecular = lightShine * ( 1.0 + shine * scattered );
`;

const ROOM = `
#ifdef USE_ENVMAP
{
	mat3 toRoom = mat3( viewMatrix ) * transpose( envMapRotation );
	mediump vec3 faced = geometryNormal * toRoom;
	mediump vec3 mirrored = normalize( mix( reflect( - geometryViewDir, geometryNormal ), geometryNormal, a2 ) ) * toRoom;
	mediump vec3 around = max( roomLight( faced ), 0.0 ) * envMapIntensity;
	mediump vec3 ahead = textureLod( envMap, mirrored, roughnessToMip( rough ) ).rgb * envMapIntensity;
	mediump vec3 single = shine * dfg.x + edge90 * dfg.y;
	mediump vec3 singleBelow = shineBelow * dfg.x + edge90 * dfg.y;
	mediump float rest = 1.0 - dfg.x - dfg.y;
	mediump vec3 mean = shine + ( 1.0 - shine ) * 0.047619;
	mediump vec3 meanBelow = shineBelow + ( 1.0 - shineBelow ) * 0.047619;
	mediump vec3 multiple = single * mean / ( 1.0 - rest * mean ) * rest;
	mediump vec3 multipleBelow = singleBelow * meanBelow / ( 1.0 - rest * meanBelow ) * rest;
	reflectedLight.indirectSpecular = ahead * single + multiple * around;
	reflectedLight.indirectDiffuse = diffusePart * ( 1.0 - singleBelow - multipleBelow ) * around;
}
#endif
`;

// Five places around a point, turned by a random angle: one turn for all instead of a sine and cosine for each.
const PLACES = Array.from({ length: 5 }, (_, i) => {
  const [r, angle] = [Math.sqrt((i + 0.5) / 5), i * 2.399963229728653];
  return `vec2(${(Math.cos(angle) * r).toFixed(8)}, ${(Math.sin(angle) * r).toFixed(8)})`;
});
const look = (i) => `texture( shadowMap, vec3( shadowCoord.xy + turned * ${PLACES[i]} * radius, shadowCoord.z ) )`;

export function shortenLight() {
  // Roughness and metal lie in one texture in every glTF file.
  edit('metalnessmap_fragment', 'texture2D( metalnessMap, vMetalnessMapUv )', 'texelRoughness');

  ShaderChunk.lights_fragment_begin = LIGHTS;
  ShaderChunk.lights_fragment_maps = '';
  ShaderChunk.lights_fragment_end = ROOM;

  // The three outer places first. If they agree, the point is not at the edge of a shadow.
  const old = ShaderChunk.shadowmap_pars_fragment;
  const from = old.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;');
  const end = ') * 0.2;';
  const to = old.indexOf(end, from) + end.length;
  if (from < 0 || to - from > 1200) throw new Error('three.js has changed: shadowmap_pars_fragment');
  ShaderChunk.shadowmap_pars_fragment = `${old.slice(0, from)}
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				vec2 turn = vec2( cos( phi ), sin( phi ) );
				mat2 turned = mat2( turn.x, turn.y, - turn.y, turn.x );
				shadow = ${look(4)} + ${look(3)} + ${look(2)};
				if ( shadow > 0.0 && shadow < 3.0 ) shadow = ( shadow + ${look(1)} + ${look(0)} ) * 0.2;
				else shadow /= 3.0;${old.slice(to)}`;

  ShaderChunk.tonemapping_pars_fragment = `precision mediump float;\n${ShaderChunk.tonemapping_pars_fragment}\nprecision highp float;`;
}

const [WIDE, HIGH] = [32, 16];
const TERMS = ['1.0', 'd.x', 'd.y', 'd.z', 'd.x * d.y', 'd.y * d.z', 'd.x * d.z', 'd.x * d.x - d.y * d.y', '3.0 * d.z * d.z - 1.0'];
const terms = ([x, y, z]) => [1, x, y, z, x * y, y * z, x * z, x * x - y * y, 3 * z * z - 1];

// The soft light of the room from every side is so smooth that nine numbers hold it, instead of a look into
// a texture for each pixel. `map` are the finished reflections. Call it before the first material is compiled.
export function shortenRoomLight(renderer, map) {
  const BRIGHT = 4;
  const target = new WebGLRenderTarget(WIDE, HIGH);
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { map: { value: map }, lod: { value: map.mipmaps.length - 1 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform samplerCube map; uniform float lod; varying vec2 at;
      void main() {
        float z = at.y * 2.0 - 1.0, r = sqrt(1.0 - z * z), a = at.x * 6.283185307;
        gl_FragColor = vec4(sqrt(textureLod(map, vec3(r * cos(a), r * sin(a), z), lod).rgb / ${BRIGHT}.0), 1.0);
      }`,
  }));
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(quad, new OrthographicCamera(-1, 1, 1, -1, -1, 1));
  const pixels = new Uint8Array(WIDE * HIGH * 4);
  renderer.readRenderTargetPixels(target, 0, 0, WIDE, HIGH, pixels);
  renderer.setRenderTarget(before);
  target.dispose();
  quad.geometry.dispose();
  quad.material.dispose();

  // The terms do not overlap on a sphere sampled evenly, so each is found by itself.
  const sums = TERMS.map(() => [0, 0, 0]);
  const weights = TERMS.map(() => 0);
  for (let j = 0, i = 0; j < HIGH; j++) {
    for (let k = 0; k < WIDE; k++, i += 4) {
      const z = ((j + 0.5) / HIGH) * 2 - 1;
      const r = Math.sqrt(1 - z * z);
      const a = ((k + 0.5) / WIDE) * 2 * Math.PI;
      terms([r * Math.cos(a), r * Math.sin(a), z]).forEach((term, n) => {
        weights[n] += term * term;
        for (let c = 0; c < 3; c++) sums[n][c] += term * BRIGHT * (pixels[i + c] / 255) ** 2;
      });
    }
  }
  const parts = TERMS.map((term, n) => `vec3(${sums[n].map((sum) => (sum / weights[n]).toFixed(6))}) * (${term})`);
  edit('envmap_physical_pars_fragment', '#ifdef USE_ENVMAP', `#ifdef USE_ENVMAP
	mediump vec3 roomLight( const in mediump vec3 d ) { return ${parts.join(' + ')}; }`);
}

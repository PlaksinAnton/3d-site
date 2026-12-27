// The full source model as it is: 4K WebP textures, 92 separate parts, real glass.
import { GLTFLoader } from '../../site/vendor/three/loaders/GLTFLoader.js';
import { DRACOLoader } from '../../site/vendor/three/loaders/DRACOLoader.js';

const draco = new DRACOLoader().setDecoderPath(new URL('../../site/vendor/three/libs/draco/', import.meta.url).href);
const url = new URL('../../model/Enigma_I_web.glb', import.meta.url).href;
const { scene } = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
draco.dispose();
const root = scene.getObjectByName('Enigma');
root.traverse((object) => { if (object.isMesh) object.castShadow = object.receiveShadow = true; });

export const createPlaceholder = () => root;

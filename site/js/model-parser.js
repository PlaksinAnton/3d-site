// The part of the loader that needs three.js: Meshopt geometry, KTX2 textures.
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { KTX2Loader } from '../vendor/three/loaders/KTX2Loader.js';
import { MeshoptDecoder } from '../vendor/three/libs/meshopt_decoder.module.js';

export async function parseModel(bytes, renderer, decoders) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const textures = renderer && new KTX2Loader().setTranscoderPath(decoders).setWorkerLimit(2).detectSupport(renderer);
  if (textures) loader.setKTX2Loader(textures);
  try {
    const { scene } = await loader.parseAsync(bytes, '');
    const root = scene.getObjectByName('Enigma');
    if (!root) throw new Error('The model file has no node "Enigma"');
    return root;
  } finally {
    textures?.dispose(); // stops the workers
  }
}

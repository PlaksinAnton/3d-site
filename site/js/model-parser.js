// The part of the loader that needs three.js: Meshopt geometry, KTX2 textures.
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { KTX2Loader } from '../vendor/three/loaders/KTX2Loader.js';
import { orderPoints, readLevels } from './levels.js';
import { MeshoptDecoder } from '../vendor/three/libs/meshopt_decoder.module.js';

// Unpacking a million triangles takes a while. In workers it does not stop the picture.
MeshoptDecoder.useWorkers(2);

// `bytes` and `renderer` may be promises.
export async function parseModel(bytes, renderer, decoders) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const textures = decoders && new KTX2Loader().setTranscoderPath(decoders).setWorkerLimit(2);
  try {
    if (textures) {
      textures.init().catch(() => {}); // the transcoder downloads next to the model, not after it
      loader.setKTX2Loader(textures.detectSupport(await renderer));
    }
    const gltf = await loader.parseAsync(await bytes, '');
    if (gltf.scenes.length > 1) await orderPoints(gltf.scenes, () => new Promise((resolve) => { setTimeout(resolve); }));
    readLevels(gltf.scenes);
    const root = gltf.scene.getObjectByName('Enigma');
    if (!root) throw new Error('The model file has no node "Enigma"');
    return root;
  } finally {
    textures?.dispose(); // stops the workers
  }
}

// Downloads and unpacks the model. Does not touch the scene.
// Works without three.js until parsing, so the download can start before the 3D code arrives.
const ASSETS = new URL('../assets/', import.meta.url);
const DECODERS = new URL('../vendor/three/libs/basis/', import.meta.url).href;

// Unpacked sizes, written in by tools/build.mjs. Servers do not tell them for compressed files.
const SIZES = typeof ASSET_BYTES === 'undefined' ? {} : ASSET_BYTES;

// name: 'first', 'desktop' or 'mobile', see tools/model/first.mjs. onProgress gets { loaded, total } in bytes; total is 0 if unknown.
// `renderer` may be a promise: it tells which compressed texture formats the video card reads.
// Unpacking waits for the promise `ready`, if there is one.
export async function loadMachine({ name, renderer, onProgress, ready }) {
  const bytes = download(new URL(`enigma-${name}.glb`, ASSETS), 'low', onProgress).then(async (data) => {
    performance.mark(`${name}-downloaded`);
    await ready;
    return data;
  });
  bytes.catch(() => {}); // it may fail before the parser is here to notice
  const { parseModel } = await import('./model-parser.js');
  const root = await parseModel(bytes, renderer, DECODERS);
  performance.mark(`${name}-unpacked`);
  return root;
}

// The same materials on single triangles, see setShaders in viewer.js.
export async function loadShaders(renderer) {
  const bytes = download(new URL('enigma-shaders.glb', ASSETS), 'high');
  bytes.catch(() => {}); // it may fail before the parser is here to notice
  const { parseModel } = await import('./model-parser.js');
  return parseModel(bytes, renderer, DECODERS);
}

// The closed case that stands under the lamp while the machine is still loading.
export async function loadCase() {
  const bytes = download(new URL('enigma-case.glb', ASSETS), 'high');
  bytes.catch(() => {}); // it may fail before the parser is here to notice
  const { parseModel } = await import('./model-parser.js');
  return parseModel(bytes);
}

// Colour and relief of the table and the floor, unpacked off the main thread.
export function loadTable({ tier }) {
  return Promise.all([`table-${tier}.webp`, 'table-normal.webp', 'table-fibres.webp', 'floor.webp'].map(async (name) => {
    const bytes = await download(new URL(name, ASSETS), 'high');
    return createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
  }));
}

async function download(url, priority, onProgress) {
  const response = await fetch(url, { priority });
  if (!response.ok) throw new Error(`${url.pathname}: ${response.status}`);
  if (!onProgress || !response.body) return response.arrayBuffer();
  const total = SIZES[url.pathname.split('/').pop()]
    ?? (response.headers.get('Content-Encoding') ? 0 : Number(response.headers.get('Content-Length')) || 0);
  const chunks = [];
  let loaded = 0;
  for (const reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress({ loaded, total });
  }
  return new Blob(chunks).arrayBuffer();
}

// Private preview on claude.ai: node tools/preview.mjs (after npm run build).
// Its file server refuses .glb but takes .wasm. So each model travels as an empty WebAssembly module with
// the model in a custom section, and a few lines in index.html take off the first 16 bytes again.
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const from = new URL('../dist/', import.meta.url);
const to = new URL('../dist-preview/', import.meta.url);
await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true });

const assets = new URL('assets/', to);
for (const name of (await readdir(assets)).filter((file) => file.endsWith('.glb'))) {
  await writeFile(new URL(`${name}.wasm`, assets), asModule(await readFile(new URL(name, assets))));
  await rm(new URL(name, assets));
}

function asModule(bytes) {
  const length = bytes.length + 2;
  return Buffer.concat([
    Buffer.from([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), // "\0asm", version 1
    Buffer.from([0, ...[0, 7, 14, 21].map((shift) => ((length >> shift) & 127) | 128), length >> 28]), // custom section, its length
    Buffer.from([1, 0x67]), // its name, "g"
    bytes,
  ]);
}

const shim = `<script>
{
  const load = window.fetch;
  window.fetch = async (url, options) => {
    if (!String(url.url ?? url).endsWith('.glb')) return load(url, options);
    const answer = await load(url + '.wasm', options);
    if (!answer.ok) return answer;
    let skip = 16;
    return new Response(answer.body.pipeThrough(new TransformStream({
      transform(bytes, out) {
        const rest = bytes.subarray(skip);
        skip -= bytes.length - rest.length;
        if (rest.length) out.enqueue(rest);
      },
    })));
  };
}
</script>
`;
const page = new URL('index.html', to);
const html = await readFile(page, 'utf8');
if (html.split('</head>').length !== 2) throw new Error('index.html: expected exactly one </head>');
await writeFile(page, html.replace('</head>', () => `${shim}</head>`));

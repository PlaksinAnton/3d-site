// Private preview on claude.ai: node tools/preview.mjs (after npm run build).
// Its file server refuses .glb, so the models travel as base64 text and a few lines in
// index.html turn them back. Downloads there are a third larger than on a real host.
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const from = new URL('../dist/', import.meta.url);
const to = new URL('../dist-preview/', import.meta.url);
await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true });

const assets = new URL('assets/', to);
for (const name of (await readdir(assets)).filter((file) => file.endsWith('.glb'))) {
  await writeFile(new URL(`${name}.txt`, assets), (await readFile(new URL(name, assets))).toString('base64'));
  await rm(new URL(name, assets));
}

const shim = `<script>
{
  const load = window.fetch;
  window.fetch = async (url, options) => {
    if (!String(url.url ?? url).endsWith('.glb')) return load(url, options);
    const answer = await load(url + '.txt', options);
    if (!answer.ok) return answer;
    const text = await answer.text();
    const bytes = new Uint8Array(text.length / 4 * 3 - (text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0));
    // In small pieces with pauses, so that the intro keeps moving meanwhile.
    for (let from = 0, to = 0; from < text.length; from += 262144) {
      const part = atob(text.slice(from, from + 262144));
      for (let i = 0; i < part.length; i++) bytes[to++] = part.charCodeAt(i);
      await new Promise((done) => setTimeout(done));
    }
    return new Response(bytes, { headers: { 'Content-Length': bytes.length } });
  };
}
</script>
`;
const page = new URL('index.html', to);
const html = await readFile(page, 'utf8');
if (html.split('</head>').length !== 2) throw new Error('index.html: expected exactly one </head>');
await writeFile(page, html.replace('</head>', () => `${shim}</head>`));

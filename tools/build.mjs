// Puts the finished site into dist/: node tools/build.mjs (after npm install)
// Bundles and minifies the code. Names get a hash, so browsers may keep the files for good.
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const site = path.join(root, 'site');
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist);

const common = { bundle: true, minify: true, metafile: true, entryNames: '[name]-[hash]', target: ['chrome111', 'safari16.4', 'firefox115'], logLevel: 'warning' };
const models = (await readdir(path.join(site, 'assets'))).filter((file) => file.endsWith('.glb'));
const sizes = Object.fromEntries(await Promise.all(models.map(async (file) => [file, (await stat(path.join(site, 'assets', file))).size])));
const scripts = await build({
  ...common,
  define: { ASSET_BYTES: JSON.stringify(sizes) },
  entryPoints: [path.join(site, 'js/app.js')],
  outdir: path.join(dist, 'js'),
  chunkNames: '[name]-[hash]',
  format: 'esm',
  splitting: true, // three.js stays out of the first file
  alias: { three: path.join(site, 'vendor/three/three.module.js') },
});
const styles = await build({ ...common, entryPoints: [path.join(site, 'css/style.css')], outdir: path.join(dist, 'css'), external: ['../fonts/*'], loader: { '.webp': 'dataurl' } });

const output = ({ metafile }, entry) => Object.entries(metafile.outputs)
  .find(([, { entryPoint }]) => entryPoint && path.basename(entryPoint) === entry)[0];
const relative = (file) => path.relative(dist, path.resolve(file)).split(path.sep).join('/');

const replaceOnce = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`index.html: expected exactly one ${from}`);
  return text.replace(from, to);
};
let html = await readFile(path.join(site, 'index.html'), 'utf8');
html = replaceOnce(html, 'css/style.css', relative(output(styles, 'style.css')));
html = replaceOnce(html, 'js/app.js', relative(output(scripts, 'app.js')));
html = replaceOnce(html, /<script type="importmap">.*?<\/script>\n/s, '');
// The 3D code is found late: app.js asks for the viewer, the viewer for three.js. On the machine
// page all of it is needed at once, so it starts downloading together with app.js.
const early = Object.keys(scripts.metafile.outputs).map(relative).filter((file) => !/\/(app|perf)-/.test(file));
html = replaceOnce(html, '</head>', `<script>if (['', '#machine'].includes(location.hash)) for (const href of ${JSON.stringify(early)}) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href }));</script>\n</head>`);
await writeFile(path.join(dist, 'index.html'), html);

for (const folder of ['fonts', 'assets', 'vendor/three/libs/basis']) await cp(path.join(site, folder), path.join(dist, folder), { recursive: true });
await cp(path.join(site, 'vendor/three/LICENSE'), path.join(dist, 'vendor/three/LICENSE'));

for (const [file, { bytes }] of Object.entries({ ...scripts.metafile.outputs, ...styles.metafile.outputs })) console.log(`${(bytes / 1000).toFixed(1).padStart(8)} KB  ${relative(file)}`);

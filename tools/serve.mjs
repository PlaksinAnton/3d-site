// Local web server with compression and caching: node tools/serve.mjs [folder] [port]
// Files with a hash in the name are kept for a year; the rest are checked by ETag and not sent again if unchanged.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
};
// Meshopt geometry is made to be packed once more on the way: about a sixth less for the models.
const COMPRESS = new Set(['.glb', '.html', '.css', '.js', '.json', '.wasm', '.txt']);
const HASHED = /-[A-Z0-9]{8}\.\w+$/; // the names esbuild gives

export function createServer(root, { compress = true, onSent } = {}) {
  root = path.resolve(root);
  const packed = new Map();
  return http.createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      let file = path.join(root, decodeURIComponent(pathname));
      if (file !== root && !file.startsWith(root + path.sep)) throw new Error('outside');
      let info = await stat(file);
      if (info.isDirectory()) {
        if (!pathname.endsWith('/')) return response.writeHead(301, { Location: `${pathname}/` }).end();
        file = path.join(file, 'index.html');
        info = await stat(file);
      }
      const type = path.extname(file);
      const accepted = request.headers['accept-encoding'] ?? '';
      const encoding = !compress || !COMPRESS.has(type) ? '' : /\bbr\b/.test(accepted) ? 'br' : /\bgzip\b/.test(accepted) ? 'gzip' : '';
      const etag = `"${createHash('sha1').update(`${file}${info.size}${info.mtimeMs}${encoding}`).digest('hex').slice(0, 16)}"`;
      const headers = {
        'Content-Type': TYPES[type] ?? 'application/octet-stream',
        'Cache-Control': HASHED.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache',
        ETag: etag,
        Vary: 'Accept-Encoding',
      };
      if (request.headers['if-none-match'] === etag) return response.writeHead(304, headers).end();
      if (!encoding) {
        response.writeHead(200, { ...headers, 'Content-Length': info.size });
        onSent?.(pathname, info.size, info.size);
        return createReadStream(file).pipe(response);
      }
      if (!packed.has(etag)) {
        const data = await readFile(file);
        packed.set(etag, encoding === 'br'
          ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } })
          : gzipSync(data, { level: 9 }));
      }
      const body = packed.get(etag);
      response.writeHead(200, { ...headers, 'Content-Encoding': encoding, 'Content-Length': body.length });
      onSent?.(pathname, body.length, info.size);
      response.end(body);
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [folder = 'dist', port = '8080'] = process.argv.slice(2);
  createServer(folder).listen(Number(port), () => console.log(`http://localhost:${port} (${folder})`));
}

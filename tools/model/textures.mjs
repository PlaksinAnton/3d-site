// Shrinks the atlases. Pixels outside the drawn surfaces are black in the source and would
// bleed into the edges when the texture gets smaller, so they are left out and filled from their neighbours.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { fillTriangle } from './pack.mjs';

const KTX = process.env.KTX ?? 'ktx';
const OUT = new URL('out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// 1 where a triangle of the given parts lies.
export function coverage(parts, size) {
  const mask = new Uint8Array(size * size);
  for (const { uv, index } of parts) for (let t = 0; t < index.length; t += 3) {
    const at = (i) => [uv[index[i] * 2] * size, uv[index[i] * 2 + 1] * size];
    fillTriangle(...at(t), ...at(t + 1), ...at(t + 2), size, size, (x, y) => { mask[y * size + x] = 1; });
  }
  return mask;
}

export async function readPixels(image) {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, size: info.width };
}

// Averages only covered pixels, then fills the empty ones from coarser levels.
export function shrink({ data, size }, mask, target) {
  let level = { size, color: data, weight: mask };
  const chain = [];
  while (level.size > 1) {
    if (level.size <= target) chain.push(level);
    level = halve(level);
  }
  chain.push(level);
  for (let i = chain.length - 2; i >= 0; i--) {
    const { size: n, color, weight } = chain[i], coarse = chain[i + 1];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const p = y * n + x;
      if (weight[p]) continue;
      const q = (y >> 1) * coarse.size + (x >> 1);
      for (let c = 0; c < 3; c++) color[p * 3 + c] = coarse.color[q * 3 + c];
    }
  }
  return { size: target, data: Buffer.from(Uint8Array.from(chain[0].color, Math.round)) };
}

function halve({ size, color, weight }) {
  const n = size / 2, out = new Float32Array(n * n * 3), sum = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let total = 0, r = 0, g = 0, b = 0;
    for (const p of [2 * y * size + 2 * x, 2 * y * size + 2 * x + 1, (2 * y + 1) * size + 2 * x, (2 * y + 1) * size + 2 * x + 1]) {
      const w = weight[p];
      if (!w) continue;
      total += w; r += w * color[p * 3]; g += w * color[p * 3 + 1]; b += w * color[p * 3 + 2];
    }
    const q = y * n + x;
    if (total) { out[q * 3] = r / total; out[q * 3 + 1] = g / total; out[q * 3 + 2] = b / total; }
    sum[q] = total / 4;
  }
  return { size: n, color: out, weight: sum };
}

// Hidden contact areas of the baked normal maps hold broken vectors. Make them flat.
export function repairNormals({ data }) {
  for (let i = 0; i < data.length; i += 3) if (data[i + 2] < 140) { data[i] = data[i + 1] = 128; data[i + 2] = 255; }
}

// quality: 1..255 for the small ETC1S format, or 'uastc' for the precise one.
// Encoding is slow, so finished textures stay in out/ under a name made from their content.
export async function toKtx2({ data, size, channels = 3 }, { srgb, quality }) {
  const encoding = quality === 'uastc'
    ? ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '3', '--zstd', '19']
    : ['--encode', 'basis-lz', '--clevel', '3', '--qlevel', String(quality)];
  const args = ['create', '--format', `R8G8B8${channels === 4 ? 'A8' : ''}_${srgb ? 'SRGB' : 'UNORM'}`,
    '--assign-tf', srgb ? 'srgb' : 'linear', '--generate-mipmap', ...encoding];
  const name = OUT + createHash('sha1').update(data).update(args.join()).digest('hex').slice(0, 16);
  const png = `${name}.png`, ktx = `${name}.ktx2`;
  if (!existsSync(ktx)) {
    await sharp(data, { raw: { width: size, height: size, channels } }).png({ compressionLevel: 1 }).toFile(png);
    await promisify(execFile)(KTX, [...args, png, ktx]);
  }
  return readFileSync(ktx);
}

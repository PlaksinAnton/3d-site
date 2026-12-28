// Reads pictures and packs them for the video card.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import sharp from 'sharp';

const KTX = process.env.KTX ?? 'ktx';
const OUT = new URL('out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

export async function readPixels(image) {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, size: info.width };
}

// `image` is a file or its bytes.
export async function resize(image, size) {
  const { data } = await sharp(image).removeAlpha().resize(size, size, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  return { data, size };
}

// quality: 1..255 for the small ETC1S format, or 'uastc' for the precise one.
// Encoding is slow, so finished textures stay in out/ under a name made from their content.
export async function toKtx2({ data, size, channels = 3 }, { srgb, quality, rdo = 3 }) {
  const encoding = quality === 'uastc'
    ? ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', String(rdo), '--zstd', '19']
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

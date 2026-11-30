import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { driveFileId, downloadDriveImage, readLimited } from './cms-google.mjs';

const publicRoot = path.resolve('public');
const MAX_BYTES = 15 * 1024 * 1024;

export function localImagePath(value) {
  if (!value.startsWith('/') || value.startsWith('//') || /[?#\\\0]/.test(value)) throw new Error('Local image paths must start with / and contain no query or fragment');
  const resolved = path.resolve(publicRoot, '.' + value);
  if (!resolved.startsWith(publicRoot + path.sep)) throw new Error('Image must be inside the public directory');
  return resolved;
}

function publicAddress(address) {
  if (isIP(address) === 6) return !/^(::|f[cd]|fe[89ab])/i.test(address);
  const [a, b] = address.split('.').map(Number);
  return a > 0 && a !== 10 && a !== 127 && a < 224 && !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && b === 168) && !(a === 100 && b >= 64 && b <= 127);
}

async function downloadPublicImage(value) {
  let url = new URL(value);
  for (let redirects = 0; redirects <= 5; redirects++) {
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) throw new Error('Image URL must use public HTTPS');
    const addresses = await lookup(url.hostname, { all: true });
    if (!addresses.length || addresses.some(({ address }) => !publicAddress(address))) throw new Error('Image URL must not point to a local or private network');
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const next = response.headers.get('location');
      if (!next) throw new Error('Image redirect has no destination');
      await response.body?.cancel();
      url = new URL(next, url); continue;
    }
    if (!response.ok) throw new Error(`Image download returned HTTP ${response.status}`);
    return readLimited(response, MAX_BYTES);
  }
  throw new Error('Too many image redirects');
}

export async function importImage(value) {
  let bytes;
  const local = value.startsWith('/');
  if (local) bytes = await readFile(localImagePath(value));
  else {
    const id = driveFileId(value);
    bytes = id ? await downloadDriveImage(id, { maxBytes: MAX_BYTES }) : await downloadPublicImage(value);
  }
  if (bytes.length > MAX_BYTES) throw new Error('Image exceeds 15 MB');
  let metadata;
  try { metadata = await sharp(bytes, { limitInputPixels: 40000000 }).metadata(); }
  catch { throw new Error('Image cannot be decoded; use an original JPG, PNG, WebP or AVIF cover'); }
  const extensions = { jpeg: 'jpg', png: 'png', webp: 'webp', heif: 'avif' };
  const extension = extensions[metadata.format];
  if (!extension || !metadata.width || !metadata.height || metadata.pages > 1) throw new Error('Use a single JPG, PNG, WebP or AVIF image');
  if (local) return { src: value, width: metadata.width, height: metadata.height };
  const filename = `${createHash('sha256').update(bytes).digest('hex')}.${extension}`;
  const directory = path.join(publicRoot, 'cms-media');
  await mkdir(directory, { recursive: true });
  // Preserve the original image bytes: no generated or reconstructed covers.
  await writeFile(path.join(directory, filename), bytes);
  return { src: `/cms-media/${filename}`, width: metadata.width, height: metadata.height };
}

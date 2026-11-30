/**
 * Generates the PWA PNG icons without any image library: a tiny rasteriser draws the
 * Nexoria sigil (gold four-point star in a ring on a deep violet background) and a
 * minimal PNG encoder (zlib from Node) writes the files. Also writes favicon.svg.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(join(root, 'icons'), { recursive: true });

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a + (b - a) * t;

function sigil(size, { padding = 0, rounded = true }) {
  const S = 4; // supersampling
  return png(size, (px, py) => {
    let acc = [0, 0, 0, 0];
    for (let sy = 0; sy < S; sy++) {
      for (let sx = 0; sx < S; sx++) {
        const x = (px + (sx + 0.5) / S) / size;
        const y = (py + (sy + 0.5) / S) / size;
        const c = sample(x, y, padding, rounded);
        acc = acc.map((v, i) => v + c[i]);
      }
    }
    return acc.map((v) => Math.round(v / (S * S)));
  });
}

function sample(x, y, padding, rounded) {
  // Background with rounded corners (or full bleed for maskable).
  const r = 0.22;
  if (rounded) {
    const dx = Math.max(0, Math.abs(x - 0.5) - (0.5 - r));
    const dy = Math.max(0, Math.abs(y - 0.5) - (0.5 - r));
    if (dx * dx + dy * dy > r * r) return [0, 0, 0, 0];
  }
  const d = Math.hypot(x - 0.5, y - 0.42);
  let col = [mix(58, 11, Math.min(1, d * 1.6)), mix(44, 10, Math.min(1, d * 1.6)), mix(120, 26, Math.min(1, d * 1.6)), 255];
  // Work in the inner coordinate system (padding for maskable safe zone).
  const s = 1 - padding * 2;
  const ix = (x - padding) / s - 0.5;
  const iy = (y - padding) / s - 0.5;
  const rr = Math.hypot(ix, iy);
  // Glow
  const glow = Math.max(0, 1 - rr / 0.42);
  col = [col[0] + 90 * glow * glow, col[1] + 70 * glow * glow, col[2] + 40 * glow * glow, 255];
  // Ring
  if (Math.abs(rr - 0.36) < 0.018) col = [244, 201, 93, 255];
  // Four-point star: |x|^p + |y|^p < k (astroid-like)
  const ax = Math.abs(ix) / 0.34;
  const ay = Math.abs(iy) / 0.34;
  const star = Math.pow(ax, 0.55) + Math.pow(ay, 0.55);
  if (star < 1) {
    const t = Math.min(1, star);
    col = [mix(255, 244, t), mix(246, 190, t), mix(214, 80, t), 255];
  }
  return col.map((v, i) => (i === 3 ? v : Math.max(0, Math.min(255, v))));
}

writeFileSync(join(root, 'icons', 'icon-192.png'), sigil(192, { rounded: true }));
writeFileSync(join(root, 'icons', 'icon-512.png'), sigil(512, { rounded: true }));
writeFileSync(join(root, 'icons', 'icon-maskable-512.png'), sigil(512, { padding: 0.12, rounded: false }));
writeFileSync(join(root, 'icons', 'apple-touch-icon.png'), sigil(180, { padding: 0.06, rounded: false }));

writeFileSync(
  join(root, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#3a2c78"/><stop offset="1" stop-color="#0b0a1a"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><circle cx="32" cy="32" r="23" fill="none" stroke="#f4c95d" stroke-width="2"/><path d="M32 10l4.5 17.5L54 32l-17.5 4.5L32 54l-4.5-17.5L10 32l17.5-4.5z" fill="#f4c95d"/></svg>\n`,
);
console.log('Icons generated in public/icons');

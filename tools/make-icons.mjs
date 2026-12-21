// 產生 PNG 圖示（與 icons/icon.svg 同樣的圖案）：node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const rrect = (x, y, w, h, r) => (px, py) => {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const cx = Math.max(x + r, Math.min(px, x + w - r)), cy = Math.max(y + r, Math.min(py, y + h - r));
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
};
const rect = (x, y, w, h) => (px, py) => px >= x && px <= x + w && py >= y && py <= y + h;
const circ = (cx, cy, r) => (px, py) => (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
const shapes = [
  [rrect(0, 0, 512, 512, 112), '#12141a'],
  [rrect(96, 80, 320, 352, 18), '#3a2a1d'],
  ...[168, 256, 344].map((y) => [rect(96, y - 4, 320, 8), '#b9b2a6']),
  [rect(96, 77, 320, 14), '#efe8d8'],
  ...[144, 208, 272, 336, 388].map((x) => [rect(x - 3, 80, 6, 352), '#d9d2c4']),
  [circ(144, 212, 30), '#ff5d6c'], [circ(272, 300, 30), '#ff9a3c'], [circ(336, 212, 30), '#f2d14b'], [circ(208, 388, 30), '#5aa9ff'],
].map(([f, c]) => [f, hex(c)]);

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  const s = 512 / size, SS = 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = (x + (sx + 0.5) / SS) * s, Y = (y + (sy + 0.5) / SS) * s;
      let col = null;
      for (const [f, c] of shapes) if (f(X, Y)) col = c;
      if (col) { r += col[0]; g += col[1]; b += col[2]; a++; }
    }
    const i = (y * size + x) * 4, n = SS * SS;
    px[i] = a ? r / a : 0; px[i + 1] = a ? g / a : 0; px[i + 2] = a ? b / a : 0; px[i + 3] = Math.round((a / n) * 255);
  }
  return png(size, px);
}
function crc32(buf) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return ~crc >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const size of [180, 192, 512]) { writeFileSync(join(out, `icon-${size}.png`), render(size)); console.log('icon', size); }

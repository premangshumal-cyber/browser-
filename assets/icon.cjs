// Rasterise the two rounded waves at icon resolution. electron-builder derives each OS icon.
const { mkdirSync, writeFileSync } = require('node:fs');
const { deflateSync } = require('node:zlib');
const path = require('node:path');
const brand = require('../src/shared/brand.json');
const size = 512;
const rgb = brand.accent
  .slice(1)
  .match(/../g)
  .map((x) => parseInt(x, 16));
const data = Buffer.alloc((size * 4 + 1) * size);
const radius = 102;
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
    const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
    const alpha = Math.max(0, Math.min(1, radius + 0.5 - Math.hypot(dx, dy)));
    const waveX = Math.min(389, Math.max(123, x));
    const curve = 32 * Math.sin(((waveX - 123) / 266) * Math.PI * 2);
    const gap = Math.min(...[216, 292].map((base) => Math.hypot(x - waveX, y - base - curve)));
    const ink = Math.max(0, Math.min(1, 15.5 - gap));
    const i = y * (size * 4 + 1) + 1 + x * 4;
    rgb.forEach((c, k) => (data[i + k] = Math.round(c * (1 - ink) + [240, 249, 237][k] * ink)));
    data[i + 3] = Math.round(alpha * 255);
  }
function chunk(name, bytes) {
  const type = Buffer.from(name),
    length = Buffer.alloc(4),
    checksum = Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);
  let crc = 0xffffffff;
  for (const n of Buffer.concat([type, bytes])) {
    crc ^= n;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  checksum.writeUInt32BE(~crc >>> 0);
  return Buffer.concat([length, type, bytes, checksum]);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(size);
header.writeUInt32BE(size, 4);
header[8] = 8;
header[9] = 6;
const dir = path.join(__dirname, '../out/branding');
mkdirSync(dir, { recursive: true });
writeFileSync(
  path.join(dir, 'icon.png'),
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);

/**
 * Draws the shell's icons: the tray's, and the application's.
 *
 * A shell that has to keep running after its last window closes needs a way
 * back, and on Windows and Linux that way is a tray item — which needs an icon.
 * The icon is generated rather than drawn by hand so it is reproducible, and so
 * the sizes macOS wants (16, and 32 for `@2x`) come from one shape instead of
 * from two files that drift apart.
 *
 * Usage: `node scripts/make-tray-icons.mjs [--preview]`.
 * `--preview` also writes a 256px copy to the assets folder for looking at.
 *
 * The shape is a page with two lines of writing on it: the "a thought, written
 * down" the application is about, drawn as an outline so it stays legible at
 * sixteen pixels.
 */

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

/** Signed distance to the outline of a rounded rectangle. */
const distanceToBox = (x, y, halfWidth, halfHeight, radius) => {
  const dx = Math.abs(x) - halfWidth + radius;
  const dy = Math.abs(y) - halfHeight + radius;
  return (
    Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius
  );
};

/** Signed distance to a line segment. */
const distanceToLine = (x, y, x1, y1, x2, y2) => {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - x1 - t * vx, y - y1 - t * vy);
};

/** Whether a sub-sample falls on the glyph, in the glyph's own 16-unit grid. */
const isInk = (x, y) =>
  Math.abs(distanceToBox(x, y, 5.4, 6.4, 1.8)) < 0.85 ||
  distanceToLine(x, y, -2.6, -1.4, 2.6, -1.4) < 0.75 ||
  distanceToLine(x, y, -2.6, 1.6, 1.2, 1.6) < 0.75;

/**
 * Rasterises the glyph.
 * @param size - Edge length in pixels.
 * @param rgb - Ink colour.
 * @returns RGBA pixels, row-major.
 */
const draw = (size, rgb) => {
  const samples = 4;
  const unit = size / 16;
  const pixels = Buffer.alloc(size * size * 4);

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      let covered = 0;
      for (let subRow = 0; subRow < samples; subRow += 1) {
        for (let subColumn = 0; subColumn < samples; subColumn += 1) {
          const x = (column + (subColumn + 0.5) / samples - size / 2) / unit;
          const y = (row + (subRow + 0.5) / samples - size / 2) / unit;
          if (isInk(x, y)) {
            covered += 1;
          }
        }
      }

      const offset = (row * size + column) * 4;
      pixels[offset] = rgb[0];
      pixels[offset + 1] = rgb[1];
      pixels[offset + 2] = rgb[2];
      pixels[offset + 3] = Math.round((covered / (samples * samples)) * 255);
    }
  }

  return pixels;
};

/** The PNG CRC-32 of a chunk. */
const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

/** Wraps raw pixels in the smallest PNG that carries them. */
const toPng = (size, pixels) => {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let row = 0; row < size; row += 1) {
    pixels.copy(raw, row * stride + 1, row * size * 4, (row + 1) * size * 4);
  }

  const chunk = (type, body) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    const payload = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(payload));
    return Buffer.concat([length, payload, crc]);
  };

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // Bit depth.
  header[9] = 6; // RGBA, one byte per channel.

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const BLACK = [0, 0, 0];
/** A mid tone, so one icon reads on both a light and a dark tray. */
const GREY = [138, 138, 142];

mkdirSync(ASSETS, { recursive: true });

const write = (name, size, rgb) => {
  const path = join(ASSETS, name);
  writeFileSync(path, toPng(size, draw(size, rgb)));
  return path;
};

/*
 * macOS tints a "Template" image itself, so those two files are black with
 * alpha and nothing else. The other platforms show the image as it is.
 */
const written = [
  write('trayTemplate.png', 16, BLACK),
  write('trayTemplate@2x.png', 32, BLACK),
  write('tray.png', 32, GREY),
  /*
   * The application icon, at the size the packagers want (`ADR-0076`): one
   * square PNG is what electron-builder turns into `.icns` and `.ico`, and it
   * has to be at least 512 or the conversion refuses.
   */
  write('icon.png', 1024, GREY),
];

if (process.argv.includes('--preview')) {
  written.push(write('tray-preview.png', 256, GREY));
}

for (const path of written) {
  console.log('wrote', path);
}

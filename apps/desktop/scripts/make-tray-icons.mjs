/**
 * Draws the shell's icons from the product's mark (`ADR-0242`).
 *
 * The mark is `docs/assets/logo/logo-app-512.svg` — a rounded square in the
 * brand colour with the letters "OD" in white — and it is what the web
 * application's favicon, Storybook and `docs/design-system.md` §10 already
 * show. Until this round the shell drew a **second** mark of its own (a grey
 * page with two lines), so the application wore a face nothing else in the
 * product had. Measured on the packaged build: every image inside
 * `Contents/Resources/icon.icns` was `#8a8a8e`, and the mark's `#5856D6`
 * appeared nowhere.
 *
 * One source, four files:
 *
 * * `icon.png` — the application, at the size electron-builder wants (it turns
 *   one square PNG into `.icns` and `.ico`, and refuses anything under 512).
 * * `trayTemplate.png` / `@2x` — macOS tints a "Template" image itself, so
 *   these are black with alpha and nothing else.
 * * `tray.png` — Windows and Linux show the image as it is, so this one is the
 *   mark.
 *
 * The tray glyph is **not** a shrunken application icon: at sixteen pixels the
 * mark's square is a blob and its outline is a hairline, so the tray carries
 * the two letters alone, drawn with their own weight — the same reason every
 * platform ships two drawings. Everything else is read out of the SVG (canvas,
 * corner radius, colour, the letters, their size), so there is one mark and not
 * two; `icons.test.ts` reads both the SVG and the PNGs and fails if they drift.
 *
 * Usage: `node scripts/make-tray-icons.mjs [--into=DIR] [--preview[=DIR]]`.
 * `--into` writes somewhere other than `assets/`, which is how
 * `icons.test.ts` asks what this script would produce and compares it with what
 * is committed.
 * `--preview` also writes 256px copies to `/tmp/orgdown-icons` for looking at.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(HERE, '..', 'assets');
const MARK = join(HERE, '..', '..', '..', 'docs', 'assets', 'logo', 'logo-app-512.svg');

/** Signed distance to the outline of a rounded rectangle. */
const distanceToBox = (x, y, halfWidth, halfHeight, radius) => {
  const dx = Math.abs(x) - halfWidth + radius;
  const dy = Math.abs(y) - halfHeight + radius;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
};

/** Signed distance to the outline of a circle. */
const distanceToRing = (x, y, centreX, centreY, radius) =>
  Math.hypot(x - centreX, y - centreY) - radius;

/**
 * Whether a point is on the outline of an ellipse.
 *
 * The distance is measured after scaling by the vertical radius, which is what
 * keeps the stroke the same weight all the way round a wide bowl.
 */
const onEllipseOutline = (x, y, centreX, centreY, radiusX, radiusY, half) => {
  const scaled = Math.hypot((x - centreX) / radiusX, (y - centreY) / radiusY) * radiusY;
  return Math.abs(scaled - radiusY) <= half;
};

/** Turns `#rrggbb` into three channels. */
const hexToRgb = (hex) =>
  [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));

/**
 * Reads the mark out of its SVG.
 *
 * Only the parts a machine can read are read: the canvas, the corner radius,
 * the fill, the letters and their size. Anything the parser cannot find is a
 * hard failure — this script draws *that* mark, and a mark it cannot read is a
 * mark it must not guess.
 *
 * @returns The mark's numbers.
 */
const readMark = () => {
  const source = readFileSync(MARK, 'utf8');
  const canvas = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(source);
  const square = /<rect[^>]*\brx="([\d.]+)"[^>]*\bfill="(#[0-9a-fA-F]{6})"/.exec(source);
  const text = /<text[^>]*\bfont-size="([\d.]+)"[^>]*>([^<]+)<\/text>/.exec(source);
  if (canvas === null || square === null || text === null) {
    throw new Error(
      `${MARK} 里读不到画布 / 圆角 / 颜色 / 字号——这个脚本画的就是那份 mark，读不到就不画。`,
    );
  }

  return {
    canvas: Number(canvas[1]),
    radius: Number(square[1]),
    colour: hexToRgb(square[2]),
    size: Number(text[1]),
    letters: text[2].trim(),
  };
};

/*
 * Bold-sans proportions, in fractions of the font size. They are what turn
 * "font-size 120" into a drawing: cap height for how tall the letters are, stem
 * weight for how heavy, advance for how far apart, and how much wider a "D"
 * bowl is than it is tall. The numbers were matched against a Chromium render
 * of the same SVG (`ADR-0242`), which is as close as a script with no font in
 * it can get to the typeset original.
 */
const CAP_HEIGHT = 0.75;
const STEM = 0.135;
const ADVANCE = 0.74;
/*
 * A bold letter is a little narrower than it is tall, and the "O" and the "D"
 * are the same width; one number covers both, and it is why the "D"'s bowl
 * comes out wide rather than round.
 */
const LETTER = 0.9;

/**
 * Builds the mark's shapes in its own units.
 *
 * @param mark - What `readMark` returned.
 * @returns The square and the letters, as point tests.
 */
const markShapes = (mark) => {
  // Point tests work in the mark's own units, centred: the SVG's origin is its
  // top-left corner, and everything below is a distance from the middle.
  const capHeight = mark.size * CAP_HEIGHT;
  const stroke = mark.size * STEM;
  const half = stroke / 2;
  const advance = mark.size * ADVANCE;
  // `y="54%"` plus `dy=".3em"` is where the baseline lands; the letters sit above it.
  const centreY = mark.canvas * 0.54 + mark.size * 0.3 - capHeight / 2 - mark.canvas / 2;
  const start = -([...mark.letters].length * advance) / 2;

  const letters = [...mark.letters].map((letter, index) => {
    const centreX = start + advance * (index + 0.5);
    const width = capHeight * LETTER;
    const radiusY = (capHeight - stroke) / 2;
    const radiusX = (width - stroke) / 2;
    if (letter === 'O') {
      return (x, y) => onEllipseOutline(x, y, centreX, centreY, radiusX, radiusY, half);
    }
    if (letter === 'D') {
      const left = centreX - width / 2;
      const stem = (x, y) =>
        distanceToBox(x - (left + half), y - centreY, half, capHeight / 2, 0) <= 0;
      const bowl = (x, y) =>
        x >= left + stroke &&
        onEllipseOutline(x, y, left + stroke, centreY, width - stroke - half, radiusY, half);
      return (x, y) => stem(x, y) || bowl(x, y);
    }
    throw new Error(`这个脚本只会画 O 和 D，mark 里写着「${letter}」。`);
  });

  return {
    letters,
    square: (x, y) => distanceToBox(x, y, mark.canvas / 2, mark.canvas / 2, mark.radius) <= 0,
  };
};

/*
 * The tray glyph, in a 16-unit grid: the same two letters, drawn for a place
 * where they are six pixels tall — taller relative to their width and with a
 * stroke a pixel and a half thick, so they survive being tinted and scaled
 * down. `left` is the "O"'s left edge; `gap` is the space before the "D".
 */
const TRAY = {
  height: 7.4,
  stroke: 1.5,
  left: -7.05,
  gap: 0.8,
};

/** Whether a sub-sample falls on the tray glyph, in its own 16-unit grid. */
const isInkTray = (x, y) => {
  const half = TRAY.stroke / 2;
  const centreY = 0;
  const width = TRAY.height * LETTER;
  const radiusY = (TRAY.height - TRAY.stroke) / 2;
  const radiusX = (width - TRAY.stroke) / 2;
  const across = TRAY.left + radiusX + half;
  if (onEllipseOutline(x, y, across, centreY, radiusX, radiusY, half)) {
    return true;
  }

  const left = across + radiusX + half + TRAY.gap;
  const stem = distanceToBox(x - (left + half), y - centreY, half, TRAY.height / 2, 0) <= 0;
  const bowl =
    x >= left + TRAY.stroke &&
    onEllipseOutline(x, y, left + TRAY.stroke, centreY, width - TRAY.stroke - half, radiusY, half);
  return stem || bowl;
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

const SAMPLES = 4;
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];

/**
 * Rasterises the mark.
 *
 * A sub-sample is either on the square, on a letter, or on neither; the pixel
 * is the average of its sub-samples, so the edges are antialiased and the
 * letters stay white where they cross the square.
 *
 * @param size - Edge length in pixels.
 * @param mark - What `readMark` returned.
 * @param lettersOnly - Whether to draw the letters and leave the square out.
 * @returns RGBA pixels, row-major.
 */
const drawMark = (size, mark, lettersOnly) => {
  const shapes = markShapes(mark);
  const unit = size / mark.canvas;
  const pixels = Buffer.alloc(size * size * 4);

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const total = SAMPLES * SAMPLES;
      let covered = 0;
      let red = 0;
      let green = 0;
      let blue = 0;

      for (let subRow = 0; subRow < SAMPLES; subRow += 1) {
        for (let subColumn = 0; subColumn < SAMPLES; subColumn += 1) {
          const x = (column + (subColumn + 0.5) / SAMPLES) / unit - mark.canvas / 2;
          const y = (row + (subRow + 0.5) / SAMPLES) / unit - mark.canvas / 2;
          let ink = null;
          if (shapes.letters.some((letter) => letter(x, y))) {
            ink = WHITE;
          } else if (!lettersOnly && shapes.square(x, y)) {
            ink = mark.colour;
          }
          if (ink === null) {
            continue;
          }
          covered += 1;
          red += ink[0];
          green += ink[1];
          blue += ink[2];
        }
      }

      const offset = (row * size + column) * 4;
      if (covered > 0) {
        pixels[offset] = Math.round(red / covered);
        pixels[offset + 1] = Math.round(green / covered);
        pixels[offset + 2] = Math.round(blue / covered);
        pixels[offset + 3] = Math.round((covered / total) * 255);
      }
    }
  }

  return pixels;
};

/**
 * Rasterises the tray glyph.
 *
 * @param size - Edge length in pixels.
 * @param rgb - Ink colour; the rest is transparent.
 * @returns RGBA pixels, row-major.
 */
const drawGlyph = (size, rgb) => {
  const unit = size / 16;
  const pixels = Buffer.alloc(size * size * 4);

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const total = SAMPLES * SAMPLES;
      let covered = 0;

      for (let subRow = 0; subRow < SAMPLES; subRow += 1) {
        for (let subColumn = 0; subColumn < SAMPLES; subColumn += 1) {
          const x = (column + (subColumn + 0.5) / SAMPLES - size / 2) / unit;
          const y = (row + (subRow + 0.5) / SAMPLES - size / 2) / unit;
          if (isInkTray(x, y)) {
            covered += 1;
          }
        }
      }

      const offset = (row * size + column) * 4;
      pixels[offset] = rgb[0];
      pixels[offset + 1] = rgb[1];
      pixels[offset + 2] = rgb[2];
      pixels[offset + 3] = Math.round((covered / total) * 255);
    }
  }

  return pixels;
};

mkdirSync(ASSETS, { recursive: true });
const mark = readMark();

/** The value of a `--name=value` argument, or `undefined`. */
const argument = (name) => {
  const found = process.argv.find((value) => value.startsWith(`--${name}=`));
  return found === undefined ? undefined : found.slice(found.indexOf('=') + 1);
};

const into = argument('into') ?? ASSETS;
mkdirSync(into, { recursive: true });

const write = (directory, name, png) => {
  const path = join(directory, name);
  writeFileSync(path, png);
  return path;
};

/*
 * macOS tints a "Template" image itself, so those two files are black with
 * alpha and nothing else. The other platforms show the image as it is.
 */
const written = [
  write(into, 'trayTemplate.png', toPng(16, drawGlyph(16, BLACK))),
  write(into, 'trayTemplate@2x.png', toPng(32, drawGlyph(32, BLACK))),
  write(into, 'tray.png', toPng(32, drawMark(32, mark, false))),
  /*
   * The application icon, at the size the packagers want (`ADR-0076`): one
   * square PNG is what electron-builder turns into `.icns` and `.ico`, and it
   * has to be at least 512 or the conversion refuses.
   */
  write(into, 'icon.png', toPng(1024, drawMark(1024, mark, false))),
];

const preview = process.argv.find((value) => value.startsWith('--preview'));
if (preview !== undefined) {
  const directory = argument('preview') ?? '/tmp/orgdown-icons';
  mkdirSync(directory, { recursive: true });
  written.push(write(directory, 'icon-preview.png', toPng(256, drawMark(256, mark, false))));
  written.push(write(directory, 'tray-preview.png', toPng(256, drawGlyph(256, BLACK))));
}

for (const path of written) {
  console.log('wrote', path);
}

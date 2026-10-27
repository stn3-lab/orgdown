/**
 * Draws the shell's icons from the approved orgdown mark (`ADR-0265`).
 *
 * `mark-rounded.svg` is the colour tile shared by the web favicon, the
 * in-product brand lockup, and the desktop application icon. The macOS menu
 * bar uses `mono-1024.svg`, fitted to a 16-unit box, because macOS tints a
 * Template image itself.
 *
 * The renderer is deliberately small: it reads the SVG's view box, rounded
 * rectangle, filled paths and opacity, then rasterises those paths with 4x
 * supersampling. A source shape it cannot understand is a hard failure rather
 * than a second drawing maintained beside the brand kit.
 *
 * Usage: `node scripts/make-tray-icons.mjs [--into=DIR] [--preview[=DIR]]`.
 * `--into` is how `icons.test.ts` asks what this script would produce.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..', '..');
const ASSETS = join(HERE, '..', 'assets');
const MARK = join(REPO, 'docs', 'design', 'logo', 'source', 'masters', 'mark-rounded.svg');
const TEMPLATE_MARK = join(REPO, 'docs', 'design', 'logo', 'source', 'masters', 'mono-1024.svg');
const SAMPLES = 4;
const BLACK = [0, 0, 0];

/** Reads one XML attribute out of a tag. */
const attribute = (tag, name) => {
  const match = new RegExp(`\\b${name}="([^"]*)"`, 'iu').exec(tag);
  return match?.[1];
};

/** Turns `#rrggbb` into three channels. */
const hexToRgb = (hex) => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));

const tokensOfPath = (d) => [
  ...d.matchAll(/[MLHVCSQTAZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/giu),
].map((match) => match[0]);

const cubicAt = (from, first, second, to, t) => {
  const inverse = 1 - t;
  return {
    x:
      inverse ** 3 * from.x +
      3 * inverse ** 2 * t * first.x +
      3 * inverse * t ** 2 * second.x +
      t ** 3 * to.x,
    y:
      inverse ** 3 * from.y +
      3 * inverse ** 2 * t * first.y +
      3 * inverse * t ** 2 * second.y +
      t ** 3 * to.y,
  };
};

const quadraticAt = (from, control, to, t) => {
  const inverse = 1 - t;
  return {
    x: inverse ** 2 * from.x + 2 * inverse * t * control.x + t ** 2 * to.x,
    y: inverse ** 2 * from.y + 2 * inverse * t * control.y + t ** 2 * to.y,
  };
};

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const vectorAngle = (fromX, fromY, toX, toY) => {
  const length = Math.hypot(fromX, fromY) * Math.hypot(toX, toY);
  if (length === 0) {
    return 0;
  }
  const angle = Math.acos(clamp((fromX * toX + fromY * toY) / length, -1, 1));
  return fromX * toY - fromY * toX < 0 ? -angle : angle;
};

/**
 * Samples an SVG elliptical arc using the endpoint-to-centre conversion from
 * the SVG specification.
 */
const arcPoints = (from, radiusX, radiusY, rotation, largeArc, sweep, to) => {
  if (
    from.x === to.x &&
    from.y === to.y
  ) {
    return [];
  }
  if (radiusX === 0 || radiusY === 0) {
    return [to];
  }

  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const halfX = (from.x - to.x) / 2;
  const halfY = (from.y - to.y) / 2;
  const startX = cos * halfX + sin * halfY;
  const startY = -sin * halfX + cos * halfY;
  let rx = Math.abs(radiusX);
  let ry = Math.abs(radiusY);

  const scale = startX ** 2 / rx ** 2 + startY ** 2 / ry ** 2;
  if (scale > 1) {
    const factor = Math.sqrt(scale);
    rx *= factor;
    ry *= factor;
  }

  const numerator =
    rx ** 2 * ry ** 2 - rx ** 2 * startY ** 2 - ry ** 2 * startX ** 2;
  const denominator = rx ** 2 * startY ** 2 + ry ** 2 * startX ** 2;
  const sign = largeArc === sweep ? -1 : 1;
  const coefficient =
    denominator === 0 ? 0 : sign * Math.sqrt(Math.max(0, numerator / denominator));
  const centreX = coefficient * ((rx * startY) / ry);
  const centreY = coefficient * (-(ry * startX) / rx);
  const centre = {
    x: cos * centreX - sin * centreY + (from.x + to.x) / 2,
    y: sin * centreX + cos * centreY + (from.y + to.y) / 2,
  };
  const startAngle = vectorAngle(
    1,
    0,
    (startX - centreX) / rx,
    (startY - centreY) / ry,
  );
  let delta = vectorAngle(
    (startX - centreX) / rx,
    (startY - centreY) / ry,
    (-startX - centreX) / rx,
    (-startY - centreY) / ry,
  );
  if (!sweep && delta > 0) {
    delta -= Math.PI * 2;
  } else if (sweep && delta < 0) {
    delta += Math.PI * 2;
  }

  const steps = Math.max(12, Math.ceil(Math.abs(delta) / (Math.PI / 48)));
  const points = [];
  for (let step = 1; step <= steps; step += 1) {
    const angle = startAngle + (delta * step) / steps;
    points.push({
      x: centre.x + cos * rx * Math.cos(angle) - sin * ry * Math.sin(angle),
      y: centre.y + sin * rx * Math.cos(angle) + cos * ry * Math.sin(angle),
    });
  }
  return points;
};

/**
 * Flattens every absolute path command used by the brand masters into
 * polygons. Filled paths can contain several subpaths (the paper's counter is
 * one), and even-odd filling is applied later across all of them.
 */
const parsePath = (d) => {
  const tokens = tokensOfPath(d);
  const polygons = [];
  let at = 0;
  let command = '';
  let current = null;
  let start = null;
  let polygon = null;

  const number = () => {
    const value = Number(tokens[at]);
    if (!Number.isFinite(value)) {
      throw new Error(`Expected a path number, found "${tokens[at]}".`);
    }
    at += 1;
    return value;
  };
  const point = () => ({ x: number(), y: number() });
  const lineTo = (next) => {
    if (polygon === null) {
      throw new Error('A path draw command appeared before its move command.');
    }
    polygon.push(next);
    current = next;
  };
  const curveTo = (first, second, next) => {
    const from = current;
    for (let step = 1; step <= 24; step += 1) {
      lineTo(cubicAt(from, first, second, next, step / 24));
    }
  };
  const quadraticTo = (control, next) => {
    const from = current;
    for (let step = 1; step <= 16; step += 1) {
      lineTo(quadraticAt(from, control, next, step / 16));
    }
  };
  const close = () => {
    if (polygon !== null && start !== null) {
      const last = polygon[polygon.length - 1];
      if (last.x !== start.x || last.y !== start.y) {
        polygon.push(start);
      }
    }
    polygon = null;
    current = null;
    start = null;
  };

  while (at < tokens.length) {
    if (/^[a-z]$/iu.test(tokens[at])) {
      if (tokens[at] !== tokens[at].toUpperCase()) {
        throw new Error(`Relative path command "${tokens[at]}" is not supported.`);
      }
      command = tokens[at];
      at += 1;
    }

    if (command === 'Z') {
      close();
      command = '';
      continue;
    }
    if (command === '') {
      throw new Error(`A path number appeared without a command: "${tokens[at]}".`);
    }

    if (command === 'M') {
      const next = point();
      polygon = [next];
      polygons.push(polygon);
      current = next;
      start = next;
      command = 'L';
    } else if (command === 'L') {
      lineTo(point());
    } else if (command === 'H') {
      lineTo({ x: number(), y: current.y });
    } else if (command === 'V') {
      lineTo({ x: current.x, y: number() });
    } else if (command === 'C') {
      const first = point();
      const second = point();
      const next = point();
      curveTo(first, second, next);
    } else if (command === 'Q') {
      const control = point();
      const next = point();
      quadraticTo(control, next);
    } else if (command === 'A') {
      const radiusX = number();
      const radiusY = number();
      const rotation = number();
      const largeArc = number() !== 0;
      const sweep = number() !== 0;
      const next = point();
      for (const entry of arcPoints(
        current,
        radiusX,
        radiusY,
        rotation,
        largeArc,
        sweep,
        next,
      )) {
        lineTo(entry);
      }
    } else {
      throw new Error(`Path command "${command}" is not supported.`);
    }
  }

  return polygons.filter((entry) => entry.length > 2);
};

/** The bounding box of a set of polygons. */
const boundsOf = (polygons) => {
  const points = polygons.flat();
  return {
    left: Math.min(...points.map((point) => point.x)),
    right: Math.max(...points.map((point) => point.x)),
    top: Math.min(...points.map((point) => point.y)),
    bottom: Math.max(...points.map((point) => point.y)),
  };
};

/**
 * Reads the geometry, colours and source-order layers out of one brand SVG.
 */
const readSvg = (path) => {
  const source = readFileSync(path, 'utf8');
  const canvas = /viewBox="0 0 ([\d.]+) ([\d.]+)"/u.exec(source);
  const rectTag = /<rect\b[^>]*>/iu.exec(source)?.[0];
  const pathTags = [...source.matchAll(/<path\b[^>]*>/giu)].map((match) => match[0]);
  const width = canvas === null ? Number.NaN : Number(canvas[1]);
  const height = canvas === null ? Number.NaN : Number(canvas[2]);

  if (!Number.isFinite(width) || !Number.isFinite(height) || pathTags.length === 0) {
    throw new Error(`${path} does not contain a readable canvas and filled path.`);
  }

  const layers = pathTags.map((tag) => {
    const d = attribute(tag, 'd');
    const fill = attribute(tag, 'fill');
    if (d === undefined || fill === undefined || !/^#[0-9a-f]{6}$/iu.test(fill)) {
      throw new Error(`${path} contains a filled path without a readable #rrggbb fill.`);
    }
    const opacityText = attribute(tag, 'opacity');
    const opacity = opacityText === undefined ? 1 : Number(opacityText);
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
      throw new Error(`${path} contains an invalid path opacity.`);
    }
    return {
      colour: hexToRgb(fill),
      opacity,
      polygons: parsePath(d),
    };
  });

  const background =
    rectTag === undefined
      ? undefined
      : {
          radius: Number(attribute(rectTag, 'rx') ?? 0),
          colour: hexToRgb(attribute(rectTag, 'fill') ?? '#000000'),
        };

  return {
    width,
    height,
    background,
    layers,
    bounds: boundsOf(layers.flatMap((layer) => layer.polygons)),
  };
};

/** A rounded-square polygon, listed clockwise. */
const roundedSquare = (width, height, radius) => {
  const points = [];
  const arc = (centreX, centreY, from, to) => {
    const steps = 32;
    for (let step = 0; step <= steps; step += 1) {
      const angle = from + ((to - from) * step) / steps;
      points.push({
        x: centreX + Math.cos(angle) * radius,
        y: centreY + Math.sin(angle) * radius,
      });
    }
  };

  points.push({ x: radius, y: 0 });
  points.push({ x: width - radius, y: 0 });
  arc(width - radius, radius, -Math.PI / 2, 0);
  points.push({ x: width, y: height - radius });
  arc(width - radius, height - radius, 0, Math.PI / 2);
  points.push({ x: radius, y: height });
  arc(radius, height - radius, Math.PI / 2, Math.PI);
  points.push({ x: 0, y: radius });
  arc(radius, radius, Math.PI, Math.PI * 1.5);
  return points;
};

/**
 * Fills all subpaths as one even-odd shape. That is what leaves the paper's
 * circular counter empty instead of filling it with the sheet colour.
 */
const fillPolygons = (width, height, polygons, map) => {
  const mask = new Uint8Array(width * height);
  const edges = polygons.flatMap((source) => {
    const points = source.map((entry) => map(entry.x, entry.y));
    return points.map((point, index) => [point, points[(index + 1) % points.length]]);
  });

  const top = Math.max(
    0,
    Math.floor(Math.min(...edges.flat().map((point) => point.y))),
  );
  const bottom = Math.min(
    height - 1,
    Math.ceil(Math.max(...edges.flat().map((point) => point.y))),
  );

  for (let row = top; row <= bottom; row += 1) {
    const y = row + 0.5;
    const crossings = [];
    for (const [from, to] of edges) {
      if ((from.y <= y && to.y > y) || (to.y <= y && from.y > y)) {
        crossings.push(from.x + ((y - from.y) * (to.x - from.x)) / (to.y - from.y));
      }
    }
    crossings.sort((left, right) => left - right);
    for (let index = 0; index + 1 < crossings.length; index += 2) {
      const start = Math.max(0, Math.ceil(crossings[index] - 0.5));
      const end = Math.min(width, Math.ceil(crossings[index + 1] - 0.5));
      if (end > start) {
        mask.fill(1, row * width + start, row * width + end);
      }
    }
  }

  return mask;
};

const mapWholeCanvas = (mark, size) => (x, y) => ({
  x: (x * size) / mark.width,
  y: (y * size) / mark.height,
});

const mapFittedMark = (mark, size, padding) => {
  const bounds = mark.bounds;
  const available = size - padding * 2;
  const scale = Math.min(
    available / (bounds.right - bounds.left),
    available / (bounds.bottom - bounds.top),
  );
  const centreX = (bounds.left + bounds.right) / 2;
  const centreY = (bounds.top + bounds.bottom) / 2;
  return (x, y) => ({
    x: (x - centreX) * scale + size / 2,
    y: (y - centreY) * scale + size / 2,
  });
};

/** Composites one binary coverage mask into the high-resolution canvas. */
const paintMask = (canvas, mask, colour, opacity) => {
  if (opacity === 0) {
    return;
  }
  for (let at = 0; at < mask.length; at += 1) {
    if (mask[at] === 0) {
      continue;
    }
    const offset = at * 4;
    const destinationAlpha = canvas[offset + 3] / 255;
    const alpha = opacity + destinationAlpha * (1 - opacity);
    if (alpha === 0) {
      continue;
    }
    canvas[offset] = Math.round(
      (colour[0] * opacity + canvas[offset] * destinationAlpha * (1 - opacity)) /
        alpha,
    );
    canvas[offset + 1] = Math.round(
      (colour[1] * opacity +
        canvas[offset + 1] * destinationAlpha * (1 - opacity)) /
        alpha,
    );
    canvas[offset + 2] = Math.round(
      (colour[2] * opacity +
        canvas[offset + 2] * destinationAlpha * (1 - opacity)) /
        alpha,
    );
    canvas[offset + 3] = Math.round(alpha * 255);
  }
};

/** Averaging 4x4 samples gives clean edges while keeping straight RGBA output. */
const downsample = (canvas, size) => {
  const high = size * SAMPLES;
  const pixels = Buffer.alloc(size * size * 4);
  const samples = SAMPLES * SAMPLES;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      for (let subRow = 0; subRow < SAMPLES; subRow += 1) {
        for (let subColumn = 0; subColumn < SAMPLES; subColumn += 1) {
          const offset =
            ((row * SAMPLES + subRow) * high +
              column * SAMPLES +
              subColumn) *
            4;
          const sampleAlpha = canvas[offset + 3] / 255;
          red += canvas[offset] * sampleAlpha;
          green += canvas[offset + 1] * sampleAlpha;
          blue += canvas[offset + 2] * sampleAlpha;
          alpha += sampleAlpha;
        }
      }
      const offset = (row * size + column) * 4;
      if (alpha > 0) {
        pixels[offset] = Math.round(red / alpha);
        pixels[offset + 1] = Math.round(green / alpha);
        pixels[offset + 2] = Math.round(blue / alpha);
        pixels[offset + 3] = Math.round((alpha / samples) * 255);
      }
    }
  }
  return pixels;
};

/**
 * Rasterises a brand SVG. `fitted` crops to the glyph's own bounds and is used
 * only by the macOS Template images; `padding` is in final-size pixels.
 */
const drawMark = (
  mark,
  size,
  { fitted = false, padding = 1, colourOverride = undefined } = {},
) => {
  const high = size * SAMPLES;
  const canvas = Buffer.alloc(high * high * 4);

  if (!fitted && mark.background !== undefined) {
    const mask = fillPolygons(
      high,
      high,
      [
        roundedSquare(
          high,
          high,
          (mark.background.radius * high) / mark.width,
        ),
      ],
      (x, y) => ({ x, y }),
    );
    paintMask(canvas, mask, mark.background.colour, 1);
  }

  const map = fitted
    ? mapFittedMark(mark, high, padding * SAMPLES)
    : mapWholeCanvas(mark, high);
  for (const layer of mark.layers) {
    const mask = fillPolygons(high, high, layer.polygons, map);
    paintMask(canvas, mask, colourOverride ?? layer.colour, layer.opacity);
  }

  return downsample(canvas, size);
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
  header[8] = 8;
  header[9] = 6;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

mkdirSync(ASSETS, { recursive: true });
const mark = readSvg(MARK);
const templateMark = readSvg(TEMPLATE_MARK);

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

const written = [
  write(
    into,
    'trayTemplate.png',
    toPng(16, drawMark(templateMark, 16, { fitted: true, colourOverride: BLACK })),
  ),
  write(
    into,
    'trayTemplate@2x.png',
    toPng(32, drawMark(templateMark, 32, { fitted: true, colourOverride: BLACK })),
  ),
  write(into, 'tray.png', toPng(32, drawMark(mark, 32))),
  write(into, 'icon.png', toPng(1024, drawMark(mark, 1024))),
];

const preview = process.argv.find((value) => value.startsWith('--preview'));
if (preview !== undefined) {
  const directory = argument('preview') ?? '/tmp/orgdown-icons';
  mkdirSync(directory, { recursive: true });
  written.push(write(directory, 'icon-preview.png', toPng(256, drawMark(mark, 256))));
  written.push(
    write(
      directory,
      'tray-preview.png',
      toPng(256, drawMark(templateMark, 256, { fitted: true, colourOverride: BLACK })),
    ),
  );
}

for (const path of written) {
  console.log('wrote', path);
}

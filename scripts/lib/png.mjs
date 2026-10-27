/**
 * Reading PNG images, for the two places that have to look inside one.
 *
 * The gate reads the `.icns` inside the packaged application (`ADR-0265`) and
 * the shell's own test reads the icons the generator writes, and both need the
 * same three questions answered: what are this file's pixels, what images does
 * an icon container hold, and how much of one is a given colour. `zlib` is in
 * Node and a PNG is a header plus five filters, so this is written down once
 * here rather than added as a dependency or copied twice.
 *
 * Deliberately small: 8-bit, non-interlaced, RGB or RGBA, which is what an icon
 * is. Anything else answers `null` rather than guessing.
 */

import { inflateSync } from 'node:zlib';

/** The eight bytes every PNG starts with. */
export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * The pixels of a PNG, as bytes per channel.
 *
 * @param png - The file's bytes.
 * @returns The pixels, or `null` for a shape this reader does not do.
 */
export const pngPixels = (png) => {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const channels = png[25] === 6 ? 4 : png[25] === 2 ? 3 : 0;
  if (png[24] !== 8 || png[28] !== 0 || channels === 0) {
    return null;
  }

  const parts = [];
  for (let at = 8; at + 8 <= png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString('ascii', at + 4, at + 8);
    if (type === 'IDAT') {
      parts.push(png.subarray(at + 8, at + 8 + length));
    }
    if (type === 'IEND') {
      break;
    }
    at += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  let above = Buffer.alloc(stride);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    const line = Buffer.from(raw.subarray(row * (stride + 1) + 1, row * (stride + 1) + 1 + stride));
    for (let byte = 0; byte < stride; byte += 1) {
      const left = byte >= channels ? line[byte - channels] : 0;
      const up = above[byte];
      const corner = byte >= channels ? above[byte - channels] : 0;
      if (filter === 1) {
        line[byte] = (line[byte] + left) & 0xff;
      } else if (filter === 2) {
        line[byte] = (line[byte] + up) & 0xff;
      } else if (filter === 3) {
        line[byte] = (line[byte] + ((left + up) >> 1)) & 0xff;
      } else if (filter === 4) {
        const toLeft = Math.abs(up - corner);
        const toUp = Math.abs(left - corner);
        const toCorner = Math.abs(left + up - 2 * corner);
        line[byte] =
          (line[byte] +
            (toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner)) &
          0xff;
      }
    }
    line.copy(pixels, row * stride);
    above = line;
  }

  return { width, height, channels, pixels };
};

/**
 * The images inside an `.icns` container.
 *
 * An ICNS is a header and a list of `[type, length, body]` records, and every
 * size electron-builder writes is a PNG in one of those records.
 *
 * @param icns - The file's bytes.
 * @returns Every image it holds that this reader could decode.
 */
export const icnsImages = (icns) => {
  const total = icns.readUInt32BE(4);
  const images = [];
  for (let at = 8; at + 8 <= total; ) {
    const length = icns.readUInt32BE(at + 4);
    const body = icns.subarray(at + 8, at + length);
    if (body.subarray(0, 8).equals(PNG_SIGNATURE)) {
      const image = pngPixels(body);
      if (image !== null) {
        images.push(image);
      }
    }
    at += length;
  }
  return images;
};

/**
 * Whether one pixel is a colour, within a tolerance.
 *
 * @param image - What `pngPixels` returned.
 * @param at - The pixel's index, row-major.
 * @param colour - Three channels.
 * @param tolerance - How far each channel may be.
 * @returns Whether it matches.
 */
export const pixelIs = ({ channels, pixels }, at, colour, tolerance = 8) => {
  const offset = at * channels;
  if (channels === 4 && pixels[offset + 3] < 200) {
    return false;
  }
  return (
    Math.abs(pixels[offset] - colour[0]) <= tolerance &&
    Math.abs(pixels[offset + 1] - colour[1]) <= tolerance &&
    Math.abs(pixels[offset + 2] - colour[2]) <= tolerance
  );
};

/**
 * How much of an image is one colour.
 *
 * Transparent pixels are skipped, and what is counted is the **opaque** share:
 * the mark's square has to be most of what a reader sees, not most of the file.
 *
 * @param image - What `pngPixels` returned.
 * @param colour - Three channels.
 * @returns The share of opaque pixels that are that colour.
 */
export const shareOf = (image, colour) => {
  let opaque = 0;
  let matching = 0;
  for (let at = 0; at < image.width * image.height; at += 1) {
    if (image.channels === 4 && image.pixels[at * image.channels + 3] < 200) {
      continue;
    }
    opaque += 1;
    if (pixelIs(image, at, colour)) {
      matching += 1;
    }
  }
  return opaque === 0 ? 0 : matching / opaque;
};

/**
 * Zero-dependency GIF89a encoder for 8×8 LaMetric Time icons.
 * Frames are arrays of 64 palette indices (row-major).
 */

const WIDTH = 8;
const HEIGHT = 8;

function writeU16(bytes, value) {
  bytes.push(value & 0xff, (value >> 8) & 0xff);
}

function colorTableSizeBits(colorCount) {
  let bits = 1;
  while (1 << bits < colorCount) bits += 1;
  return Math.max(bits, 1);
}

function padPalette(palette) {
  const bits = colorTableSizeBits(Math.max(palette.length, 2));
  const size = 1 << bits;
  const padded = palette.slice();
  while (padded.length < size) padded.push([0, 0, 0]);
  return { padded, bits, size };
}

/**
 * GIF-flavoured LZW compressor.
 * @param {number[]} indices
 * @param {number} minCodeSize
 * @returns {number[]}
 */
export function lzwEncode(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  /** @type {Map<string, number>} */
  let dict = new Map();

  const output = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const writeCode = (code) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      output.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  const resetDict = () => {
    dict = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeCode(clearCode);

  if (indices.length === 0) {
    writeCode(eoiCode);
    if (bitCount > 0) output.push(bitBuffer & 0xff);
    return output;
  }

  let current = String(indices[0]);

  for (let i = 1; i < indices.length; i += 1) {
    const next = current + "," + indices[i];
    if (dict.has(next)) {
      current = next;
      continue;
    }

    if (!current.includes(",")) {
      writeCode(Number(current));
    } else {
      writeCode(dict.get(current));
    }

    if (nextCode < 4096) {
      dict.set(next, nextCode);
      nextCode += 1;
      if (nextCode > 1 << codeSize && codeSize < 12) {
        codeSize += 1;
      }
    } else {
      writeCode(clearCode);
      resetDict();
    }
    current = String(indices[i]);
  }

  if (!current.includes(",")) {
    writeCode(Number(current));
  } else {
    writeCode(dict.get(current));
  }
  writeCode(eoiCode);
  if (bitCount > 0) output.push(bitBuffer & 0xff);
  return output;
}

function packSubBlocks(data) {
  const bytes = [];
  for (let i = 0; i < data.length; i += 255) {
    const chunk = data.slice(i, i + 255);
    bytes.push(chunk.length, ...chunk);
  }
  bytes.push(0);
  return bytes;
}

function flattenFrame(frame) {
  if (!Array.isArray(frame) || frame.length !== WIDTH * HEIGHT) {
    throw new Error("Each 8×8 frame must contain 64 palette indices");
  }
  return frame.map((value) => value & 0xff);
}

/**
 * Encode an animated (or still) 8×8 GIF89a.
 * @param {{ palette: number[][], frames: number[][], delayCs?: number, loop?: boolean }} options
 * @returns {Uint8Array}
 */
export function encodeGif8x8({ palette, frames, delayCs = 12, loop = true }) {
  if (!Array.isArray(palette) || palette.length < 2) {
    throw new Error("Palette must contain at least 2 colours");
  }
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error("At least one frame is required");
  }

  const { padded, bits } = padPalette(palette);
  const minCodeSize = Math.max(2, bits);
  const bytes = [];

  // Header + Logical Screen Descriptor
  bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61); // GIF89a
  writeU16(bytes, WIDTH);
  writeU16(bytes, HEIGHT);
  bytes.push(0x80 | ((bits - 1) & 0x07)); // GCT present
  bytes.push(0); // background
  bytes.push(0); // aspect

  for (const [r, g, b] of padded) {
    bytes.push(r & 0xff, g & 0xff, b & 0xff);
  }

  if (loop && frames.length > 1) {
    bytes.push(0x21, 0xff, 0x0b);
    bytes.push(...Buffer.from("NETSCAPE2.0"));
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
  }

  for (const frame of frames) {
    const indices = flattenFrame(frame);
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04, delayCs & 0xff, (delayCs >> 8) & 0xff, 0x00, 0x00);
    // Image Descriptor
    bytes.push(0x2c);
    writeU16(bytes, 0);
    writeU16(bytes, 0);
    writeU16(bytes, WIDTH);
    writeU16(bytes, HEIGHT);
    bytes.push(0x00);
    bytes.push(minCodeSize);
    bytes.push(...packSubBlocks(lzwEncode(indices, minCodeSize)));
  }

  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}

export function gifToDataUri(gifBytes) {
  const base64 = Buffer.from(gifBytes).toString("base64");
  return `data:image/gif;base64,${base64}`;
}

export function parseGifHeader(gifBytes) {
  const bytes = gifBytes instanceof Uint8Array ? gifBytes : Uint8Array.from(gifBytes);
  const header = String.fromCharCode(...bytes.slice(0, 6));
  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  return {
    header,
    width,
    height,
    trailer: bytes[bytes.length - 1],
    length: bytes.length,
  };
}

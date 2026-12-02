import zlib from "node:zlib";

export interface UploadFilePayload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Spec-compliant pure-Node PNG generator using `node:zlib` (deflateSync) + CRC32.
 * - `bright-interior`: warm walls, bright window, hardwood floor, dark furniture blocks, ceiling lights.
 *   Produces high luminance, wide dynamic range, strong edge density & 4x4 spatial variance.
 * - `dark-podmayak`: dim uniform bare concrete with minimal pseudo-random noise.
 *   Produces low luminance, near-zero dynamic range & minimal spatial variance.
 */
export function createPngBuffer(
  variant: "bright-interior" | "dark-podmayak",
  width = 128,
  height = 128,
): Buffer {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // PNG filter type 0 (None)

    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      let r = 0;
      let g = 0;
      let b = 0;

      if (variant === "bright-interior") {
        // Warm bright wall background
        r = 242;
        g = 236;
        b = 225;

        // Warm hardwood floor in lower 35% with plank stripes
        if (y >= Math.floor(height * 0.65)) {
          const plank = y % 12 === 0 || x % 24 === 0 ? -18 : 0;
          r = 184 + plank;
          g = 132 + plank;
          b = 84 + Math.floor(plank / 2);
        }

        // Bright daylight window in upper-center
        if (
          x >= Math.floor(width * 0.3) &&
          x <= Math.floor(width * 0.7) &&
          y >= Math.floor(height * 0.14) &&
          y <= Math.floor(height * 0.5)
        ) {
          const isFrame =
            x === Math.floor(width * 0.3) ||
            x === Math.floor(width * 0.7) ||
            x === Math.floor(width * 0.5) ||
            y === Math.floor(height * 0.14) ||
            y === Math.floor(height * 0.5);
          if (isFrame) {
            r = 58;
            g = 42;
            b = 32;
          } else {
            r = 255;
            g = 255;
            b = 255;
          }
        }

        // High-contrast walnut sofa / cabinet block
        if (
          x >= Math.floor(width * 0.15) &&
          x <= Math.floor(width * 0.52) &&
          y >= Math.floor(height * 0.54) &&
          y <= Math.floor(height * 0.78)
        ) {
          r = 58;
          g = 42;
          b = 32;
        }

        // Warm oak sideboard / table block
        if (
          x >= Math.floor(width * 0.6) &&
          x <= Math.floor(width * 0.88) &&
          y >= Math.floor(height * 0.56) &&
          y <= Math.floor(height * 0.76)
        ) {
          r = 196;
          g = 155;
          b = 102;
        }

        // Recessed ceiling light dots
        if (
          y >= 6 &&
          y <= 11 &&
          ((x >= 22 && x <= 28) || (x >= 61 && x <= 67) || (x >= 100 && x <= 106))
        ) {
          r = 255;
          g = 250;
          b = 235;
        }
      } else {
        // dark-podmayak: dim uniform concrete rgb(48,49,51) +/- 2
        const noise = ((x * 7 + y * 13) % 5) - 2;
        r = 48 + noise;
        g = 49 + noise;
        b = 51 + noise;
      }

      raw[px] = Math.max(0, Math.min(255, r));
      raw[px + 1] = Math.max(0, Math.min(255, g));
      raw[px + 2] = Math.max(0, Math.min(255, b));
    }
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export function createBrightInteriorPng(
  name = "bright-interior.png",
): UploadFilePayload {
  return {
    name,
    mimeType: "image/png",
    buffer: createPngBuffer("bright-interior"),
  };
}

export function createDarkPodmayakPng(
  name = "dark-podmayak.png",
): UploadFilePayload {
  return {
    name,
    mimeType: "image/png",
    buffer: createPngBuffer("dark-podmayak"),
  };
}

// Verified 64x64 baseline JFIF JPEG buffer (decodable by sharp & Chromium)
const MINIMAL_VALID_JPEG_B64 =
  "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCABAAEADASIAAhEBAxEB/8QAGAABAQEBAQAAAAAAAAAAAAAAAAYFBAj/xAAwEAABAAcFBQgDAAAAAAAAAAAAAQIRF2Wj4gMEBRIUFUFTY5ITIjRDUXKi4YKxwf/EABgBAQEBAQEAAAAAAAAAAAAAAAADAgUE/8QAHBEAAgIDAQEAAAAAAAAAAAAAAAECAxETURQh/9oADAMBAAIRAxEAPwD0GADylwDswpRVe8LIXVVWRkSliUN3oNbT2PBs+lBuMMrJlywToKLT2PBs+lBnYvZqWfZZFFVWtaxDPQOGFkKWTOABg0AAAd2D+KW9if2g2DAud401qlfLmahjGsOzavJ+X0VhJJfScots0zMxryfy/g2ryfl9HLfb3qsncy5W72iUk1hCMWmcwAJFACEeBDJ9IeBDJ9JH0V9LaLOF2CEeBDJ9IeBDJ9I9FfRos4XYIR4EMn0h4EMn0j0V9GizhdghHgQyfSHgQyfSPRX0aLOEIADmnRAAAAAAAAAP/9k=";

// Verified 64x64 lossless RIFF/WEBPVP8L buffer (decodable by sharp & Chromium)
const MINIMAL_VALID_WEBP_B64 =
  "UklGRkQAAABXRUJQVlA4TDcAAAAvP8APABcgEEj8MVJbZA2BQOLvFc4OCwQS+BAHev7jXwGQiWAQUkk17e7HiP5PQD61FhAGS28BAA==";

export function createValidJpegBuffer(): Buffer {
  return Buffer.from(MINIMAL_VALID_JPEG_B64, "base64");
}

export function createValidJpeg(name = "interior-room.jpg"): UploadFilePayload {
  return {
    name,
    mimeType: "image/jpeg",
    buffer: createValidJpegBuffer(),
  };
}

export function createValidWebpBuffer(): Buffer {
  return Buffer.from(MINIMAL_VALID_WEBP_B64, "base64");
}

export function createValidWebp(name = "interior-living.webp"): UploadFilePayload {
  return {
    name,
    mimeType: "image/webp",
    buffer: createValidWebpBuffer(),
  };
}

export function createSvgPayload(): UploadFilePayload {
  return {
    name: "interior.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__xss=1"><script>alert(1)</script></svg>',
      "utf8",
    ),
  };
}

export function createHtmlPayload(): UploadFilePayload {
  return {
    name: "page.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      "<!doctype html><html><body><script>window.__xss=1</script></body></html>",
      "utf8",
    ),
  };
}

export function createDisguisedPolyglotJpg(): UploadFilePayload {
  return {
    name: "livingroom.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(
      '<!doctype html><svg><script>alert(1)</script></svg>',
      "utf8",
    ),
  };
}

export function createHeaderSpoofedCorruptJpg(): UploadFilePayload {
  return {
    name: "spoof.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.from("<script>alert(1)</script>", "utf8"),
    ]),
  };
}

export function createCorruptPng(): UploadFilePayload {
  return {
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
    ]),
  };
}

export function createOversizedBuffer(
  bytes = 5 * 1024 * 1024 + 4096,
): Buffer {
  const base = createPngBuffer("bright-interior", 64, 64);
  if (base.length >= bytes) return base;
  return Buffer.concat([base, Buffer.alloc(bytes - base.length, 0)]);
}

export function createOversizedPng(
  bytes = 5 * 1024 * 1024 + 4096,
): UploadFilePayload {
  return {
    name: "oversized-interior.png",
    mimeType: "image/png",
    buffer: createOversizedBuffer(bytes),
  };
}

export function createTraversalFilenamePng(): UploadFilePayload {
  return {
    name: "../../.env",
    mimeType: "image/png",
    buffer: createPngBuffer("bright-interior"),
  };
}

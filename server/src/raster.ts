import { Resvg, initWasm, type ResvgRenderOptions } from "@resvg/resvg-wasm";
import { readFileSync } from "node:fs";
import { BMP_FILE_SIZE, FRAME_HEIGHT, FRAME_WIDTH } from "./types";

const ROW_BYTES = FRAME_WIDTH / 8; // 100 bytes per row
const PIXEL_DATA_SIZE = ROW_BYTES * FRAME_HEIGHT; // 48000
const HEADER_SIZE = 14 + 40 + 8; // file header + DIB header + color table

let wasmReady = false;

/** Load the resvg WASM module once per process. */
export async function initRasterizer(): Promise<void> {
  if (wasmReady) return;
  const wasmPath = new URL(
    import.meta.resolve("@resvg/resvg-wasm/index_bg.wasm"),
  );
  await initWasm(readFileSync(wasmPath));
  wasmReady = true;
}

/**
 * Convert an image's RGBA pixels into the 1-bit, bottom-up BMP the device
 * expects. `scale` is the supersampling factor (1 = 800x480, 2 = 1600x960).
 */
export function rgbaToBmp(
  pixels: Uint8Array,
  width: number,
  scale = 1,
): Buffer {
  if (scale !== 1 && scale !== 2) {
    throw new Error(`Unsupported scale: ${scale}`);
  }

  const expectedWidth = FRAME_WIDTH * scale;
  const expectedHeight = FRAME_HEIGHT * scale;
  if (width !== expectedWidth) {
    throw new Error(
      `Unexpected image width: ${width} (expected ${expectedWidth})`,
    );
  }
  if (pixels.length !== expectedWidth * expectedHeight * 4) {
    throw new Error(
      `Unexpected pixel buffer length: ${pixels.length} ` +
        `(expected ${expectedWidth * expectedHeight * 4})`,
    );
  }

  const bmp = Buffer.alloc(BMP_FILE_SIZE);

  // BMP File Header (14 bytes)
  bmp.write("BM", 0);
  bmp.writeUInt32LE(BMP_FILE_SIZE, 2);
  bmp.writeUInt32LE(0, 6); // reserved
  bmp.writeUInt32LE(HEADER_SIZE, 10); // pixel data offset

  // BITMAPINFOHEADER (40 bytes)
  bmp.writeUInt32LE(40, 14); // DIB header size
  bmp.writeInt32LE(FRAME_WIDTH, 18);
  bmp.writeInt32LE(FRAME_HEIGHT, 22); // positive = bottom-up row order
  bmp.writeUInt16LE(1, 26); // color planes
  bmp.writeUInt16LE(1, 28); // bits per pixel
  bmp.writeUInt32LE(0, 30); // compression (none)
  bmp.writeUInt32LE(PIXEL_DATA_SIZE, 34);
  bmp.writeInt32LE(2835, 38); // X pixels per meter (~72 DPI)
  bmp.writeInt32LE(2835, 42); // Y pixels per meter
  bmp.writeUInt32LE(2, 46); // colors used
  bmp.writeUInt32LE(2, 50); // important colors

  // Color Table (8 bytes: 2 entries x 4 bytes BGRA)
  bmp.writeUInt32LE(0x00000000, 54); // entry 0: black
  bmp.writeUInt32LE(0x00ffffff, 58); // entry 1: white

  const samples = scale * scale;
  const threshold = 128_000 * samples; // 0.299/0.587/0.114 scaled by 1000

  // Pixel Data (bottom-to-top row order)
  for (let y = 0; y < FRAME_HEIGHT; y++) {
    const srcY = (FRAME_HEIGHT - 1 - y) * scale;
    const bmpRowOffset = HEADER_SIZE + y * ROW_BYTES;

    for (let x = 0; x < FRAME_WIDTH; x++) {
      let r = 0;
      let g = 0;
      let b = 0;

      for (let dy = 0; dy < scale; dy++) {
        const row = (srcY + dy) * width;
        for (let dx = 0; dx < scale; dx++) {
          const p = (row + x * scale + dx) * 4;
          r += pixels[p];
          g += pixels[p + 1];
          b += pixels[p + 2];
        }
      }

      // 299r + 587g + 114b = 1000 * luma. Scale the threshold to match.
      if (299 * r + 587 * g + 114 * b > threshold) {
        const byteIndex = x >> 3;
        const bitIndex = 7 - (x & 7); // MSB first
        bmp[bmpRowOffset + byteIndex] |= 1 << bitIndex;
      }
    }
  }

  return bmp;
}

/** Rasterize an SVG and convert it to the device BMP. */
export function svgToBmp(svg: string, scale = 1): Buffer {
  if (!wasmReady) {
    throw new Error("Rasterizer not initialized; call initRasterizer() first");
  }

  const options: ResvgRenderOptions = {
    background: "#fff",
    font: { loadSystemFonts: false },
  };
  if (scale === 2) {
    options.fitTo = { mode: "width", value: FRAME_WIDTH * 2 };
  }

  const resvg = new Resvg(svg, options);
  const image = resvg.render();
  try {
    return rgbaToBmp(image.pixels, image.width, scale);
  } finally {
    image.free();
    resvg.free();
  }
}

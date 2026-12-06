import { describe, expect, test } from "bun:test";
import { BMP_FILE_SIZE } from "../src/frame-types";
import { rgbaToBmp } from "../src/raster";

const WIDTH = 800;
const HEIGHT = 480;
const HEADER_SIZE = 62;
const ROW_BYTES = WIDTH / 8;

function solidPixels(
  width: number,
  height: number,
  rgba: [number, number, number, number],
): Uint8Array {
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = rgba[0];
    pixels[i + 1] = rgba[1];
    pixels[i + 2] = rgba[2];
    pixels[i + 3] = rgba[3];
  }
  return pixels;
}

function setPixel(
  pixels: Uint8Array,
  width: number,
  x: number,
  y: number,
  rgba: [number, number, number, number],
): void {
  const p = (y * width + x) * 4;
  pixels[p] = rgba[0];
  pixels[p + 1] = rgba[1];
  pixels[p + 2] = rgba[2];
  pixels[p + 3] = rgba[3];
}

describe("rgbaToBmp", () => {
  test("writes a valid 800x480 1-bit BMP header", () => {
    const bmp = rgbaToBmp(
      solidPixels(WIDTH, HEIGHT, [255, 255, 255, 255]),
      WIDTH,
    );
    expect(bmp.length).toBe(BMP_FILE_SIZE);
    expect(bmp.toString("ascii", 0, 2)).toBe("BM");
    expect(bmp.readUInt32LE(2)).toBe(BMP_FILE_SIZE);
    expect(bmp.readUInt32LE(10)).toBe(HEADER_SIZE);
    expect(bmp.readInt32LE(18)).toBe(WIDTH);
    expect(bmp.readInt32LE(22)).toBe(HEIGHT);
    expect(bmp.readUInt16LE(28)).toBe(1);
    expect(bmp.readUInt32LE(34)).toBe(ROW_BYTES * HEIGHT);
  });

  test("all-white pixels become all ones", () => {
    const bmp = rgbaToBmp(
      solidPixels(WIDTH, HEIGHT, [255, 255, 255, 255]),
      WIDTH,
    );
    expect(bmp.subarray(HEADER_SIZE).every((byte) => byte === 0xff)).toBe(true);
  });

  test("all-black pixels become all zeros", () => {
    const bmp = rgbaToBmp(solidPixels(WIDTH, HEIGHT, [0, 0, 0, 255]), WIDTH);
    expect(bmp.subarray(HEADER_SIZE).every((byte) => byte === 0)).toBe(true);
  });

  test("top-left white pixel lands in the last bottom-up row", () => {
    const pixels = solidPixels(WIDTH, HEIGHT, [0, 0, 0, 255]);
    setPixel(pixels, WIDTH, 0, 0, [255, 255, 255, 255]);
    const bmp = rgbaToBmp(pixels, WIDTH);
    const lastRow = HEADER_SIZE + (HEIGHT - 1) * ROW_BYTES;
    expect(bmp[lastRow]).toBe(0x80);
    expect(bmp[lastRow + 1]).toBe(0x00);
  });

  test("2x supersampling averages a 2x2 block", () => {
    const width = WIDTH * 2;
    const height = HEIGHT * 2;
    const pixels = solidPixels(width, height, [0, 0, 0, 255]);
    setPixel(pixels, width, 0, 0, [255, 255, 255, 255]);
    setPixel(pixels, width, 1, 0, [255, 255, 255, 255]);
    setPixel(pixels, width, 0, 1, [255, 255, 255, 255]);
    setPixel(pixels, width, 1, 1, [255, 255, 255, 255]);
    const bmp = rgbaToBmp(pixels, width, 2);
    const lastRow = HEADER_SIZE + (HEIGHT - 1) * ROW_BYTES;
    expect(bmp[lastRow]).toBe(0x80);
  });

  test("rejects an unexpected width", () => {
    expect(() => rgbaToBmp(new Uint8Array(4), 1)).toThrow();
  });
});

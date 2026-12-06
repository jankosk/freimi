import { describe, expect, test } from "bun:test";
import { initRasterizer, svgToBmp } from "../src/raster";
import { renderSvg } from "../src/render";
import {
  emptyFrameData,
  fullFrameData,
  longHeadsignData,
} from "./fixtures";

function countBlackPixels(bmp: Buffer): number {
  let black = 0;
  for (let i = 62; i < bmp.length; i++) {
    let byte = bmp[i];
    for (let bit = 0; bit < 8; bit++) {
      if (((byte >> bit) & 1) === 0) black++;
    }
  }
  return black;
}

describe("renderSvg", () => {
  test("renders the full frame", async () => {
    const svg = await renderSvg(fullFrameData);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('width="800"');
    expect(svg).toContain('height="480"');
    expect(svg.length).toBeGreaterThan(10_000);
  });

  test("renders an empty frame", async () => {
    const svg = await renderSvg(emptyFrameData);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('width="800"');
  });

  test("renders a long headsign without throwing", async () => {
    const svg = await renderSvg(longHeadsignData);
    expect(svg.startsWith("<svg")).toBe(true);
  });

  test("rasterizes to a non-blank BMP", async () => {
    await initRasterizer();
    const svg = await renderSvg(fullFrameData);
    const bmp = svgToBmp(svg);
    expect(bmp.length).toBe(48_062);
    expect(bmp.toString("ascii", 0, 2)).toBe("BM");
    expect(countBlackPixels(bmp)).toBeGreaterThan(5_000);
  });
});

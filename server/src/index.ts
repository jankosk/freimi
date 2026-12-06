import { config } from "./config";
import type { FrameData } from "./frame-types";
import { initRasterizer, svgToBmp } from "./raster";
import { renderSvg } from "./render";
import { fetchDepartures } from "./transit";
import { fetchWeather } from "./weather";

await initRasterizer();
console.log("Renderer ready");

const server = Bun.serve({
  port: config.port,
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname !== "/frame") {
      return new Response("Not found", { status: 404 });
    }

    try {
      const [transit, weather] = await Promise.all([
        fetchDepartures(),
        fetchWeather(),
      ]);

      const batteryParam = url.searchParams.get("battery");
      const batteryNum = batteryParam !== null ? Number(batteryParam) : NaN;
      const battery =
        Number.isFinite(batteryNum) && batteryNum >= 0 && batteryNum <= 1
          ? batteryNum
          : undefined;

      const data: FrameData = { transit, weather, battery };

      if (
        url.searchParams.get("svg") === "true" ||
        url.searchParams.get("html") === "true"
      ) {
        const svg = await renderSvg(data);

        if (url.searchParams.get("svg") === "true") {
          return new Response(svg, {
            headers: { "Content-Type": "image/svg+xml" },
          });
        }

        const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>freimi frame</title>
<style>
  html, body { margin: 0; background: white; }
  svg { display: block; width: 800px; height: 480px; }
</style>
</head>
<body>${svg}</body>
</html>`;
        return new Response(html, {
          headers: { "Content-Type": "text/html" },
        });
      }

      const svg = await renderSvg(data);
      const bmp = svgToBmp(svg, config.renderScale);
      Bun.gc(true);

      return new Response(bmp as BodyInit, {
        headers: { "Content-Type": "image/bmp" },
      });
    } catch (err) {
      console.error("Frame render failed:", err);
      return new Response("Frame render failed", { status: 500 });
    }
  },
});

console.log(`Listening on http://localhost:${server.port}/frame`);

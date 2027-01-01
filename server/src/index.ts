import { config } from "./config";
import { FRAME_HEIGHT, FRAME_WIDTH, type FrameData } from "./types";
import { initRasterizer, svgToBmp } from "./raster";
import { renderSvg } from "./render";
import { fetchDepartures } from "./transit";
import { fetchWeather } from "./weather";

function parseBattery(value: string | null): number | undefined {
  if (value === null) return undefined;
  const level = Number(value);
  return level >= 0 && level <= 1 ? level : undefined;
}

function htmlPage(svg: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>freimi frame</title>
<style>
  html, body { margin: 0; background: white; }
  svg { display: block; width: ${FRAME_WIDTH}px; height: ${FRAME_HEIGHT}px; }
</style>
</head>
<body>${svg}</body>
</html>`;
}

await initRasterizer();
console.log("Renderer ready");

const server = Bun.serve({
  port: config.port,
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === "/telemetry") {
      if (req.method !== "POST") {
        return new Response("Method not allowed", { status: 405 });
      }
      const line = (await req.text()).trim().replace(/\s*\r?\n\s*/g, " ");
      if (line) {
        console.log(`${new Date().toISOString()} [telemetry] ${line}`);
      }
      return new Response(null, { status: 204 });
    }

    if (url.pathname !== "/frame") {
      return new Response("Not found", { status: 404 });
    }

    const startedAt = performance.now();
    let response: Response;

    try {
      const [transit, weather] = await Promise.all([
        fetchDepartures(),
        fetchWeather(),
      ]);

      const data: FrameData = {
        transit,
        weather,
        battery: parseBattery(url.searchParams.get("battery")),
      };
      const svg = await renderSvg(data);

      if (url.searchParams.get("svg") === "true") {
        response = new Response(svg, {
          headers: { "Content-Type": "image/svg+xml" },
        });
      } else if (url.searchParams.get("html") === "true") {
        response = new Response(htmlPage(svg), {
          headers: { "Content-Type": "text/html" },
        });
      } else {
        const bmp = svgToBmp(svg, config.renderScale);
        Bun.gc(true);

        response = new Response(bmp as BodyInit, {
          headers: { "Content-Type": "image/bmp" },
        });
      }
    } catch (err) {
      console.error("Frame render failed:", err);
      response = new Response("Frame render failed", { status: 500 });
    }

    console.log(
      `${req.method} ${url.pathname}${url.search} → ${response.status} (${Math.round(performance.now() - startedAt)}ms)`,
    );

    return response;
  },
});

console.log(`Listening on http://localhost:${server.port}/frame`);

# freimi server

Bun service that renders the dashboard with [Satori](https://github.com/vercel/satori)
as an SVG and rasterizes it with
[resvg-wasm](https://www.npmjs.com/package/@resvg/resvg-wasm) into the 1-bit BMP
served at `/frame`.

Rendering happens in-process: Satori produces the SVG, resvg rasterizes it, and
the resulting bitmap is converted to the device format.

## Required environment variables

- `DIGITRANSIT_SUBSCRIPTION_KEY` — HSL Digitransit API key
- `STOP_ID` — Digitransit stop id, e.g. `HSL:1452602`
- `PORT` (optional, defaults to `3000`)
- `RENDER_SCALE` (optional, `1` or `2`; defaults to `2`)

## Local development

```sh
bun install
bun start --watch
```

- `http://localhost:3000/frame` — 1-bit BMP for the device
- `http://localhost:3000/frame?svg=true` — the rendered SVG
- `http://localhost:3000/frame?html=true` — the SVG wrapped in HTML
- Append `&battery=0.73` to preview the battery indicator
- `POST http://localhost:3000/telemetry` — accepts a plain-text telemetry line and logs it with a timestamp

## Tests

```sh
bun test
bunx tsc
```

## Fonts

Inter is bundled so rendering is deterministic and does not depend on system
fonts. Satori embeds the glyphs as paths in the SVG, so resvg does not need to
load fonts at raster time.

## Docker

### Build

```sh
docker buildx build \
  --platform linux/amd64 \
  -t freimi-server:latest \
  .
```

### Run

```sh
docker run --rm -p 3000:3000 \
  -e DIGITRANSIT_SUBSCRIPTION_KEY=... \
  -e STOP_ID=HSL:1452602 \
  freimi-server:latest
```

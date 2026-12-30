import {
  TramFront,
  TrainFrontTunnel,
  TrainFront,
  Bus,
  Clock,
  Wind,
  UserRound,
  Sunrise,
  Sunset,
  BatteryFull,
  BatteryMedium,
  BatteryLow,
  BatteryWarning,
} from "lucide-static";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import satori from "satori";
import type { FrameData } from "./frame-types";
import type { VehicleMode } from "./transit";
import { formatDayMonth, timeFormatter } from "./utils";

const WIDTH = 800;
const HEIGHT = 480;

type Style = Record<string, string | number>;

interface VNode {
  type: string;
  props: {
    style?: Style;
    children?: VNode | VNode[] | string | (VNode | string)[];
    src?: string;
    width?: number;
    height?: number;
  };
}

type IconNode = VNode;

function h(
  type: string,
  style: Style | undefined,
  children?: VNode | VNode[] | string | (VNode | string)[],
): VNode {
  return { type, props: { style, children } };
}

function batteryIcon(level: number): string {
  if (level >= 0.75) return BatteryFull;
  if (level >= 0.5) return BatteryMedium;
  if (level >= 0.2) return BatteryLow;
  return BatteryWarning;
}

function vehicleIcon(mode: VehicleMode): string {
  switch (mode) {
    case "SUBWAY":
      return TrainFrontTunnel;
    case "RAIL":
      return TrainFront;
    case "TRAM":
      return TramFront;
    case "BUS":
      return Bus;
  }
}

const symbolDir = join(import.meta.dir, "..", "assets", "smartsymbol");
const symbolCache = new Map<string, string>();

function iconSvg(svg: string, size: number): string {
  return svg
    .replace(/width="\d+"/, `width="${size}"`)
    .replace(/height="\d+"/, `height="${size}"`)
    .replace(/stroke-width="\d+"/, `stroke-width="2.5"`)
    .replace(/currentColor/g, "#000");
}

function dataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function icon(svg: string, size: number): IconNode {
  return {
    type: "img",
    props: { src: dataUri(iconSvg(svg, size)), width: size, height: size },
  };
}

function smartSymbolIcon(code: number, size: number): IconNode {
  const key = `${code}:${size}`;
  let uri = symbolCache.get(key);
  if (uri === undefined) {
    let svg: string;
    try {
      svg = readFileSync(join(symbolDir, `${code}.svg`), "utf8");
    } catch {
      svg = readFileSync(join(symbolDir, "7.svg"), "utf8");
    }
    uri = dataUri(iconSvg(svg, size));
    symbolCache.set(key, uri);
  }
  return { type: "img", props: { src: uri, width: size, height: size } };
}

const fontDir = join(import.meta.dir, "..", "assets", "fonts");
const fonts = [
  {
    name: "Inter",
    data: readFileSync(join(fontDir, "Inter-400.woff2")),
    weight: 400 as const,
    style: "normal" as const,
  },
  {
    name: "Inter",
    data: readFileSync(join(fontDir, "Inter-500.woff2")),
    weight: 500 as const,
    style: "normal" as const,
  },
  {
    name: "Inter",
    data: readFileSync(join(fontDir, "Inter-700.woff2")),
    weight: 700 as const,
    style: "normal" as const,
  },
];

function transitRow(
  headsign: string,
  time: string,
  iconNode: IconNode | null,
): VNode {
  const labelChildren: (VNode | string)[] = [];
  if (iconNode) labelChildren.push(iconNode);
  labelChildren.push(
    h(
      "span",
      {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      headsign,
    ),
  );

  const rowChildren: VNode[] = [
    h(
      "div",
      { display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 },
      labelChildren,
    ),
  ];
  if (time) {
    rowChildren.push(
      h("span", { fontWeight: 700, flexShrink: 0, marginLeft: 8 }, time),
    );
  }

  return h(
    "div",
    {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "8px 0",
      borderBottom: "1px solid #000",
      fontSize: 18,
    },
    rowChildren,
  );
}

function buildFrame(data: FrameData): VNode {
  const transitRows = data.transit
    ? data.transit.departures.map((d) =>
        transitRow(
          d.headsign,
          d.time,
          icon(vehicleIcon(data.transit!.vehicleMode), 20),
        ),
      )
    : [transitRow("No departures", "", null)];

  const weatherCurrent = data.weather
    ? h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          marginBottom: 24,
        },
        [
          h(
            "div",
            { display: "flex", alignItems: "center", justifyContent: "center" },
            smartSymbolIcon(data.weather.current.symbol, 112),
          ),
          h(
            "div",
            {
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              justifyContent: "center",
            },
            [
              h(
                "span",
                { fontSize: 64, fontWeight: 700, lineHeight: 1 },
                `${data.weather.current.temp}°`,
              ),
              h(
                "div",
                { display: "flex", alignItems: "center", gap: 4, marginTop: 4 },
                [
                  icon(Wind, 16),
                  h("span", { fontSize: 18 }, `${data.weather.current.wind} m/s`),
                ],
              ),
              h(
                "div",
                { display: "flex", alignItems: "center", gap: 4, marginTop: 4 },
                [
                  icon(UserRound, 16),
                  h(
                    "span",
                    { fontSize: 18 },
                    `${data.weather.current.feelsLike}°`,
                  ),
                ],
              ),
            ],
          ),
        ],
      )
    : h("div", { fontSize: 18, marginTop: 4 }, "No weather data");

  const forecastItems = data.weather
    ? data.weather.forecast.map((f) =>
        h(
          "div",
          {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: 8,
            border: "1px solid #000",
            boxSizing: "border-box",
          },
          [
            h(
              "div",
              { display: "flex", alignItems: "center", justifyContent: "center" },
              smartSymbolIcon(f.symbol, 52),
            ),
            h(
              "div",
              {
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                justifyContent: "center",
              },
              [
                h("span", { fontSize: 16 }, f.hour),
                h("span", { fontSize: 22, fontWeight: 700 }, `${f.temp}°`),
              ],
            ),
          ],
        ),
      )
    : [];

  const sun = data.weather
    ? h(
        "div",
        {
          display: "flex",
          justifyContent: "center",
          gap: 16,
          fontSize: 14,
          marginTop: 20,
        },
        [
          h("div", { display: "flex", alignItems: "center", gap: 4 }, [
            icon(Sunrise, 16),
            h("span", undefined, data.weather.sunrise),
          ]),
          h("div", { display: "flex", alignItems: "center", gap: 4 }, [
            icon(Sunset, 16),
            h("span", undefined, data.weather.sunset),
          ]),
        ],
      )
    : null;

  const updated = data.updated ? new Date(data.updated) : new Date();
  const updatedDate = formatDayMonth(updated);
  const updatedTime = timeFormatter.format(updated);

  const battery =
    typeof data.battery === "number"
      ? h("span", { display: "flex", alignItems: "center", gap: 4 }, [
          icon(batteryIcon(data.battery), 14),
          h("span", undefined, `${Math.round(data.battery * 100)}%`),
        ])
      : null;

  const updatedRow = h(
    "div",
    {
      marginTop: "auto",
      alignSelf: "flex-end",
      fontSize: 12,
      display: "flex",
      alignItems: "center",
      gap: 8,
    },
    [
      ...(battery ? [battery] : []),
      h("span", { display: "flex", alignItems: "center", gap: 4 }, [
        icon(Clock, 12),
        h("span", undefined, `Updated ${updatedDate} ${updatedTime}`),
      ]),
    ],
  );

  return h(
    "div",
    {
      display: "flex",
      width: WIDTH,
      height: HEIGHT,
      padding: "16px 46px",
      background: "#fff",
      color: "#000",
      fontFamily: "Inter",
      fontWeight: 500,
      boxSizing: "border-box",
      overflow: "hidden",
    },
    h(
      "div",
      { display: "flex", flex: 1, minWidth: 0 },
      [
        h(
          "div",
          {
            display: "flex",
            flexDirection: "column",
            width: 380,
            padding: 24,
            borderRight: "1px solid #000",
            boxSizing: "border-box",
          },
          transitRows,
        ),
        h(
          "div",
          {
            display: "flex",
            flex: 1,
            flexDirection: "column",
            padding: 24,
            boxSizing: "border-box",
            minWidth: 0,
          },
          [
            weatherCurrent,
            h(
              "div",
              { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 },
              forecastItems,
            ),
            ...(sun ? [sun] : []),
            updatedRow,
          ],
        ),
      ],
    ),
  );
}

export async function renderSvg(data: FrameData): Promise<string> {
  return satori(buildFrame(data) as unknown as Parameters<typeof satori>[0], {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });
}

import type { FrameData } from "../src/frame-types";

export const fullFrameData: FrameData = {
  updated: "2026-12-06T10:00:00.000Z",
  battery: 0.73,
  transit: {
    stopName: "Käpylä",
    vehicleMode: "BUS",
    departures: Array.from({ length: 9 }, (_, i) => ({
      headsign: i === 0 ? "Käpylän asema" : `Rautatientori ${i}`,
      time: `12:${String(10 + i).padStart(2, "0")}`,
      realtime: i % 2 === 0,
    })),
  },
  weather: {
    current: { hour: "12", temp: 21, feelsLike: 19, wind: 5, symbol: 1 },
    forecast: [
      { hour: "14", temp: 20, feelsLike: 18, wind: 4, symbol: 2 },
      { hour: "16", temp: 18, feelsLike: 16, wind: 4, symbol: 4 },
      { hour: "18", temp: 16, feelsLike: 14, wind: 3, symbol: 7 },
      { hour: "20", temp: -2, feelsLike: -5, wind: 6, symbol: 11 },
    ],
    sunrise: "08:12",
    sunset: "15:44",
  },
};

export const emptyFrameData: FrameData = {
  updated: "2026-12-06T10:00:00.000Z",
};

export const longHeadsignData: FrameData = {
  ...fullFrameData,
  transit: {
    ...fullFrameData.transit!,
    departures: [
      {
        headsign:
          "Tämä on erittäin pitkä määränpää joka ei mahdu vasempaan sarakkeeseen",
        time: "12:34",
        realtime: true,
      },
    ],
  },
};

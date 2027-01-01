import type { StopDepartures } from "./transit";
import type { Weather } from "./weather";

export const FRAME_WIDTH = 800;
export const FRAME_HEIGHT = 480;
export const BMP_FILE_SIZE = 48_062;

export interface FrameData {
  transit?: StopDepartures;
  weather?: Weather;
  battery?: number;
  /** Override the "Updated" timestamp, e.g. for deterministic renders. */
  updated?: string;
}

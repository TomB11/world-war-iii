import { MapRect } from '../../../../interfaces/map-types';

/** One turn of the Earth, in milliseconds of real time. */
export const DAY_LENGTH_MS = 300_000;
/** Where it is noon when the map opens: Beijing, so Europe is just before dawn. */
export const NOON_START_LONGITUDE = 115;
/** The latitude the sun stands above; tilts the line between day and night. */
export const SUN_LATITUDE = 12;

/**
 * Real longitudes along the map, as [map x, degrees east], read off its
 * landmarks. The picture wraps around: its right edge continues on the left.
 */
export const LONGITUDE_SCALE: readonly (readonly [number, number])[] = [
  [0, -102], [70, -78], [158, -43], [235, -17], [311, 0], [393, 13], [497, 30],
  [628, 50], [710, 78], [835, 115], [945, 139], [1098, 203], [1180, 238], [1200, 258],
];
/** Real latitudes down the map, as [map y, degrees north]. */
export const LATITUDE_SCALE: readonly (readonly [number, number])[] = [
  [0, 74], [160, 52], [260, 38], [390, 22], [480, 2], [560, -30], [620, -45],
];

export interface MapInset {
  readonly rect: MapRect;
  readonly longitude: number;
  readonly latitude: number;
}

/** The enlarged side pictures show another place than the ocean they are printed on. */
export const MAP_INSETS: readonly MapInset[] = [
  { rect: { x: 987, y: 492, width: 106.5, height: 128 }, longitude: 35, latitude: 31 },
  { rect: { x: 1093.5, y: 492, width: 106.5, height: 128 }, longitude: 127, latitude: 37 },
];

/** Sine of the sun's height at which dusk begins and at which it is fully night. */
export const DUSK = { begins: 0.22, ends: -0.26 } as const;

/** How dark the deepest night gets; flags, units and arrows are drawn above it. */
export const NIGHT_ALPHA = 0.6;
export const NIGHT_COLOR = { r: 3, g: 6, b: 24 } as const;
export const DUSK_COLOR = { r: 120, g: 52, b: 34 } as const;
/** Size of one cell of the shade, in map units; it is soft, so it is stretched to full size. */
export const NIGHT_CELL = 8;
export const NIGHT_UPDATE_MS = 200;
/** How much of their brightness clouds lose at night. */
export const NIGHT_CLOUD_DIMMING = 0.65;

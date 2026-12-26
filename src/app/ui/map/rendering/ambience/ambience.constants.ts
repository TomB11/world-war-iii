/** Where the sea is on the map picture: opaque over water, transparent over land. */
export const WATER_MASK_PATH = 'assets/ambience/water.webp';

/** Seamless glint patterns; only where both overlap does the water light up, so it flickers as they slide apart. */
export const SHIMMER_PATHS = ['assets/ambience/shimmer-1.webp', 'assets/ambience/shimmer-2.webp'] as const;
/** Size of one pattern tile, in map units. */
export const SHIMMER_TILE = 150;
/** Drift of each pattern, in map units per second. */
export const SHIMMER_DRIFT = [
  { x: 2.6, y: 1.1 },
  { x: -1.7, y: 1.9 },
] as const;
export const SHIMMER_ALPHA = 0.42;
/** The glints are soft, so they are drawn at half the screen's sharpness, which is a quarter of the work. */
export const SHIMMER_RESOLUTION = 0.5;

/** One breaker rolling ashore, a quarter of the way further in each picture; blended into each other in a loop. */
export const SURF_PATHS = [
  'assets/ambience/surf-1.webp',
  'assets/ambience/surf-2.webp',
  'assets/ambience/surf-3.webp',
  'assets/ambience/surf-4.webp',
] as const;
export const SURF_STEP_MS = 1100;
export const SURF_ALPHA = 0.6;

export const CLOUD_PATHS = [
  'assets/ambience/cloud-1.webp',
  'assets/ambience/cloud-2.webp',
  'assets/ambience/cloud-3.webp',
  'assets/ambience/cloud-4.webp',
  'assets/ambience/cloud-5.webp',
] as const;

export interface CloudLayer {
  readonly count: number;
  /** Map units per second. */
  readonly speed: number;
  /** Widths range from this to half as much again, in map units. */
  readonly width: number;
  readonly alpha: number;
  /** How far below and beside the cloud its shadow falls, in map units. */
  readonly shadowOffset: number;
  readonly shadowAlpha: number;
}

/** Low clouds first, then the thin, faster ones high above them. */
export const CLOUD_LAYERS: readonly CloudLayer[] = [
  { count: 7, speed: 3.2, width: 120, alpha: 0.62, shadowOffset: 11, shadowAlpha: 0.34 },
  { count: 4, speed: 6, width: 230, alpha: 0.2, shadowOffset: 26, shadowAlpha: 0.12 },
];

/** Zooming in thins the clouds out between these two scales, so they never hide the units below. */
export const CLOUD_FADE = { fromScale: 1.2, toScale: 4, minAlpha: 0.45 } as const;

/** Where fires may burn around a battle's flag or marker, best spot first, in map units. */
export const FIRE_SPOTS = [
  { x: -21, y: 3 },
  { x: 11, y: -21 },
  { x: -15, y: 21 },
  { x: -11, y: -21 },
  { x: 32, y: 13 },
  { x: -32, y: -9 },
  { x: 8, y: 36 },
  { x: 35, y: -9 },
] as const;
export const FIRES_WHILE_BURNING = 3;
export const FIRES_WHILE_SMOLDERING = 2;

export const SMOKE_PUFFS = 9;
export const SMOKE_LIFE_MS = 5200;
/** How high smoke climbs and how far the wind carries it, in map units. */
export const SMOKE_RISE = 30;
export const SMOKE_WIND = 15;

export const AFTERMATH_COLORS = {
  smoke: '#38332f',
  paleSmoke: '#8d8983',
  scorch: '#070504',
  glow: '#ff7a22',
  flame: '#ffc04a',
} as const;

/**
 * Which region each spot of the map belongs to: the gray level divided by
 * REGION_SHAPE_STEP is its place in REGION_SHAPE_IDS, counted from 1. Zero is
 * sea, a printed border, an impassable area or something printed on the land.
 */
export const REGION_SHAPES_PATH = 'assets/ambience/regions.png';
export const REGION_SHAPE_STEP = 4;

/** How far the new color flows from the flag, as an ease-out over this long. */
export const CONQUEST_DURATION_MS = 2600;
/** How uneven the edge of the flowing color is, as a share of its radius. */
export const CONQUEST_EDGE_WOBBLE = 0.13;
export const CONQUEST_EDGE_COLOR = '#fff1c4';
/** Width of the bright edge, in map units. */
export const CONQUEST_EDGE_WIDTH = 5;

/** Ship lanes in map units, each sailed from its first point to its last; checked against the coast. */
export const SHIP_LANES: readonly (readonly (readonly [number, number])[])[] = [
  [[129, 261], [160, 232], [192, 190], [202, 135], [232, 98], [290, 52], [345, 5], [400, -25]],
  [[99, 315], [140, 280], [185, 242], [222, 230], [262, 236]],
  [[1230, 399], [1150, 399], [1060, 397], [1000, 374], [940, 372]],
  [[182, 480], [203, 440], [192, 375], [181, 310], [186, 240], [200, 170], [208, 112]],
  [[420, 645], [345, 592], [280, 565], [228, 510], [208, 440], [207, 370], [226, 322]],
  [[515, 645], [590, 622], [640, 552], [672, 485], [710, 465], [748, 455]],
  [[849, 414], [866, 368], [905, 350], [955, 350], [1005, 308], [1068, 240]],
  [[925, 448], [970, 430], [1040, 420], [1130, 420], [1230, 438]],
  [[-25, 440], [8, 490], [12, 550], [18, 605], [48, 645]],
  [[1230, 385], [1172, 340], [1148, 290], [1128, 240], [1098, 190]],
  [[1050, 138], [1030, 180], [1000, 220], [985, 270], [995, 330]],
  [[645, 430], [668, 448], [700, 480], [765, 525], [815, 585], [850, 645]],
];
/** Map units per second; every ship differs a little. */
export const SHIP_SPEED = 3.4;
/** Distance between two ships on the same lane, in map units. */
export const SHIP_SPACING = 190;
export const SHIP_LENGTH = 8.5;
export const SHIP_WAKE_LENGTH = 19;
export const SHIP_ALPHA = 0.85;
/** Ships appear and disappear over this distance at the ends of a lane. */
export const SHIP_FADE_DISTANCE = 26;

export const SHIP_COLORS = {
  hull: '#8fa3b0',
  outline: '#0a1620',
  deck: '#c3d0d8',
  tower: '#5c707e',
  wake: '#d8edf7',
} as const;

/** Flickering lights on top of the painted ones. */
export const CITY_LIGHTS_PER_LANDMARK = 14;
/** Painted windows of one city. */
export const CITY_WINDOWS = 230;
/** How finely a street is cut where it meets the water or the city's edge. */
export const STREET_STEPS = 60;
/** How far around a landmark its city reaches, in map units. */
export const CITY_RADIUS = { x: 17, y: 10 } as const;
/** The landmark's feet, below its center. */
export const CITY_OFFSET_Y = 11;
export const CITY_GLOW_ALPHA = 0.42;
/** How much of a city's light can be seen in full daylight. */
export const CITY_DAY_LEVEL = 0.1;
/** The painted streets of one city: its size in map units, with room for the glow around the outline. */
export const CITY_SPRITE = { width: 40, height: 25, pixelsPerUnit: 10 } as const;
/** The same city by day: `ground` below pale streets, and small houses along them; sizes in map units. */
export const CITY_DAY = {
  ground: '#6f695d',
  groundAlpha: 0.5,
  street: '#b9ae97',
  streetWidth: 2.2,
  houseGap: 1.6,
  house: { from: 1.05, to: 1.6 },
  /** Extra height of the buildings in the middle. */
  towers: 2.6,
  walls: ['#a89d89', '#998c77', '#b3ab9b', '#8b7f6d'],
  roofs: ['#74483a', '#625046', '#5a5e63', '#7d5443'],
  windows: '#4d4c4b',
  shadow: 'rgba(12, 8, 6, 0.45)',
} as const;
export const CITY_COLORS = { glow: '#ffb35c', street: '#ffdf9e', lights: ['#ffd58a', '#fff0c8', '#ffbe66'] } as const;

/** Landmarks at night; sizes in map units. */
export const BUILDING_NIGHT = {
  haloReach: 5,
  haloColor: '#ffc873',
  haloAlpha: 0.85,
  shadeColor: '#040716',
  shadeAlpha: 0.6,
  floodlightColor: '#ffce85',
  floodlightAlpha: 0.6,
  pixelsPerUnit: 6,
} as const;

export type WeatherKind = 'sand' | 'snow' | 'mist';

export interface WeatherZone {
  readonly kind: WeatherKind;
  /** The middle of the zone and how far it reaches, in map units. */
  readonly x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly particles: number;
}

export const WEATHER_ZONES: readonly WeatherZone[] = [
  { kind: 'sand', x: 362, y: 414, radiusX: 118, radiusY: 30, particles: 90 },
  { kind: 'snow', x: 765, y: 62, radiusX: 105, radiusY: 62, particles: 110 },
  { kind: 'snow', x: 590, y: 55, radiusX: 75, radiusY: 34, particles: 55 },
  { kind: 'snow', x: 905, y: 70, radiusX: 70, radiusY: 45, particles: 60 },
  { kind: 'snow', x: 178, y: 28, radiusX: 34, radiusY: 32, particles: 34 },
  { kind: 'snow', x: 100, y: 125, radiusX: 46, radiusY: 50, particles: 45 },
  { kind: 'snow', x: 1165, y: 75, radiusX: 36, radiusY: 42, particles: 34 },
  { kind: 'mist', x: 122, y: 432, radiusX: 52, radiusY: 20, particles: 9 },
  { kind: 'mist', x: 455, y: 505, radiusX: 58, radiusY: 32, particles: 10 },
  { kind: 'mist', x: 793, y: 395, radiusX: 22, radiusY: 28, particles: 5 },
];

export const WEATHER_COLORS = { sand: '#fffaf0', dust: '#80521c', snow: '#ffffff', mist: '#dfe9e4' } as const;

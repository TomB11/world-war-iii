import { MapPoint } from '../../../../interfaces/map-types';

/** Where the white stars are printed on the map picture, in map units. */
export const VICTORY_STAR_SITES: Readonly<Record<string, MapPoint>> = {
  'australia': { x: 947.2, y: 547.7 },
  'c-east-europe': { x: 401.9, y: 162.4 },
  'c-west-europe': { x: 342, y: 199 },
  'center-arabia': { x: 562.5, y: 384.4 },
  'cuba-jamaica': { x: 77.1, y: 343.3 },
  'cwest-russia': { x: 489, y: 95 },
  'east-china': { x: 836.2, y: 359.3 },
  'east-russia': { x: 908.8, y: 193.9 },
  'east-samerica': { x: 169.1, y: 458.8 },
  'great-britain': { x: 317.5, y: 169.7 },
  'great-india': { x: 706.5, y: 352.6 },
  'great-iran': { x: 637.8, y: 314.2 },
  'great-japan': { x: 950.8, y: 305.5 },
  'indonesia': { x: 804.7, y: 501.7 },
  'israel': { x: 1053.6, y: 566.2 },
  'neast-africa': { x: 481.1, y: 375.9 },
  'north-china': { x: 825, y: 260.7 },
  'north-korea': { x: 1147.4, y: 523.2 },
  'russia': { x: 609.7, y: 106.2 },
  'south-arabia': { x: 620, y: 393.8 },
  'south-samerica': { x: 104.5, y: 533.2 },
  'south-usa': { x: 33.6, y: 259.5 },
  'west-africa': { x: 336.9, y: 458.8 },
  'west-usa': { x: 1173.1, y: 262.8 },
};

/** Sizes in map units; `shownGrowth` is how much larger the stars get while the player looks at the victory conditions. */
export const VICTORY_STAR = { discRadius: 6.6, starRadius: 4.9, ringWidth: 1.4, shownGrowth: 1.7, pulseMs: 1600, pulseReach: 1.1 } as const;

export const VICTORY_STAR_COLORS = {
  disc: 'rgba(8, 11, 17, 0.72)',
  star: '#ffffff',
  neutral: '#9aa3ad',
  veil: 'rgba(5, 8, 13, 0.6)',
} as const;

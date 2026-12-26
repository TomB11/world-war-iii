import { SMOKE_RISE } from './ambience.constants';

export interface SmokeLook {
  /** How high it climbs, in map units. */
  readonly rise: number;
  readonly alpha: number;
  /** The share of its way up for which it stays dark. */
  readonly darkUntil: number;
  /** How wide the column is; 1 above a burning battlefield. */
  readonly width: number;
}

export const BURNING_SMOKE: SmokeLook = { rise: SMOKE_RISE, alpha: 0.95, darkUntil: 0.55, width: 1 };
export const SMOLDERING_SMOKE: SmokeLook = { rise: SMOKE_RISE * 0.65, alpha: 0.55, darkUntil: 0, width: 1 };
/** Above an unhappy capital: taller and black almost to the top. */
export const UNREST_SMOKE: SmokeLook = { rise: SMOKE_RISE * 1.25, alpha: 1, darkUntil: 0.9, width: 1.25 };

/** The landmark each capital's riots gather around; its picture in the building catalog. */
export const CAPITAL_LANDMARKS: Readonly<Record<string, string>> = {
  'c-east-europe': 'assets/buildings/berlin-central.png',
  russia: 'assets/buildings/kremlin-russia.png',
  'south-usa': 'assets/buildings/white-house.png',
  'north-china': 'assets/buildings/beijing.png',
  'great-india': 'assets/buildings/taj-mahal.png',
  'center-arabia': 'assets/buildings/burj-al-mamlakah.png',
};
/** Where the streets burn, from the city's middle in map units; the first two also smoke. The higher the rebellion level, the more of them. */
export const STREET_FIRES = [
  { x: -11, y: 3 },
  { x: 11, y: 1 },
  { x: 2, y: 7 },
  { x: -6, y: 8 },
  { x: 9, y: 6 },
  { x: -14, y: -2 },
  { x: 15, y: -3 },
] as const;
/** By rebellion level, from 1. */
export const UNREST_FIRES: readonly number[] = [3, 5, 7];
export const UNREST_SMOKE_COLUMNS: readonly number[] = [1, 2, 2];
export const STREET_FIRE_SIZE = 0.42;

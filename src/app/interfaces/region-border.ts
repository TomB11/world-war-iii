import { MapPoint } from './map-types';

export interface RegionBorder {
  readonly regionIds: readonly [string, string];
  /** x and y in turn, in map units. */
  readonly line: readonly number[];
}

/** 'front' is fortified with watchtowers, 'fence' is wire alone, 'open' has nothing. */
export type BorderKind = 'open' | 'fence' | 'front';

export interface Fence {
  readonly points: readonly MapPoint[];
  readonly kind: BorderKind;
}

export interface Watchtower extends MapPoint {
  /** Which way its searchlight looks, in radians: across the border. */
  readonly facing: number;
}

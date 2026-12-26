import { MapPoint } from './map-types';

/** The moving miniatures on the map; several unit types may share one. */
export type FigureKind =
  | 'soldier'
  | 'tank'
  | 'launcher'
  | 'jet'
  | 'helicopter'
  | 'warship'
  | 'carrier'
  | 'landing-ship'
  | 'submarine'
  | 'boat';

/** Where one miniature is right now, in map units, and which way it is heading, in radians. */
export interface FigurePose extends MapPoint {
  readonly heading: number;
}

/** One miniature: what it looks like and whose it is. */
export interface FigureLook {
  readonly kind: FigureKind;
  readonly color: string;
}

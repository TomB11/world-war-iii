/**
 * The gilded frame, plate and crown of a capital. They grow with the map, but
 * the plate never gets lower on screen than `minHeightPx`, so it can be read from afar.
 */
export const CAPITAL_MARKER = {
  height: 7,
  minHeightPx: 14,
  /** Shares of the plate's height. */
  fontShare: 0.86,
  letterSpacingShare: 0.09,
  paddingShare: 0.42,
  cutShare: 0.24,
  lineShare: 0.1,
  crownWidthShare: 1.35,
  /** Shares of the crown's width. */
  crownAspect: 0.68,
  jewelShare: 0.075,
  label: 'CAPITAL',
} as const;

export const CAPITAL_MARKER_COLORS = {
  light: '#ffeeb8',
  middle: '#e0ae4e',
  shade: '#a06c22',
  plateTop: '#20273a',
  plateBottom: '#0b0e14',
  outline: 'rgba(5, 7, 11, 0.9)',
  clear: 'rgba(5, 7, 11, 0)',
} as const;

/** The crown in a 1×1 box, from its lower left corner around. */
export const CROWN_POINTS: readonly (readonly [number, number])[] = [
  [0.14, 1],
  [0.06, 0.3],
  [0.29, 0.6],
  [0.5, 0.12],
  [0.71, 0.6],
  [0.94, 0.3],
  [0.86, 1],
];

/** The balls on the tips of the crown. */
export const CROWN_JEWELS: readonly (readonly [number, number])[] = [
  [0.06, 0.26],
  [0.5, 0.1],
  [0.94, 0.26],
];

export const CROWN_BAND = { left: 0.13, top: 0.8, width: 0.74, height: 0.07 } as const;

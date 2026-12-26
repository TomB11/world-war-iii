/** The flight over the victor's cities, and the look back at the whole map that ends it. */
export const VICTORY_TOUR = {
  stops: 4,
  flightMs: 1900,
  stayMs: 1700,
  scale: 3,
  /** How far the camera backs off in the middle of a flight, as a share of its zoom. */
  dip: 0.35,
} as const;

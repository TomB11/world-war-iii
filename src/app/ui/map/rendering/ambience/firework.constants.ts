/** Sizes in map units at zoom 1; they grow less than the map does. */
export const FIREWORK = {
  /** Every rocket of a city is followed by a new one this often, each at its own moment. */
  cycleMs: 2300,
  rocketsPerCity: 3,
  /** The share of a cycle the rocket needs to climb. */
  climb: 0.24,
  height: { from: 22, to: 48 },
  radius: { from: 15, to: 27 },
  spread: 46,
  sparks: 46,
  fall: 10,
  /** How far each spark's trail reaches back, as a share of the burst. */
  trail: 0.13,
  lineWidth: 1.1,
  zoomShrink: 0.45,
} as const;
/** Mixed with the color of the city's owner. */
export const FIREWORK_COLORS: readonly string[] = ['#ffd76a', '#ffffff', '#ff7ac0', '#7fe3ff'];
/** Dims the map so that the fireworks shine by day too. */
export const CELEBRATION_VEIL = 'rgba(4, 8, 26, 0.46)';

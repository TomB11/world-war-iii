/** How far flags, units and labels can stick out of their copy of the map, in viewport units. */
export const COPY_OVERHANG = 130;
/**
 * The black lines down the sides of the map picture, in its own pixels. They
 * are covered with the `sample` pixels next to them, `bleed` map units beyond
 * the edge so that nothing shows through where two copies meet.
 */
export const PRINTED_EDGE = { left: 2, right: 1, sample: 2, bleed: 1 } as const;

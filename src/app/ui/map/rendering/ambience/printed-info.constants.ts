/** The victory stars printed on the map picture, in map units. */
export const PRINTED_STARS: readonly (readonly [number, number])[] = [
  [489, 95], [609.7, 106.2], [401.9, 162.4], [317.5, 169.7], [908.9, 193.9], [342, 199], [33.6, 259.5], [825, 260.7],
  [1173.1, 262.8], [950.8, 305.5], [637.8, 314.2], [77.3, 343.3], [706.5, 352.6], [836.2, 359.3], [481.1, 375.9],
  [562.5, 384.4], [620.6, 393.8], [169.1, 458.8], [336.9, 458.8], [804.9, 501.7], [1147.4, 523.2], [104.5, 533.2],
  [947.2, 547.7], [1053.6, 566.2],
];
export const PRINTED_STAR_RADIUS = { outer: 5.4, inner: 2.6 } as const;

/** The name under a region's flag and its two values, relative to the region's position, in map units. */
export const PRINTED_NAME = { x: -9.6, y: 8.8, width: 18.9, height: 8.4 } as const;
export const PRINTED_VALUES = [
  { x: 14.9, y: -3.6, radius: 5.2 },
  { x: 14.8, y: 7.9, radius: 5.6 },
] as const;

/** The green strait markers, in map units. */
export const PRINTED_STRAITS = [
  { x: 380.7, y: 108.6, radius: 4.2 },
  { x: 490.4, y: 275.4, radius: 4.2 },
  { x: 277.6, y: 347, radius: 4.2 },
  { x: 512.6, y: 361.7, radius: 4.2 },
  { x: 632.1, y: 382, radius: 4.8 },
  { x: 45.5, y: 383, radius: 4.2 },
  { x: 577.8, y: 451.7, radius: 7.4 },
] as const;

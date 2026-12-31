/** Which cells of a 3×3 grid (1–9, row by row) carry a pip on each side of the die. */
export const DIE_SIDES: readonly { readonly value: number; readonly pips: readonly number[] }[] = [
  { value: 1, pips: [5] },
  { value: 2, pips: [1, 9] },
  { value: 3, pips: [1, 5, 9] },
  { value: 4, pips: [1, 3, 7, 9] },
  { value: 5, pips: [1, 3, 5, 7, 9] },
  { value: 6, pips: [1, 3, 4, 6, 7, 9] },
];

/** How the cube is turned, in degrees, so that each number faces the player (the sides are placed in die-cube.component.scss). */
export const DIE_TURNS: Readonly<Record<number, { readonly x: number; readonly y: number }>> = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 },
  5: { x: 0, y: 90 },
  6: { x: 0, y: 180 },
};

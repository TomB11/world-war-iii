/** The same number between 0 and 1 for the same seed every time: scatters decorations without storing where they went. */
export function randomUnit(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

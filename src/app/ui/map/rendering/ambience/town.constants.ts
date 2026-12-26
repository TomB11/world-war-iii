/** A row of towns by day, above a row with only their lit windows. */
export const TOWN_SHEET = { path: 'assets/ambience/towns.webp', frame: 160, kinds: 4 } as const;
/** Side of one town's picture, in map units at zoom 1; it grows less than the map does. */
export const TOWN_SIZE = 8.5;
export const TOWN_ZOOM_SHRINK = 0.2;
/** Towns shine only faintly, so that the big cities stand out. */
export const TOWN_NIGHT = { windowsAlpha: 0.85, glowAlpha: 0.3, glowSize: 1.3 } as const;

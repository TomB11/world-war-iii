/** The map is shown after this long even if some figures are still missing. */
export const MAX_PREPARATION_MS = 3000;

/** Minimum pointer travel (px) before a canvas pointerdown is treated as a pan/drag instead of a click. */
export const CLICK_DRAG_THRESHOLD_PX = 4;

/** Zoom range the camera settles in when it flies to a capital or a battle; a player's own zoom inside it is kept. */
export const FOCUS_MIN_SCALE = 2.2;
export const FOCUS_MAX_SCALE = 3.5;
/** How long that camera flight takes. */
export const FOCUS_DURATION_MS = 800;

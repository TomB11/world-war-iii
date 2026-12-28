/** The map is shown after this long even if some figures are still missing. */
export const MAX_PREPARATION_MS = 3000;

/** Minimum pointer travel (px) before a canvas pointerdown is treated as a pan/drag instead of a click. */
export const CLICK_DRAG_THRESHOLD_PX = 4;
/** The same for a finger, which is never quite still. */
export const TAP_TOLERANCE_PX = 10;
/** How far (px) next to a highlighted target a tap still counts for it. */
export const TAP_TARGET_REACH_PX = 32;
/** How much one press of a zoom button changes the zoom. */
export const ZOOM_BUTTON_FACTOR = 1.6;
/** Free space (px) kept around a tapped unit's targets when the camera backs off to show them. */
export const TARGETS_MARGIN_PX = 56;
/** The camera does not back off further than this: targets must stay large enough to tap. */
export const TARGETS_MIN_SCALE = 1;
/** Where a location hidden by its own panel is moved to: above the panel on an upright screen, left of it on a wide one. */
export const REVEAL_SPOT_UPRIGHT = { x: 0.5, y: 0.25 } as const;
export const REVEAL_SPOT_WIDE = { x: 0.3, y: 0.5 } as const;

/** Zoom range the camera settles in when it flies to a capital or a battle; a player's own zoom inside it is kept. */
export const FOCUS_MIN_SCALE = 2.2;
export const FOCUS_MAX_SCALE = 3.5;
/** How long that camera flight takes. */
export const FOCUS_DURATION_MS = 800;

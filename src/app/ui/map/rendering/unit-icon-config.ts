/**
 * All sizing/spacing for the unit icons drawn on the map. This is the one
 * file to edit to make unit icons bigger/smaller/further apart — nothing
 * else in ui/map hardcodes these numbers.
 */
export const UNIT_ICON_SIZE_PX = 22;
export const UNIT_ICON_SPACING_PX = 27;
export const UNIT_ICONS_PER_ROW = 3;

/** The faction artwork is dark and drawn small on the map, so it is lightened there. */
export const UNIT_ICON_MAP_FILTER = 'brightness(2.1)';
/** Share of the artwork cut off on each side: an empty dark margin that only makes the unit smaller. */
export const UNIT_ICON_CROP = 0.09;
/** Width the artwork is shrunk to once, smoothly; shrinking it straight to icon size on every frame leaves it jagged. */
export const UNIT_ICON_CACHE_WIDTH_PX = 56;

/** Extra padding around the icon cluster's backing plate. */
export const UNIT_ICON_PLATE_PADDING_X_PX = 5;
export const UNIT_ICON_PLATE_PADDING_Y_PX = 4;
export const UNIT_ICON_PLATE_CORNER_RADIUS_PX = 4;

/** While several owners share a plate, each one's rows are tinted in their color, with a solid stripe on the left. */
export const UNIT_SIDE_TINT_OPACITY = 0.3;
export const UNIT_SIDE_STRIPE_WIDTH_PX = 3;

/** The small red "×N" marker drawn on an icon when more than one unit of that type is stacked. */
export const COUNT_BADGE_RADIUS_PX = 6.5;
export const COUNT_BADGE_FONT_PX = 9;

/** The icon that follows the cursor while dragging a unit. */
export const DRAG_GHOST_ICON_SIZE_PX = 26;

/**
 * Draw order for unit silhouettes so a mixed stack always renders the same
 * way, regardless of the order units were deployed/purchased in.
 */
export const UNIT_ICON_ORDER: readonly string[] = [
  'infantry',
  'infantry-airborne',
  'tank',
  'helicopter',
  'submarine',
  'stealth-boat',
  'destroyer',
  'fighter',
  'rocket-system',
  'land-transport',
  'aircraft-carrier',
  'missile-a',
  'missile-b',
];

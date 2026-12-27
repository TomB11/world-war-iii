import { FigureKind } from '../../../../interfaces/unit-figure';

export const FIGURE_KIND_BY_UNIT: Readonly<Record<string, FigureKind>> = {
  infantry: 'soldier',
  'infantry-airborne': 'soldier',
  tank: 'tank',
  'rocket-system': 'launcher',
  fighter: 'jet',
  helicopter: 'helicopter',
  destroyer: 'warship',
  'aircraft-carrier': 'carrier',
  'land-transport': 'landing-ship',
  submarine: 'submarine',
  'stealth-boat': 'boat',
};

export type FigureMedium = 'land' | 'air' | 'sea';

export interface FigureTraits {
  readonly medium: FigureMedium;
  /** Length (a soldier's height) in map units at zoom 1. */
  readonly size: number;
  /** Map units per second while patrolling. */
  readonly speed: number;
  /** How many miniatures stand for one unit. */
  readonly perUnit: number;
  /** From one miniature to the next in a column, in its own sizes. */
  readonly spacing: number;
}

export const FIGURE_TRAITS: Readonly<Record<FigureKind, FigureTraits>> = {
  soldier: { medium: 'land', size: 14.2, speed: 1.9, perUnit: 3, spacing: 0.72 },
  tank: { medium: 'land', size: 17.1, speed: 2.6, perUnit: 1, spacing: 1.35 },
  launcher: { medium: 'land', size: 18.3, speed: 2.2, perUnit: 1, spacing: 1.35 },
  jet: { medium: 'air', size: 19.5, speed: 15, perUnit: 1, spacing: 1.3 },
  helicopter: { medium: 'air', size: 20.1, speed: 6.5, perUnit: 1, spacing: 1.3 },
  warship: { medium: 'sea', size: 20.1, speed: 2.4, perUnit: 1, spacing: 1.5 },
  carrier: { medium: 'sea', size: 23.6, speed: 1.8, perUnit: 1, spacing: 1.4 },
  'landing-ship': { medium: 'sea', size: 18.9, speed: 2, perUnit: 1, spacing: 1.5 },
  submarine: { medium: 'sea', size: 17.7, speed: 1.8, perUnit: 1, spacing: 1.6 },
  boat: { medium: 'sea', size: 15.3, speed: 3.6, perUnit: 1, spacing: 1.7 },
};

export const FIGURE_KINDS = Object.keys(FIGURE_TRAITS) as readonly FigureKind[];

export function figureSheetPath(kind: FigureKind): string {
  return `assets/figures/${kind}.webp`;
}

/** The order in an attacking column, front to back. */
export const COLUMN_ORDER: readonly FigureKind[] = [
  'jet', 'helicopter', 'tank', 'soldier', 'launcher', 'boat', 'warship', 'submarine', 'carrier', 'landing-ship',
];

/** Miniatures shrink on the map as it is zoomed in, but less than the map grows. 1 would keep their size on screen. */
export const FIGURE_ZOOM_SHRINK = 0.33;
/** The most miniatures of one kind and owner patrolling a location. */
export const MAX_FIGURES_PER_GROUP = 9;
/** Seen from afar, only one unit of each kind moves about: a whole army would hide the map. */
export const MAX_UNITS_FROM_AFAR = 1;
/** Extra distance between groups that follow each other on the same patrol, in map units. */
export const PATROL_GROUP_GAP = 7;

/** An attacking column, in screen pixels, so that it fits the arrow it marches along at any zoom. */
export const COLUMN = { sizePerUnit: 1.85, speed: 26, fade: 16, unitGap: 8, maxFigures: 24 } as const;

export const WALK_FRAME_MS = 95;

/** How the pictures of a kind are laid out in its sheet in `assets/figures`. */
export interface FigureSheet {
  /** Side of one square picture, in pixels. */
  readonly frame: number;
  readonly columns: number;
  /** Evenly spread headings, clockwise from the right; every one has `steps` pictures. */
  readonly views: number;
  readonly steps: number;
  /** Pixels per figure length. */
  readonly length: number;
}

const VEHICLE_SHEET: FigureSheet = { frame: 144, columns: 8, views: 32, steps: 1, length: 144 / 1.3 };
const SOLDIER_SHEET: FigureSheet = { frame: 96, columns: 8, views: 8, steps: 8, length: 96 / 1.24 };

export function sheetOf(kind: FigureKind): FigureSheet {
  return kind === 'soldier' ? SOLDIER_SHEET : VEHICLE_SHEET;
}

/** The camera looks down at 52 degrees: what lies on the ground looks this much shorter up and down the screen. */
export const CAMERA_TILT = 0.788;
/** From the middle of a soldier's picture down to the feet, in soldier heights. */
export const SOLDIER_FEET = 0.356;
/** Drawn live above the helicopter; lengths are in helicopter lengths. */
export const ROTOR = { reach: 0.46, height: 0.114, blades: 4, turnMs: 60 } as const;

/** Puffs left behind while moving; `reach` and widths are in figure lengths. */
export interface Trail {
  readonly puffs: number;
  readonly lifeMs: number;
  readonly from: number;
  readonly reach: number;
  readonly width: number;
  readonly growth: number;
  readonly strength: number;
}

export const DUST_TRAIL: Trail = { puffs: 5, lifeMs: 1700, from: 0.3, reach: 0.95, width: 0.24, growth: 0.5, strength: 0.42 };
export const FOAM_TRAIL: Trail = { puffs: 9, lifeMs: 3600, from: 0.4, reach: 1.25, width: 0.13, growth: 0.24, strength: 0.6 };
/** Smaller figures, in pixels on the canvas, leave no puffs: nobody would see them. */
export const TRAIL_FROM_PIXELS = 24;

/** How often the pictures are halved at most for small figures. */
export const MAX_HALVINGS = 3;
export const MAX_CACHED_SHEETS = 70;
/** Painting a sheet takes a moment, so there is at least about a frame between two. */
export const SHEET_PAINT_PAUSE_MS = 12;

/** Real vehicles are not painted in pure faction colors, so those are mixed with a military base coat. */
export const FACTION_PAINT: Readonly<Record<FigureMedium, { readonly base: string; readonly share: number }>> = {
  land: { base: '#cfcbb4', share: 0.68 },
  air: { base: '#d3d8dc', share: 0.62 },
  sea: { base: '#cdd4d9', share: 0.5 },
};

export const FIGURE_COLORS = {
  shadow: '#000000',
  dust: '#cdbfa0',
  foam: '#e8f4f8',
  rotor: '#15181b',
  rotorBlur: '#dfe6ea',
  neutral: '#8a8f98',
} as const;

/** Grid cell of the patrol search, in map units. */
export const PATROL_CELL = 1.5;
/** How deep inside a region its patrol tracks run, as a share of its greatest depth. */
export const PATROL_DEPTHS: readonly number[] = [0.55, 0.3, 0.75];
/** The flight circles over a region or sea zone, in map units. */
export const FLIGHT_RADIUS = { min: 11, max: 42 } as const;
/** How much a flight circle may shrink, step by step, to stay clear of the neighbors. */
export const FLIGHT_SHRINK_STEPS: readonly number[] = [1, 0.85, 0.7, 0.55, 0.4];
/** How far ships circle around a sea zone's middle, in map units; the widest one that stays on water is used. */
export const SHIP_CIRCLES: readonly number[] = [26, 22, 18, 14, 10];

/** How long a frame may work on what the figures need while the map is not shown yet; the loading bar keeps moving. */
export const PREPARATION_FRAME_MS = 100;

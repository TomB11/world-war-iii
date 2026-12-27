/** Pixels per map unit of the picture the fences are painted on; about as sharp as the map itself. */
export const BORDER_SHARPNESS = 3.3;

/** Barbed wire, in map units. */
export const WIRE = {
  groundWidth: 5,
  postGap: 6,
  postHeight: 4.2,
  strands: [1.6, 3.6],
  barbGap: 1.6,
  coilRadius: 1.45,
  coilLoop: 1.5,
  coilStep: 0.16,
} as const;

export const BORDER_COLORS = {
  trench: 'rgba(20, 14, 9, 0.6)',
  ground: 'rgba(112, 90, 60, 0.6)',
  outline: 'rgba(8, 8, 9, 0.75)',
  post: '#a08c69',
  wire: '#dbe2e8',
  coil: '#b4bdc6',
  beam: '255, 242, 200',
} as const;

export const WATCHTOWER = {
  path: 'assets/ambience/watchtower.webp',
  size: 19,
  /** Where in the picture the tower stands and where its lamp is, as shares of the picture's side. */
  foot: { x: 0.394, y: 0.677 },
  lamp: { x: 0.57, y: 0.374 },
  gap: 52,
  /** A border shorter than this gets no tower. */
  minBorder: 16,
  /** Distance kept between towers of different borders. */
  minDistance: 24,
} as const;

/** What a watchtower must not cover: a region's flag with its values and units, measured from the region's position. */
export const FLAG_CLEARANCE = { left: 16, right: 30, top: 14, bottom: 34 } as const;
export const LANDMARK_CLEARANCE = 20;
export const STAR_CLEARANCE = 12;

export const SEARCHLIGHT = { reach: 34, width: 15, alpha: 0.5, swing: 1.1, swingMs: 3400, flatness: 0.75 } as const;

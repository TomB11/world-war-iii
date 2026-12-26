import { BattleWeapon } from '../../../../interfaces/battle-fx';

export interface WeaponLook {
  /** Projectiles per shot, fired one after another. */
  readonly burst: number;
  readonly burstGapMs: number;
  readonly flightMs: number;
  /** Height of the flight curve, as a fraction of the distance. */
  readonly arc: number;
  /** Length of the glowing streak, in pixels. */
  readonly streak: number;
  readonly width: number;
  readonly smokeTrail: boolean;
  /** Size of the explosion where it lands, in pixels. */
  readonly blast: number;
}

export const WEAPON_LOOKS: Readonly<Record<BattleWeapon, WeaponLook>> = {
  rifle: { burst: 5, burstGapMs: 55, flightMs: 190, arc: 0, streak: 16, width: 1.6, smokeTrail: false, blast: 9 },
  shell: { burst: 1, burstGapMs: 0, flightMs: 260, arc: 0.05, streak: 38, width: 4, smokeTrail: false, blast: 36 },
  rocket: { burst: 2, burstGapMs: 110, flightMs: 380, arc: 0.16, streak: 10, width: 3, smokeTrail: true, blast: 30 },
  torpedo: { burst: 1, burstGapMs: 0, flightMs: 480, arc: 0, streak: 14, width: 3, smokeTrail: true, blast: 38 },
  missile: { burst: 1, burstGapMs: 0, flightMs: 900, arc: 0.3, streak: 26, width: 7, smokeTrail: true, blast: 78 },
};

/** Weapon per unit id; anything not listed fires a shell. */
export const UNIT_WEAPONS: Readonly<Record<string, BattleWeapon>> = {
  infantry: 'rifle',
  'infantry-airborne': 'rifle',
  'land-transport': 'rifle',
  'aircraft-carrier': 'rifle',
  helicopter: 'rocket',
  fighter: 'rocket',
  'rocket-system': 'rocket',
  'stealth-boat': 'rocket',
  submarine: 'torpedo',
};

export const DEFAULT_WEAPON: BattleWeapon = 'shell';

/** Share of the way a missile covers before an interceptor meets it. */
export const INTERCEPT_AT = 0.62;

/** Oldest particles are dropped above this, so a huge battle never slows the board down. */
export const MAX_PARTICLES = 700;

export const MAX_SCARS = 60;

/** Canvas sharpness limit: above this the extra pixels cost more than they show. */
export const MAX_PIXEL_RATIO = 1.5;

export const FX_COLORS = {
  tracer: '#ffe3a3',
  flash: '#fff1cf',
  fire: '#ff9a3d',
  ember: '#ff5a24',
  smoke: '#6d655b',
  darkSmoke: '#2a2622',
  dirt: '#7a6040',
  spray: '#cfe9f2',
  interceptor: '#8fdcff',
} as const;

export interface GroundLook {
  /** Shown until the picture has loaded. */
  readonly color: string;
  readonly picture: string;
  /** Marks an explosion leaves behind, all the same size and with the light from the top like the picture. */
  readonly scars: readonly string[];
  readonly scarAlpha: number;
}

export const GROUND_LOOKS: Readonly<Record<'land' | 'sea', GroundLook>> = {
  land: {
    color: '#3a2f22',
    picture: 'assets/battlefield/land.webp',
    scars: ['assets/battlefield/crater-1.webp', 'assets/battlefield/crater-2.webp'],
    scarAlpha: 0.95,
  },
  sea: {
    color: '#0a2c39',
    picture: 'assets/battlefield/sea.webp',
    scars: ['assets/battlefield/foam-1.webp', 'assets/battlefield/foam-2.webp'],
    scarAlpha: 0.6,
  },
};

/** Width of a scar picture, as a multiple of the scar's radius. */
export const SCAR_PICTURE_SCALE = 5;

/** Darkens the ground, so units and text stay readable on it. */
export const GROUND_SHADE = { edge: 'rgba(4, 6, 9, 0.5)', middle: 'rgba(4, 6, 9, 0.16)' } as const;

/** How finely the seeded ground choice is spread out. */
export const RANDOM_STEPS = 1_000_000;

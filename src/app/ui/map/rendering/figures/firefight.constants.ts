import { FigureKind } from '../../../../interfaces/unit-figure';

export interface Weapon {
  readonly kind: 'burst' | 'shell' | 'rocket';
  /** From one shot, or burst, to the next. */
  readonly everyMs: number;
}

export const WEAPONS: Readonly<Record<FigureKind, Weapon>> = {
  soldier: { kind: 'burst', everyMs: 1100 },
  tank: { kind: 'shell', everyMs: 2100 },
  launcher: { kind: 'rocket', everyMs: 2600 },
  jet: { kind: 'rocket', everyMs: 1900 },
  helicopter: { kind: 'burst', everyMs: 900 },
  warship: { kind: 'shell', everyMs: 1900 },
  carrier: { kind: 'rocket', everyMs: 2800 },
  'landing-ship': { kind: 'burst', everyMs: 1500 },
  submarine: { kind: 'rocket', everyMs: 3000 },
  boat: { kind: 'burst', everyMs: 1000 },
};

export const TRACERS_PER_BURST = 3;
export const TRACER_GAP_MS = 80;
export const FLIGHT_MS = { burst: 150, shell: 260, rocket: 560 } as const;
export const MUZZLE_FLASH_MS = 80;
export const IMPACT_MS = 480;

/** Distances of a battle in front of its target, in screen pixels. */
export const BATTLE_FRONT = {
  /** From the target's flag or circle to the defenders, and from them to where the attackers get to. */
  defenders: 13,
  noMansLand: 40,
  /** Room for the plate with the units, from its middle down and to either side. */
  unitPlate: { down: 18, aside: 42 },
  /** Attackers this close to the front open fire. */
  range: 90,
  /** From one defender to the next. */
  spacing: 21,
  /** On a short arrow the front moves back towards the target, to leave the attackers this share of the way. */
  minApproach: 0.45,
} as const;
/** Defenders shown against one arrow; the others stay on their patrol. */
export const MAX_DEFENDERS_SHOWN = 3;

export const FIREFIGHT_COLORS = {
  tracer: '#ffe9a8',
  flash: '#ffd27a',
  blast: '#ff8a2a',
  smoke: '#4a4541',
  trail: '#d8d4cc',
} as const;

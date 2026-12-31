import { CYBER_DIE_TUMBLE_MS } from '../cyber/cyber-roll.constants';

/** How long each kind of moment of an AI turn stays on screen at normal speed. */
export const AI_BEAT_MS = {
  /** The camera is on its way; nothing has happened yet. */
  look: 800,
  turnStart: 700,
  purchase: 1300,
  bonus: 1200,
  cyberDie: CYBER_DIE_TUMBLE_MS,
  cyber: 1700,
  /** Long enough for the attackers to walk the whole arrow. */
  attack: 2000,
  strike: 900,
  casualty: 380,
  battleOutcome: 1500,
  regroup: 2000,
  deploy: 1400,
} as const;

/** Casualties shown one by one; the rest of a longer battle is over at once. */
export const MAX_WATCHED_CASUALTIES = 8;

/** Playback speeds the player can switch between. */
export const AI_PLAYBACK_SPEEDS: readonly number[] = [1, 2, 3];

export const AI_PLAYBACK_SPEED_STORAGE_KEY = 'wwiii-ai-playback-speed';

/** lookAt / focus target that shows the whole map. */
export const WHOLE_MAP = 'world';

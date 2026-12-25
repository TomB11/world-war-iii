import { MissileOutcome } from '../../models/region-combat.model';

/** Battle report text for a missile strike that no ground attack accompanied. */
export const STANDALONE_STRIKE_MESSAGES: Readonly<Record<MissileOutcome, string>> = {
  hit: 'Enemy forces were hit. A missile strike alone never captures, so the region keeps its owner.',
  miss: 'The missile missed. No enemy unit was destroyed.',
  intercepted: 'The missile was shot down before it reached the target.',
};

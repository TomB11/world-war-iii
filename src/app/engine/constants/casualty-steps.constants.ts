import { CombatStep } from '../../models/region-combat.model';

/** The combat steps in which the defending side gives up units. */
export const DEFENDER_CASUALTY_STEPS: readonly CombatStep[] = [
  'missileCasualty',
  'submarineSurpriseCasualty',
  'defenderCasualty',
];

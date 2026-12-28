import { CombatStep } from '../../models/region-combat.model';

/** Every step a battle can be in; the compiler reports one that is missing here. */
export const COMBAT_STEPS: Readonly<Record<CombatStep, true>> = {
  missileChoice: true,
  missileRoll: true,
  missileCasualty: true,
  submarineSurpriseRoll: true,
  submarineSurpriseCasualty: true,
  attackerRoll: true,
  defenderRoll: true,
  defenderCasualty: true,
  attackerCasualty: true,
};

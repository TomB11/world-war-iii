import { GameState } from '../../../models/game-state.model';
import { UnitDefinition } from '../../../models/unit.model';
import { Faction } from '../../../models/faction.model';
import { MissileOutcome } from '../../../models/region-combat.model';
import { RulesEngine } from '../../rules-engine';
import { rollDie } from '../../random';
import { DICE_SIDES } from '../../constants/dice.constants';
import { INTERCEPT_THRESHOLD } from '../fire-missile.constants';

export interface MissileStrikeResolution {
  readonly interceptRoll: number | null;
  readonly attackRoll: number | null;
  readonly outcome: MissileOutcome;
  readonly nextSeed: number;
}

/**
 * Shared missile hit/interception math (PROJECT_RULES.md section 15): the
 * attacker first rolls against the missile's own attack value; only on a hit,
 * and only if a defending Rocket System is present, the defender rolls to
 * intercept (<= 2 shoots the missile down). Shared by FireMissileCommand (a Rocket System's normal
 * supporting strike) and ApplyFreeMissileStrikeCommand (Solo Command Mode's
 * Threat Track bonus strike).
 */
export function resolveMissileStrike(
  seed: number,
  missileAttackValue: number,
  interceptorPresent: boolean,
): MissileStrikeResolution {
  let currentSeed = seed;
  let interceptRoll: number | null = null;
  let attackRoll: number | null = null;
  let outcome: MissileOutcome = 'miss';

  const hitRoll = rollDie(currentSeed, DICE_SIDES);
  currentSeed = hitRoll.nextSeed;
  attackRoll = hitRoll.result;
  if (hitRoll.result <= missileAttackValue) {
    outcome = 'hit';
    // Only a missile that would hit can still be shot down by a defending Rocket System.
    if (interceptorPresent) {
      const roll = rollDie(currentSeed, DICE_SIDES);
      currentSeed = roll.nextSeed;
      interceptRoll = roll.result;
      if (roll.result <= INTERCEPT_THRESHOLD) {
        outcome = 'intercepted';
      }
    }
  }

  return { interceptRoll, attackRoll, outcome, nextSeed: currentSeed };
}

/** Whether a hostile missile launcher sits in the target region, an adjacent region, or an adjacent sea zone. */
export function hasInterceptor(
  state: GameState,
  targetRegionId: string,
  playerId: string,
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  rules: RulesEngine,
  factions: Readonly<Record<string, Faction>>,
): boolean {
  const targetRegion = state.regions[targetRegionId];
  const neighborIds = new Set(targetRegion?.neighbors ?? []);
  for (const seaZone of Object.values(state.seaZones)) {
    if (seaZone.adjacentRegionIds.includes(targetRegionId)) {
      neighborIds.add(seaZone.id);
    }
  }
  return state.units.some(
    (unit) =>
      rules.isHostileTo(state, unit.ownerId, playerId, factions) &&
      (unit.regionId === targetRegionId || neighborIds.has(unit.regionId)) &&
      unitCatalog[unit.unitId]?.canDeclareMissile,
  );
}

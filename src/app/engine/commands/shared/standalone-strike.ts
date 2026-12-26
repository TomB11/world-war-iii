import { GameState } from '../../../models/game-state.model';
import { MissileOutcome } from '../../../models/region-combat.model';
import { RegionCombatResolvedEvent } from '../../../interfaces/game-events';

/**
 * Closes a missile strike that stood alone (PROJECT_RULES.md section 15): the
 * battle, its declaration and its map arrow go away. Ownership never changes,
 * even if the last defender died, because nobody entered the region.
 */
export function endStandaloneStrike(
  state: GameState,
  regionId: string,
  playerId: string,
  outcome: MissileOutcome,
): { readonly state: GameState; readonly event: RegionCombatResolvedEvent } {
  const { [regionId]: combat, ...combats } = state.combats;
  const { [regionId]: _declaration, ...missileDeclarations } = state.missileDeclarations;
  return {
    state: {
      ...state,
      combats,
      missileDeclarations,
      attackRecords: state.attackRecords.filter((record) => record.toRegionId !== regionId),
    },
    event: {
      type: 'RegionCombatResolved',
      regionId,
      attackerId: playerId,
      captured: false,
      attackerWon: outcome === 'hit',
      standaloneStrikeOutcome: outcome,
      missileResult: combat?.missileResult ?? undefined,
    },
  };
}

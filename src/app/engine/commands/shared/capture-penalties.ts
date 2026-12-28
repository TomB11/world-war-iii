import { PlayerState } from '../../../models/player.model';
import { EconomyConfig } from '../../../models/economy-config.model';
import { clamp } from '../../../core/utils/math.util';

/** The capturing player's own people only resent an attack on a neutral region; taking one from an enemy (or rebels) costs nothing. */
export function isCaptureUnpopular(previousOwnerId: string | null): boolean {
  return previousOwnerId === null;
}

/**
 * By-force capture Citizen Satisfaction penalties (PROJECT_RULES.md section
 * 5): the attacker takes a hit only for overrunning a neutral region, and
 * the previous owner (if there was one) takes a hit for losing it. Shared by
 * every command that can flip region ownership via combat (AttackCommand,
 * RemoveCasualtyCommand, UnloadUnitCommand).
 */
export function applyForceCaptureSatisfactionPenalty(
  players: readonly PlayerState[],
  attackerId: string,
  previousOwnerId: string | null,
  economyConfig: EconomyConfig,
): PlayerState[] {
  const min = economyConfig.citizenSatisfactionMin;
  const max = economyConfig.citizenSatisfactionMax;
  return players.map((candidate) => {
    if (candidate.id === attackerId && isCaptureUnpopular(previousOwnerId)) {
      return {
        ...candidate,
        citizenSatisfaction: clamp(
          candidate.citizenSatisfaction - economyConfig.captureSatisfactionPenaltyAttacker,
          min,
          max,
        ),
      };
    }
    if (previousOwnerId !== null && candidate.id === previousOwnerId) {
      return {
        ...candidate,
        citizenSatisfaction: clamp(
          candidate.citizenSatisfaction - economyConfig.captureSatisfactionPenaltyDefender,
          min,
          max,
        ),
      };
    }
    return candidate;
  });
}

/** The Citizen Satisfaction change each player actually received (after clamping), so AttackRecord can reverse it exactly. */
export function citizenSatisfactionDelta(
  before: readonly PlayerState[],
  after: readonly PlayerState[],
): Readonly<Record<string, number>> {
  const delta: Record<string, number> = {};
  for (const candidate of after) {
    const previous = before.find((player) => player.id === candidate.id);
    if (previous && previous.citizenSatisfaction !== candidate.citizenSatisfaction) {
      delta[candidate.id] = candidate.citizenSatisfaction - previous.citizenSatisfaction;
    }
  }
  return delta;
}

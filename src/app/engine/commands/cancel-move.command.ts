import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { RulesEngine } from '../rules-engine';

/** Reverses a unit's latest Tactical Moves action before the phase advances. */
export class CancelMoveCommand implements Command {
  readonly type = 'CancelMove';

  constructor(
    private readonly playerId: string,
    private readonly unitInstanceId: string,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    const reject = (reason: string): CommandResult => ({
      state,
      events: [{ type: 'MovementRejected', playerId: this.playerId, reason }],
    });

    if (state.activePlayerId !== this.playerId) {
      return reject('It is not your turn');
    }
    if (state.phase !== 'tacticalMoves') {
      return reject('Tactical moves can only be cancelled during the Tactical Moves phase');
    }

    const unit = this.rules.getUnitInstance(state, this.unitInstanceId);
    if (!unit || unit.ownerId !== this.playerId) {
      return reject(`Unknown unit "${this.unitInstanceId}"`);
    }
    const recordIndex = [...(state.tacticalMoveRecords ?? [])]
      .map((record, index) => ({ record, index }))
      .reverse()
      .find((entry) => entry.record.unitInstanceId === this.unitInstanceId)?.index;
    if (recordIndex === undefined) {
      return reject('This unit has no tactical move to cancel');
    }
    const record = state.tacticalMoveRecords[recordIndex];
    if (unit.regionId !== record.toRegionId) {
      return reject('This unit is no longer at its tactical destination');
    }

    const units = state.units.map((candidate) => {
      if (candidate.id === this.unitInstanceId) {
        return {
          ...candidate,
          regionId: record.fromRegionId,
          movesRemaining: record.movesBefore,
        };
      }
      return candidate.transportedBy === this.unitInstanceId
        ? { ...candidate, regionId: record.fromRegionId }
        : candidate;
    });
    return {
      state: {
        ...state,
        units,
        tacticalMoveRecords: state.tacticalMoveRecords.filter((_, index) => index !== recordIndex),
      },
      events: [
        {
          type: 'MoveCancelled',
          playerId: this.playerId,
          unitInstanceId: this.unitInstanceId,
          fromRegionId: record.fromRegionId,
          toRegionId: record.toRegionId,
        },
      ],
    };
  }
}

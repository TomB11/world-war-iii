import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { RulesEngine } from '../rules-engine';

/** Reverses a unit's latest move or boarding before the phase advances (RulesEngine.checkCancelMove). */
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

    const unit = this.rules.getUnitInstance(state, this.unitInstanceId);
    if (!unit || unit.ownerId !== this.playerId) {
      return reject(`Unknown unit "${this.unitInstanceId}"`);
    }
    const { record, reason } = this.rules.checkCancelMove(state, this.unitInstanceId);
    if (record === null) {
      return reject(reason);
    }
    const recordIndex = state.tacticalMoveRecords.lastIndexOf(record);

    const units = state.units.map((candidate) => {
      if (candidate.id === this.unitInstanceId) {
        return {
          ...candidate,
          regionId: record.fromRegionId,
          movesRemaining: record.movesBefore,
          transportedBy: record.boardedTransportId === undefined ? candidate.transportedBy : null,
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

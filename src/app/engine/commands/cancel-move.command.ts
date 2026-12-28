import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { UnitDefinition } from '../../models/unit.model';
import { RulesEngine } from '../rules-engine';

/**
 * Reverses a unit's latest move, boarding or peaceful landing before the phase
 * advances (RulesEngine.checkCancelMove). A unit that landed goes back on
 * board, wherever its ship is now.
 */
export class CancelMoveCommand implements Command {
  readonly type = 'CancelMove';

  constructor(
    private readonly playerId: string,
    private readonly unitInstanceId: string,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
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
    const { record, reason } = this.rules.checkCancelMove(state, this.unitInstanceId, this.unitCatalog);
    if (record === null) {
      return reject(reason);
    }
    const recordIndex = state.tacticalMoveRecords.lastIndexOf(record);
    const leftShip =
      record.leftTransportId === undefined ? null : this.rules.getUnitInstance(state, record.leftTransportId);
    const returnRegionId = leftShip?.regionId ?? record.fromRegionId;

    const units = state.units.map((candidate) => {
      if (candidate.id === this.unitInstanceId) {
        return {
          ...candidate,
          regionId: returnRegionId,
          movesRemaining: record.movesBefore,
          transportedBy: leftShip?.id ?? null,
        };
      }
      return candidate.transportedBy === this.unitInstanceId
        ? { ...candidate, regionId: returnRegionId }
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
          fromRegionId: returnRegionId,
          toRegionId: record.toRegionId,
        },
      ],
    };
  }
}

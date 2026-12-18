import { Command, CommandResult } from '../../interfaces/command';
import { GameEngineEvent } from '../../interfaces/game-events';
import { Faction } from '../../models/faction.model';
import { GameState } from '../../models/game-state.model';
import { UnitDefinition } from '../../models/unit.model';
import { RulesEngine } from '../rules-engine';
import { MoveUnitCommand } from './move-unit.command';

/** Moves several selected unit instances as one deterministic map action. */
export class MoveUnitsCommand implements Command {
  readonly type = 'MoveUnits';

  constructor(
    private readonly playerId: string,
    private readonly unitInstanceIds: readonly string[],
    private readonly destinationRegionId: string,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
    private readonly factions: Readonly<Record<string, Faction>>,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    const ids = [...new Set(this.unitInstanceIds)];
    if (ids.length === 0) {
      return {
        state,
        events: [{ type: 'MovementRejected', playerId: this.playerId, reason: 'Select at least one unit to move' }],
      };
    }

    let nextState = state;
    const events: GameEngineEvent[] = [];
    for (const unitInstanceId of ids) {
      const result = new MoveUnitCommand(
        this.playerId,
        unitInstanceId,
        this.destinationRegionId,
        this.unitCatalog,
        this.factions,
        this.rules,
      ).execute(nextState);
      if (result.state === nextState) {
        return { state, events: result.events };
      }
      nextState = result.state;
      events.push(...result.events);
    }
    return { state: nextState, events };
  }
}

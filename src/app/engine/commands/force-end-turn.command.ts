import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { UnitDefinition } from '../../models/unit.model';
import { Faction } from '../../models/faction.model';
import { EconomyConfig } from '../../models/economy-config.model';
import { RulesEngine } from '../rules-engine';
import { EndTurnCommand } from './end-turn.command';

/**
 * Ends the active player's turn from ANY phase, dropping battles still open.
 * Not a move anyone may choose: it is the safety net for an AI turn that can no
 * longer progress (AiTurnService), where EndTurnCommand would refuse because
 * the turn never reached 'collectIncome'. Units stay where they are; the rest
 * of the turn change is EndTurnCommand's.
 */
export class ForceEndTurnCommand implements Command {
  readonly type = 'ForceEndTurn';

  constructor(
    private readonly playerId: string,
    private readonly economyConfig: EconomyConfig,
    private readonly factions: Readonly<Record<string, Faction>>,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    if (state.activePlayerId !== this.playerId) {
      return { state, events: [] };
    }
    const closedState: GameState = {
      ...state,
      phase: 'collectIncome',
      combats: {},
      // Same as AdvancePhaseCommand on the way into Collect Income.
      sabotagedRegionIds: state.sabotagedRegionIds.filter(
        (regionId) => state.regions[regionId]?.ownerId !== this.playerId,
      ),
    };
    const result = new EndTurnCommand(
      this.playerId,
      this.economyConfig,
      this.factions,
      this.unitCatalog,
      this.rules,
    ).execute(closedState);
    // Nobody to hand over to: leave the game as it was.
    return result.state === closedState ? { state, events: [] } : result;
  }
}

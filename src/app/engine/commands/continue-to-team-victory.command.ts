import { Command, CommandResult } from '../../interfaces/command';
import { EconomyConfig } from '../../models/economy-config.model';
import { Faction } from '../../models/faction.model';
import { GameState } from '../../models/game-state.model';
import { RulesEngine } from '../rules-engine';

/**
 * The player's choice to play on after a faction's solo win (PROJECT_RULES.txt
 * section 2): from here on only a team victory ends this game. Does nothing
 * unless a solo win is what is currently stopping the game.
 */
export class ContinueToTeamVictoryCommand implements Command {
  readonly type = 'ContinueToTeamVictory';

  constructor(
    private readonly economyConfig: EconomyConfig,
    private readonly factions: Readonly<Record<string, Faction>>,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    if (this.rules.getVictoryStatus(state, this.economyConfig, this.factions)?.type !== 'solo') {
      return { state, events: [] };
    }
    return { state: { ...state, teamVictoryOnly: true }, events: [] };
  }
}

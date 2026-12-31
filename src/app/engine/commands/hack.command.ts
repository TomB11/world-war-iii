import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { GameEngineEvent } from '../../interfaces/game-events';
import { EconomyConfig } from '../../models/economy-config.model';
import { Faction } from '../../models/faction.model';
import { RulesEngine } from '../rules-engine';
import { resolveHack } from './shared/hack-resolution';

/**
 * Hacking (PROJECT_RULES.md section 6): during the Cyber Attack Phase,
 * spend economyConfig.cyberAttackCost (flat, regardless of outcome) to
 * roll a d6 against the attacker's own Hack Level. On a roll <= that
 * level, the hack succeeds: economyConfig.hackLootDice more d6 are
 * rolled, and their sum transfers from their treasury to the attacker's (clamped to what
 * the target actually has).
 */
export class HackCommand implements Command {
  readonly type = 'Hack';

  constructor(
    private readonly playerId: string,
    private readonly targetPlayerId: string,
    private readonly economyConfig: EconomyConfig,
    private readonly factions: Readonly<Record<string, Faction>>,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    const reject = (reason: string): CommandResult => ({
      state,
      events: [{ type: 'CyberAttackRejected', playerId: this.playerId, reason }],
    });

    if (state.phase !== 'cyberAttack') {
      return reject('Hacking is only allowed during the Cyber Attack Phase');
    }
    if (state.activePlayerId !== this.playerId) {
      return reject('It is not your turn');
    }
    if (this.targetPlayerId === this.playerId) {
      return reject('You cannot hack yourself');
    }

    const attacker = this.rules.getPlayer(state, this.playerId);
    if (!attacker) {
      return reject(`Unknown player "${this.playerId}"`);
    }
    if (attacker.hasUsedCyberAttackThisTurn) {
      return reject('You already used your Cyber Attack action this turn');
    }
    const target = this.rules.getPlayer(state, this.targetPlayerId);
    if (!target) {
      return reject(`Unknown target "${this.targetPlayerId}"`);
    }
    if (!this.rules.isHostileTo(state, this.targetPlayerId, this.playerId, this.factions)) {
      return reject('You cannot hack a teammate (PROJECT_RULES.md section 2)');
    }
    if (attacker.treasury < this.economyConfig.cyberAttackCost) {
      return reject(`Not enough treasury (have ${attacker.treasury}, need ${this.economyConfig.cyberAttackCost})`);
    }

    const resolution = resolveHack(state.randomSeed, attacker.hackLevel, target.treasury, this.economyConfig.hackLootDice);

    const cost = this.economyConfig.cyberAttackCost;
    const nextPlayers = state.players.map((candidate) => {
      if (candidate.id === this.playerId) {
        return {
          ...candidate,
          treasury: candidate.treasury - cost + resolution.moneyStolen,
          hasUsedCyberAttackThisTurn: true,
        };
      }
      if (candidate.id === this.targetPlayerId) {
        return { ...candidate, treasury: candidate.treasury - resolution.moneyStolen };
      }
      return candidate;
    });

    const events: readonly GameEngineEvent[] = [
      {
        type: 'HackResolved',
        playerId: this.playerId,
        targetPlayerId: this.targetPlayerId,
        attackRoll: resolution.attackRoll,
        succeeded: resolution.succeeded,
        moneyStolen: resolution.moneyStolen,
      },
    ];
    return { state: { ...state, players: nextPlayers, randomSeed: resolution.nextSeed }, events };
  }
}

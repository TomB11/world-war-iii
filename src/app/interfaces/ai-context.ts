import { EconomyConfig } from '../models/economy-config.model';
import { Faction } from '../models/faction.model';
import { GameState } from '../models/game-state.model';
import { UnitDefinition } from '../models/unit.model';
import { AiDoctrineTuning, AiStrategyData } from '../models/ai-strategy.model';
import { BattleOdds } from '../engine/ai/battle-odds';
import { RulesEngine } from '../engine/rules-engine';

/** Everything one AI decision reads. Built fresh for every decision, since the state changes after each action. */
export interface AiContext {
  readonly state: GameState;
  readonly playerId: string;
  readonly unitCatalog: Readonly<Record<string, UnitDefinition>>;
  readonly factions: Readonly<Record<string, Faction>>;
  readonly economyConfig: EconomyConfig;
  readonly strategy: AiStrategyData;
  readonly doctrine: AiDoctrineTuning;
  readonly rules: RulesEngine;
  readonly odds: BattleOdds;
  /** Whether this game's difficulty lets the AI sabotage factories (AiDifficultyPreset.sabotageEnabled). */
  readonly canSabotage: boolean;
}

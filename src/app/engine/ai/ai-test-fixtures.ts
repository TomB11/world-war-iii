import { AiContext } from '../../interfaces/ai-context';
import { AiDoctrine } from '../../models/ai-config.model';
import { GameState } from '../../models/game-state.model';
import { AiStrategyData } from '../../models/ai-strategy.model';
import { UnitDefinition } from '../../models/unit.model';
import strategyJson from '../../data/ai-strategy.json';
import unitsJson from '../../data/units.json';
import { RulesEngine } from '../rules-engine';
import { faction, TEST_ECONOMY_CONFIG } from '../test-fixtures';
import { BattleOdds } from './battle-odds';

/** The real unit catalog and strategy weights, so these specs also guard data/ai-strategy.json against a tuning that breaks basic behaviour. */
export const AI_TEST_UNITS: Readonly<Record<string, UnitDefinition>> = Object.fromEntries(
  (unitsJson.units as readonly UnitDefinition[]).map((unit) => [unit.id, unit]),
);
const STRATEGY: AiStrategyData = strategyJson;

/** p1 (the AI) and p2 are teammates; p3 and p4 are the enemy. Capitals are regions named `<id>-capital`. */
export function aiContext(state: GameState, doctrine: AiDoctrine = 'cyberState'): AiContext {
  const member = (id: string, teamId: string) => faction({ id, teamId, capitalRegionId: `${id}-capital` });
  return {
    state: {
      ...state,
      aiConfig: { doctrine, difficulty: 'nightmare', aiFactionIds: ['p1'], threatLevel: 0, totalWarActive: false },
    },
    playerId: 'p1',
    unitCatalog: AI_TEST_UNITS,
    factions: { p1: member('p1', 'a'), p2: member('p2', 'a'), p3: member('p3', 'b'), p4: member('p4', 'b') },
    economyConfig: { ...TEST_ECONOMY_CONFIG, cyberAttackCost: 3 },
    strategy: STRATEGY,
    doctrine: STRATEGY.doctrines[doctrine],
    rules: new RulesEngine(),
    odds: new BattleOdds(AI_TEST_UNITS),
    canSabotage: true,
  };
}

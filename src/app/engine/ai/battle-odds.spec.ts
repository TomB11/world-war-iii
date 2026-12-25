import { AI_TEST_UNITS } from './ai-test-fixtures';
import { BattleOdds } from './battle-odds';

describe('BattleOdds', () => {
  it('lets missiles destroy the cheapest defenders before the battle', () => {
    const odds = new BattleOdds(AI_TEST_UNITS);
    const tank = { unitId: 'tank' };
    const infantry = { unitId: 'infantry' };
    expect(odds.forecastAfterStrikes([tank], [infantry], true, [1]).winChance).toBe(1);
    expect(odds.forecastAfterStrikes([tank], [tank, infantry], true, [1]).winChance).toBeCloseTo(
      odds.forecast([tank], [tank], true).winChance,
    );
    const alone = odds.forecastAfterStrikes([], [infantry], true, [0.5]);
    expect(alone).toEqual({ winChance: 0, attackerLoss: 0, defenderLoss: AI_TEST_UNITS['infantry'].cost / 2 });
  });

  const odds = new BattleOdds(AI_TEST_UNITS);
  const army = (...unitIds: string[]) => unitIds.map((unitId) => ({ unitId }));

  it('computes the exact chance of a one-on-one fight', () => {
    // Infantry hits on 1 attacking and on 1-2 defending: (1/6 * 4/6) / (1 - 5/6 * 4/6) = 0.25.
    expect(odds.forecast(army('infantry'), army('infantry'), true).winChance).toBeCloseTo(0.25, 10);
  });

  it('wins an undefended place for certain, but only with a unit that can hold ground', () => {
    expect(odds.forecast(army('infantry'), [], true).winChance).toBe(1);
    expect(odds.forecast(army('helicopter'), [], true).winChance).toBe(0);
    expect(odds.forecast(army('helicopter'), army('infantry'), true).winChance).toBe(0);
  });

  it('improves with every unit added and reports the losses to expect', () => {
    const two = odds.forecast(army('tank', 'tank'), army('infantry', 'infantry'), true);
    const four = odds.forecast(army('tank', 'tank', 'tank', 'tank'), army('infantry', 'infantry'), true);
    expect(four.winChance).toBeGreaterThan(two.winChance);
    expect(four.winChance).toBeLessThan(1);
    expect(four.defenderLoss).toBeLessThanOrEqual(10);
    expect(four.attackerLoss).toBeGreaterThan(0);
  });

  it('never wins when nobody on the attacking side can hit', () => {
    expect(odds.forecast(army('rocket-system'), army('infantry'), true).winChance).toBe(0);
  });
});

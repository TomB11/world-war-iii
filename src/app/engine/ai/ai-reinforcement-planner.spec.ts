import { GameState } from '../../models/game-state.model';
import { player, region, testState, unitInstance } from '../test-fixtures';
import { AiReinforcementPlanner } from './ai-reinforcement-planner';
import { AI_TEST_UNITS, aiContext } from './ai-test-fixtures';

describe('AiReinforcementPlanner', () => {
  const regions = {
    // Listed first on purpose: the old AI dropped every new unit into the first legal region.
    remote: region({ id: 'remote', ownerId: 'p1', factory: 6 }),
    'p1-capital': region({ id: 'p1-capital', ownerId: 'p1', value: 6, factory: 6, neighbors: ['enemy'] }),
    enemy: region({ id: 'enemy', ownerId: 'p3', value: 3, neighbors: ['p1-capital'] }),
  };
  const enemyArmy = Array.from({ length: 5 }, (_, index) =>
    unitInstance({ id: `e${index}`, unitId: 'tank', ownerId: 'p3', regionId: 'enemy' }),
  );
  const planner = (overrides: Partial<Parameters<typeof player>[0]>, state: Partial<GameState> = {}) =>
    new AiReinforcementPlanner(
      aiContext(
        testState({
          phase: 'buyUnits',
          regions,
          units: enemyArmy,
          players: [player({ id: 'p1', ...overrides }), player({ id: 'p3' })],
          ...state,
        }),
      ),
    );
  const cost = (unitIds: readonly string[]): number =>
    unitIds.reduce((total, unitId) => total + AI_TEST_UNITS[unitId].cost, 0);

  it('spends its money on defenders when the capital is threatened, keeping the price of a cyber action', () => {
    const plan = planner({ treasury: 40 }).planPurchases();
    expect(plan.unitIds.length).toBeGreaterThanOrEqual(3);
    expect(cost(plan.unitIds) + plan.publicSpending).toBeLessThanOrEqual(37);
  });

  describe('missiles', () => {
    const launcher = (id: string) => unitInstance({ id, unitId: 'rocket-system', ownerId: 'p1', regionId: 'p1-capital' });
    const guards = Array.from({ length: 12 }, (_, index) =>
      unitInstance({ id: `g${index}`, unitId: 'infantry', ownerId: 'p1', regionId: 'p1-capital' }),
    );
    const missilesBought = (units: GameState['units'], reserve: Parameters<typeof player>[0]['reserve'] = []): number =>
      planner({ treasury: 200, citizenSatisfaction: 60, reserve }, { units })
        .planPurchases()
        .unitIds.filter((unitId) => AI_TEST_UNITS[unitId].category === 'missile').length;

    it('are bought when a launcher can reach an enemy, at most one per launcher', () => {
      expect(missilesBought([...enemyArmy, ...guards, launcher('r1')])).toBe(1);
    });

    it('are not bought without a launcher, or while an unused one is waiting for it', () => {
      expect(missilesBought([...enemyArmy, ...guards])).toBe(0);
      expect(missilesBought([...enemyArmy, ...guards, launcher('r1')], [{ unitId: 'missile-a', quantity: 1 }])).toBe(0);
    });
  });

  it('buys no more than its factories can place', () => {
    const plan = planner({ treasury: 500 }).planPurchases();
    expect(plan.unitIds.length).toBeLessThanOrEqual(12);
  });

  it('pays its way out of the rebellion zone before anything else', () => {
    const plan = planner({ treasury: 20, citizenSatisfaction: 5 }).planPurchases();
    expect(plan.publicSpending).toBeGreaterThanOrEqual(16);
  });

  it('buys no units while the capital is lost', () => {
    const lost = { ...regions, 'p1-capital': { ...regions['p1-capital'], ownerId: 'p3' } };
    expect(planner({ treasury: 100 }, { regions: lost }).planPurchases().unitIds).toEqual([]);
  });

  it('places the Reserve at the threatened capital instead of the first region on the list', () => {
    const placements = planner(
      { reserve: [{ unitId: 'infantry', quantity: 3 }] },
      { phase: 'placeNewUnits' },
    ).planPlacements();
    expect(placements).toEqual(Array(3).fill({ unitId: 'infantry', destinationId: 'p1-capital' }));
  });

  it('never plans to use a sabotaged factory', () => {
    const placements = planner(
      { reserve: [{ unitId: 'infantry', quantity: 1 }] },
      { phase: 'placeNewUnits', sabotagedRegionIds: ['p1-capital'] },
    ).planPlacements();
    expect(placements).toEqual([{ unitId: 'infantry', destinationId: 'remote' }]);
  });

  it('buys a transport for troops stuck on an island with a target overseas', () => {
    const plan = planner(
      { treasury: 60, citizenSatisfaction: 60 },
      {
        regions: {
          'p1-capital': region({ id: 'p1-capital', ownerId: 'p1', value: 6, factory: 6 }),
          coast: region({ id: 'coast', ownerId: 'p3', value: 5 }),
        },
        seaZones: {
          sea: { id: 'sea', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: ['p1-capital', 'coast'] },
        },
        units: Array.from({ length: 7 }, (_, index) =>
          unitInstance({ id: `i${index}`, unitId: 'infantry', ownerId: 'p1', regionId: 'p1-capital' }),
        ),
      },
    ).planPurchases();
    expect(plan.unitIds).toContain('land-transport');
  });
});

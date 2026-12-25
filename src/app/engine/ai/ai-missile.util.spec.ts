import { GameState } from '../../models/game-state.model';
import { player, region, testState, unitInstance } from '../test-fixtures';
import { bestStrike, declaredStrikeChances, pickMissile } from './ai-missile.util';
import { aiContext } from './ai-test-fixtures';

describe('AI missile strikes', () => {
  const context = (overrides: Partial<GameState> = {}, reserve = [{ unitId: 'missile-a', quantity: 1 }]) =>
    aiContext(
      testState({
        phase: 'attackMoves',
        players: [player({ id: 'p1', reserve }), player({ id: 'p2' }), player({ id: 'p3' })],
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['ally', 'neutral', 'weak', 'strong'] }),
          ally: region({ id: 'ally', ownerId: 'p2', neighbors: ['home'] }),
          neutral: region({ id: 'neutral', ownerId: null, neighbors: ['home'] }),
          weak: region({ id: 'weak', ownerId: 'p3', neighbors: ['home'] }),
          strong: region({ id: 'strong', ownerId: 'p3', neighbors: ['home'] }),
        },
        units: [
          unitInstance({ id: 'rocket', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }),
          unitInstance({ id: 'a', unitId: 'tank', ownerId: 'p2', regionId: 'ally' }),
          unitInstance({ id: 'n', unitId: 'tank', ownerId: 'neutral-army', regionId: 'neutral' }),
          unitInstance({ id: 'w', unitId: 'infantry', ownerId: 'p3', regionId: 'weak' }),
          unitInstance({ id: 's', unitId: 'tank', ownerId: 'p3', regionId: 'strong' }),
        ],
        ...overrides,
      }),
    );

  it('hits the enemy region where the loss hurts most, never a teammate or a neutral', () => {
    expect(bestStrike(context())).toEqual(jasmine.objectContaining({ launcherId: 'rocket', targetId: 'strong' }));
  });

  it('plans nothing without a missile that is still free', () => {
    expect(bestStrike(context({}, []))).toBeNull();
    expect(bestStrike(context({ missileDeclarations: { weak: ['rocket'] } }))).toBeNull();
  });

  it('counts every declared strike on a region', () => {
    const units = ['r1', 'r2'].map((id) => unitInstance({ id, unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }));
    const declared = context({ units, missileDeclarations: { strong: ['r1', 'r2'] } }, [{ unitId: 'missile-a', quantity: 2 }]);
    expect(declaredStrikeChances(declared, 'strong')).toEqual([1 / 3, 1 / 3]);
    expect(declaredStrikeChances(declared, 'weak')).toEqual([]);
  });

  it('fires the strongest missile first', () => {
    const mixed = [{ unitId: 'missile-a', quantity: 2 }, { unitId: 'missile-b', quantity: 1 }];
    expect(pickMissile(context({}, mixed))).toBe('missile-b');
    expect(pickMissile(context({}, []))).toBeNull();
  });
});

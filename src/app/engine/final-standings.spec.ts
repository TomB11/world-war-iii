import { finalStandings } from './final-standings';
import { faction, player, region, testState } from './test-fixtures';

describe('finalStandings', () => {
  const factions = {
    a: faction({ id: 'a', teamId: 'west' }),
    b: faction({ id: 'b', teamId: 'west' }),
    c: faction({ id: 'c', teamId: 'east' }),
  };

  it('adds up regions with and without a star and the treasury', () => {
    const state = testState({
      players: [player({ id: 'a', treasury: 7 })],
      regions: {
        r1: region({ id: 'r1', ownerId: 'a', isVictoryStar: true }),
        r2: region({ id: 'r2', ownerId: 'a' }),
        r3: region({ id: 'r3', ownerId: 'a' }),
        r4: region({ id: 'r4', ownerId: null, isVictoryStar: true }),
      },
    });
    expect(finalStandings(state, factions)).toEqual([
      { playerId: 'a', starRegions: 1, otherRegions: 2, treasury: 7, score: 10, overallRank: 1, allianceRank: 1 },
    ]);
  });

  it('ranks factions overall and within their alliance, best first', () => {
    const state = testState({
      players: [player({ id: 'a', treasury: 5 }), player({ id: 'b', treasury: 20 }), player({ id: 'c', treasury: 10 })],
    });
    expect(finalStandings(state, factions).map((s) => [s.playerId, s.overallRank, s.allianceRank])).toEqual([
      ['b', 1, 1],
      ['c', 2, 1],
      ['a', 3, 2],
    ]);
  });

  it('gives equal scores the same place', () => {
    const state = testState({
      players: [player({ id: 'a', treasury: 5 }), player({ id: 'b', treasury: 9 }), player({ id: 'c', treasury: 9 })],
    });
    expect(finalStandings(state, factions).map((s) => s.overallRank)).toEqual([1, 1, 3]);
  });
});

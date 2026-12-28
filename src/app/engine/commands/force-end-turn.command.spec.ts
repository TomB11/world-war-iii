import { GameState } from '../../models/game-state.model';
import { faction, player, region, testState, TEST_ECONOMY_CONFIG, unitInstance } from '../test-fixtures';
import { RulesEngine } from '../rules-engine';
import { ForceEndTurnCommand } from './force-end-turn.command';

describe('ForceEndTurnCommand', () => {
  const factions = {
    p1: faction({ id: 'p1', teamId: 't1' }),
    p2: faction({ id: 'p2', teamId: 't2' }),
  };

  function stuckState(overrides: Partial<GameState> = {}): GameState {
    const state = testState({
      phase: 'attack',
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      regions: {
        mine: region({ id: 'mine', ownerId: 'p1', value: 3 }),
        theirs: region({ id: 'theirs', ownerId: 'p2' }),
      },
      units: [
        unitInstance({ id: 'a', unitId: 'infantry', ownerId: 'p1', regionId: 'theirs' }),
        unitInstance({ id: 'd', unitId: 'infantry', ownerId: 'p2', regionId: 'theirs' }),
      ],
      sabotagedRegionIds: ['mine', 'theirs'],
      ...overrides,
    });
    return { ...state, combats: { theirs: new RulesEngine().createInitialCombat(state, 'theirs', 'p1', {}, factions) } };
  }

  const run = (state: GameState, playerId = 'p1') =>
    new ForceEndTurnCommand(playerId, TEST_ECONOMY_CONFIG, factions, {}).execute(state);

  it('hands an unfinished attack phase over to the next player and pays the income', () => {
    const state = stuckState();
    const { state: next, events } = run(state);

    expect(next.activePlayerId).toBe('p2');
    expect(next.phase).toBe('buyUnits');
    expect(next.combats).toEqual({});
    expect(next.units).toEqual(state.units);
    expect(next.players[0].treasury).toBe(3);
    expect(next.sabotagedRegionIds).toEqual(['theirs']);
    expect(events.some(({ type }) => type === 'TurnEnded')).toBe(true);
  });

  it('changes nothing for a player who is not on turn', () => {
    const state = stuckState();
    expect(run(state, 'p2')).toEqual({ state, events: [] });
  });

  it('changes nothing when nobody else is left to play', () => {
    const state = stuckState({ players: [player({ id: 'p1' }), player({ id: 'p2', isEliminated: true })] });
    expect(run(state).state).toBe(state);
  });
});

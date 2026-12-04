import { CancelMoveCommand } from './cancel-move.command';
import { MoveUnitCommand } from './move-unit.command';
import { region, testState, unitDef, unitInstance } from '../test-fixtures';

describe('CancelMoveCommand', () => {
  const catalog = {
    infantry: unitDef({ id: 'infantry', category: 'land', movement: 2 }),
  };

  it('returns a tactical unit and its movement points to the previous location', () => {
    const state = testState({
      phase: 'tacticalMoves',
      activePlayerId: 'p1',
      regions: {
        home: region({ id: 'home', ownerId: 'p1', neighbors: ['outpost'] }),
        outpost: region({ id: 'outpost', ownerId: 'p1', neighbors: ['home'] }),
      },
      units: [
        unitInstance({
          id: 'inf-1',
          unitId: 'infantry',
          ownerId: 'p1',
          regionId: 'home',
          movesRemaining: 2,
        }),
      ],
    });

    const moved = new MoveUnitCommand('p1', 'inf-1', 'outpost', catalog, {}).execute(state).state;
    const result = new CancelMoveCommand('p1', 'inf-1').execute(moved);

    expect(result.state.units[0]).toEqual(state.units[0]);
    expect(result.state.tacticalMoveRecords).toEqual([]);
    expect(result.events).toEqual([
      {
        type: 'MoveCancelled',
        playerId: 'p1',
        unitInstanceId: 'inf-1',
        fromRegionId: 'home',
        toRegionId: 'outpost',
      },
    ]);
  });

  it('rejects cancellation after the tactical phase ends', () => {
    const state = testState({
      phase: 'placeNewUnits',
      activePlayerId: 'p1',
      tacticalMoveRecords: [
        { unitInstanceId: 'inf-1', fromRegionId: 'home', toRegionId: 'outpost', movesBefore: 2 },
      ],
      units: [unitInstance({ id: 'inf-1', unitId: 'infantry', ownerId: 'p1', regionId: 'outpost' })],
    });

    const result = new CancelMoveCommand('p1', 'inf-1').execute(state);

    expect(result.state).toBe(state);
    expect(result.events[0]?.type).toBe('MovementRejected');
  });
});

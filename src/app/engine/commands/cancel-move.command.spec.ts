import { CancelMoveCommand } from './cancel-move.command';
import { AttackCommand } from './attack.command';
import { CancelAttackCommand } from './cancel-attack.command';
import { LoadUnitCommand } from './load-unit.command';
import { UnloadUnitCommand } from './unload-unit.command';
import { MoveUnitCommand } from './move-unit.command';
import { GameState } from '../../models/game-state.model';
import { region, testState, TEST_ECONOMY_CONFIG, unitDef, unitInstance } from '../test-fixtures';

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
    const result = new CancelMoveCommand('p1', 'inf-1', catalog).execute(moved);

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

    const result = new CancelMoveCommand('p1', 'inf-1', catalog).execute(state);

    expect(result.state).toBe(state);
    expect(result.events[0]?.type).toBe('MovementRejected');
  });

  describe('boarding', () => {
    const ships = {
      helicopter: unitDef({ id: 'helicopter', category: 'air', movement: 3 }),
      carrier: unitDef({ id: 'carrier', category: 'naval', attack: 1, movement: 2, transportCapacity: 1, transportAirCapacity: 1 }),
    };
    /** coast - near (sea) - far (sea). */
    const boardingState = (phase: GameState['phase']): GameState =>
      testState({
        phase,
        regions: { coast: region({ id: 'coast', ownerId: 'p1' }) },
        seaZones: {
          near: { id: 'near', label: '1', position: { x: 0, y: 0 }, neighbors: ['far'], adjacentRegionIds: ['coast'] },
          far: { id: 'far', label: '2', position: { x: 0, y: 0 }, neighbors: ['near'], adjacentRegionIds: [] },
        },
        units: [
          unitInstance({ id: 'heli', unitId: 'helicopter', ownerId: 'p1', regionId: 'coast', movesRemaining: 3 }),
          unitInstance({ id: 'ship', unitId: 'carrier', ownerId: 'p1', regionId: 'far', movesRemaining: 2 }),
        ],
      });
    const board = (state: GameState) => new LoadUnitCommand('p1', 'heli', 'ship', ships, {}).execute(state).state;
    const sail = (state: GameState, to: string) => new MoveUnitCommand('p1', 'ship', to, ships, {}).execute(state).state;
    const cancel = (state: GameState, id: string) => new CancelMoveCommand('p1', id, ships).execute(state);

    for (const phase of ['attackMoves', 'tacticalMoves'] as const) {
      it(`takes a unit off the ship again and gives back the movement it flew (${phase})`, () => {
        const state = boardingState(phase);
        const boarded = board(state);
        expect(boarded.units[0]).toEqual(jasmine.objectContaining({ transportedBy: 'ship', regionId: 'far', movesRemaining: 1 }));

        const result = cancel(boarded, 'heli');

        expect(result.events[0]?.type).toBe('MoveCancelled');
        expect(result.state.units).toEqual(state.units);
        expect(result.state.tacticalMoveRecords).toEqual([]);
      });
    }

    it('takes a ship that sailed during Attack Moves back with everyone aboard', () => {
      const boarded = board(boardingState('attackMoves'));
      const result = cancel(sail(boarded, 'near'), 'ship');

      expect(result.events[0]?.type).toBe('MoveCancelled');
      expect(result.state).toEqual(boarded);
    });

    describe('after a passenger left the ship', () => {
      const leave = (state: GameState, to: string) =>
        new UnloadUnitCommand('p1', 'heli', to, ships, TEST_ECONOMY_CONFIG, {}).execute(state).state;
      const sailedWithHeli = (phase: GameState['phase']) => sail(board(boardingState(phase)), 'near');

      it('puts a unit that landed peacefully back on board, wherever the ship is now', () => {
        const sailed = sailedWithHeli('tacticalMoves');
        const landed = leave(sailed, 'coast');
        expect(landed.units[0]).toEqual(jasmine.objectContaining({ regionId: 'coast', transportedBy: null }));
        expect(cancel(landed, 'heli').state).toEqual(sailed);

        const sailedOn = sail(landed, 'far');
        expect(cancel(sailedOn, 'heli').state.units[0]).toEqual(
          jasmine.objectContaining({ regionId: 'far', transportedBy: 'ship', movesRemaining: 1 }),
        );
      });

      it('does not take the ship back until the landing is cancelled', () => {
        const landed = leave(sailedWithHeli('tacticalMoves'), 'coast');
        expect(cancel(landed, 'ship').state).toBe(landed);
        expect(cancel(cancel(landed, 'heli').state, 'ship').events[0]?.type).toBe('MoveCancelled');
      });

      it('keeps a unit ashore when another took its place on the ship', () => {
        const landed = leave(sailedWithHeli('tacticalMoves'), 'coast');
        const replacement = unitInstance({ id: 'heli-2', unitId: 'helicopter', ownerId: 'p1', regionId: 'near', transportedBy: 'ship' });
        const full = { ...landed, units: [...landed.units, replacement] };
        expect(cancel(full, 'heli').state).toBe(full);
      });

      it('does not take the ship back until attacks launched from it are cancelled', () => {
        const sailed = sailedWithHeli('attackMoves');
        const enemy = unitInstance({ id: 'enemy', unitId: 'helicopter', ownerId: 'p2', regionId: 'island' });
        const attacked = leave(
          {
            ...sailed,
            regions: { ...sailed.regions, island: region({ id: 'island', ownerId: 'p2' }) },
            seaZones: { ...sailed.seaZones, near: { ...sailed.seaZones['near'], adjacentRegionIds: ['coast', 'island'] } },
            units: [...sailed.units, enemy],
          },
          'island',
        );
        expect(attacked.attackRecords.length).toBe(1);
        expect(cancel(attacked, 'ship').state).toBe(attacked);

        const recalled = new CancelAttackCommand('p1', 'heli', ships, TEST_ECONOMY_CONFIG).execute(attacked).state;
        expect(cancel(recalled, 'ship').events[0]?.type).toBe('MoveCancelled');
      });

      it('does not take the ship back while a missile declared aboard stands', () => {
        const sailed = sailedWithHeli('attackMoves');
        const declared: GameState = {
          ...sailed,
          attackRecords: [
            { kind: 'missile', unitInstanceId: 'heli', fromRegionId: 'near', toRegionId: 'island', movesBefore: 1, hadFoughtBefore: false },
          ],
        };
        expect(cancel(declared, 'ship').state).toBe(declared);
      });
    });

    it('waits until the ship is back where the unit boarded', () => {
      const sailed = sail(board(boardingState('tacticalMoves')), 'near');
      expect(cancel(sailed, 'heli').events[0]?.type).toBe('MovementRejected');

      const returned = cancel(sailed, 'ship').state;
      expect(cancel(returned, 'heli').state.units).toEqual(boardingState('tacticalMoves').units);
    });

    it('does not take a ship back with units that boarded after it sailed', () => {
      const boarded = board(sail(boardingState('tacticalMoves'), 'near'));
      expect(cancel(boarded, 'ship').state).toBe(boarded);

      expect(cancel(cancel(boarded, 'heli').state, 'ship').state.units).toEqual(boardingState('tacticalMoves').units);
    });

    it('does not take back a ship\'s attack with units that boarded after it', () => {
      const start = boardingState('attackMoves');
      const enemy = unitInstance({ id: 'enemy', unitId: 'carrier', ownerId: 'p2', regionId: 'near' });
      const attacked = new AttackCommand('p1', 'ship', 'near', ships, TEST_ECONOMY_CONFIG, {}).execute({
        ...start,
        units: [...start.units, enemy],
      }).state;
      const boarded = board(attacked);
      const cancelAttack = (state: GameState) =>
        new CancelAttackCommand('p1', 'ship', ships, TEST_ECONOMY_CONFIG).execute(state).events[0]?.type;

      expect(boarded.units[0].transportedBy).toBe('ship');
      expect(cancelAttack(boarded)).toBe('MovementRejected');
      expect(cancelAttack(cancel(boarded, 'heli').state)).toBe('AttackCancelled');
    });
  });
});

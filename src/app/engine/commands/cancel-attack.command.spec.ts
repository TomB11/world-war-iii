import { AttackCommand } from './attack.command';
import { CancelAttackCommand } from './cancel-attack.command';
import { UnloadUnitCommand } from './unload-unit.command';
import { UnitDefinition } from '../../models/unit.model';
import { GameState } from '../../models/game-state.model';
import { faction, must, player, region, testState, TEST_ECONOMY_CONFIG, unitDef, unitInstance } from '../test-fixtures';

describe('CancelAttackCommand', () => {
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land', attack: 1, movement: 2 }),
    'rocket-system': unitDef({ id: 'rocket-system', category: 'land', attack: 0, movement: 1, canDeclareMissile: true }),
    'missile-a': unitDef({ id: 'missile-a', category: 'missile', attack: 2, movement: 0 }),
    helicopter: unitDef({ id: 'helicopter', category: 'air', attack: 3, movement: 3, canCapture: false }),
    carrier: unitDef({ id: 'carrier', category: 'naval', movement: 2, transportCapacity: 2, transportAirCapacity: 1, transportLandCapacity: 1 }),
  };

  function baseState(overrides: Partial<GameState> = {}): GameState {
    return testState({
      phase: 'attackMoves',
      activePlayerId: 'attacker',
      players: [
        player({ id: 'attacker', citizenSatisfaction: 50, reserve: [{ unitId: 'missile-a', quantity: 1 }] }),
        player({ id: 'defender', citizenSatisfaction: 50 }),
      ],
      regions: {
        home: region({ id: 'home', ownerId: 'attacker', neighbors: ['front', 'empty'] }),
        front: region({ id: 'front', ownerId: 'defender', neighbors: ['home'] }),
        empty: region({ id: 'empty', ownerId: 'defender', neighbors: ['home'] }),
      },
      units: [
        unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'attacker', regionId: 'home', movesRemaining: 2 }),
        unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'attacker', regionId: 'home' }),
        unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'defender', regionId: 'front' }),
      ],
      ...overrides,
    });
  }

  function attack(state: GameState, unitId: string, target: string): GameState {
    return new AttackCommand('attacker', unitId, target, catalog, TEST_ECONOMY_CONFIG, {}).execute(state).state;
  }

  function cancel(state: GameState, unitId: string) {
    return new CancelAttackCommand('attacker', unitId, catalog, TEST_ECONOMY_CONFIG).execute(state);
  }

  it('sends a unit back to where it came from with its movement and fought flag restored', () => {
    const attacked = attack(baseState(), 'atk-1', 'front');
    expect(attacked.attackRecords.length).toBe(1);
    expect(must(attacked.units.find((u) => u.id === 'atk-1'), 'unit').regionId).toBe('front');

    const result = cancel(attacked, 'atk-1');
    const unit = must(result.state.units.find((u) => u.id === 'atk-1'), 'unit');
    expect(unit.regionId).toBe('home');
    expect(unit.movesRemaining).toBe(2);
    expect(unit.hasFoughtThisTurn).toBe(false);
    expect(result.state.attackRecords).toEqual([]);
    expect(result.events[0]?.type).toBe('AttackCancelled');
  });

  it('gives a captured region back and reverses the Citizen Satisfaction penalties', () => {
    const attacked = attack(baseState({ units: [
      unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'attacker', regionId: 'home', movesRemaining: 2 }),
    ] }), 'atk-1', 'front');
    expect(attacked.regions['front'].ownerId).toBe('attacker');
    expect(must(attacked.players.find((p) => p.id === 'attacker'), 'attacker').citizenSatisfaction).toBe(50);
    expect(must(attacked.players.find((p) => p.id === 'defender'), 'defender').citizenSatisfaction).toBe(45);

    const result = cancel(attacked, 'atk-1');
    expect(result.state.regions['front'].ownerId).toBe('defender');
    expect(result.state.regions['front'].capturedOnTurn).toBeUndefined();
    expect(must(result.state.players.find((p) => p.id === 'attacker'), 'attacker').citizenSatisfaction).toBe(50);
    expect(must(result.state.players.find((p) => p.id === 'defender'), 'defender').citizenSatisfaction).toBe(50);
  });

  it("liberates a teammate's undefended home region for the teammate, and can undo it", () => {
    const factions = { attacker: faction({ id: 'attacker', teamId: 'west' }), ally: faction({ id: 'ally', teamId: 'west' }) };
    const state = baseState({
      players: [player({ id: 'attacker' }), player({ id: 'defender' }), player({ id: 'ally' })],
      regions: {
        home: region({ id: 'home', ownerId: 'attacker', neighbors: ['empty'] }),
        empty: region({ id: 'empty', ownerId: 'defender', homeOwnerId: 'ally', neighbors: ['home'] }),
      },
    });
    const attacked = new AttackCommand('attacker', 'atk-1', 'empty', catalog, TEST_ECONOMY_CONFIG, factions).execute(state).state;
    expect(attacked.regions['empty'].ownerId).toBe('ally');
    expect(must(attacked.units.find((u) => u.id === 'atk-1'), 'unit').regionId).toBe('empty');
    expect(cancel(attacked, 'atk-1').state.regions['empty'].ownerId).toBe('defender');
  });

  it('refuses to cancel a capture once other units of the player stand in the captured region', () => {
    let state = baseState({ units: [
      unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'attacker', regionId: 'home', movesRemaining: 2 }),
    ] });
    state = attack(state, 'atk-1', 'front');
    state = {
      ...state,
      units: [...state.units, unitInstance({ id: 'friend', unitId: 'infantry', ownerId: 'attacker', regionId: 'front' })],
    };

    const result = cancel(state, 'atk-1');
    expect(result.events[0]?.type).toBe('MovementRejected');
    expect(result.state).toBe(state);
  });

  it('withdraws a declared missile strike and frees the Rocket System', () => {
    let state = attack(baseState(), 'atk-1', 'front');
    state = attack(state, 'launcher-1', 'front');
    expect(state.missileDeclarations['front']).toEqual(['launcher-1']);

    const result = cancel(state, 'launcher-1');
    expect(result.state.missileDeclarations['front']).toBeUndefined();
    expect(must(result.state.units.find((u) => u.id === 'launcher-1'), 'launcher').hasFoughtThisTurn).toBe(false);
  });

  it('leaves a declared missile strike standing on its own when the last attacker is pulled out', () => {
    let state = attack(baseState(), 'atk-1', 'front');
    state = attack(state, 'launcher-1', 'front');

    const result = cancel(state, 'atk-1');
    expect(result.events[0]?.type).toBe('AttackCancelled');
    expect(result.state.missileDeclarations['front']).toEqual(['launcher-1']);
  });

  describe('attacks launched from a ship', () => {
    const seaZone = (id: string, coast: string[]) => ({ id, label: id, position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: coast });
    const shipState = (): GameState =>
      baseState({
        seaZones: { 'sea-1': seaZone('sea-1', ['front', 'empty']), 'sea-2': seaZone('sea-2', []) },
        units: [
          unitInstance({ id: 'ship', unitId: 'carrier', ownerId: 'attacker', regionId: 'sea-1' }),
          unitInstance({ id: 'heli', unitId: 'helicopter', ownerId: 'attacker', regionId: 'sea-1', transportedBy: 'ship', movesRemaining: 3 }),
          unitInstance({ id: 'marine', unitId: 'infantry', ownerId: 'attacker', regionId: 'sea-1', transportedBy: 'ship', movesRemaining: 2 }),
          unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'defender', regionId: 'front' }),
        ],
      });
    const launch = (state: GameState, unitId: string, target: string): GameState =>
      new UnloadUnitCommand('attacker', unitId, target, catalog, TEST_ECONOMY_CONFIG, {}).execute(state).state;

    it('puts an aircraft back on board with its movement restored', () => {
      const before = shipState();
      const launched = launch(before, 'heli', 'front');
      expect(launched.attackRecords.length).toBe(1);
      const result = cancel(launched, 'heli');
      expect(result.state.units).toEqual(before.units);
      expect(result.state.attackRecords).toEqual([]);
    });

    it('undoes an amphibious capture completely', () => {
      const before = shipState();
      const launched = launch(before, 'marine', 'empty');
      expect(launched.regions['empty'].ownerId).toBe('attacker');
      const result = cancel(launched, 'marine');
      expect(result.state.units).toEqual(before.units);
      expect(result.state.players).toEqual(before.players);
      expect(result.state.regions['empty'].ownerId).toBe('defender');
    });

    it('returns to the ship even after the ship has sailed on', () => {
      const launched = launch(shipState(), 'heli', 'front');
      const sailed = { ...launched, units: launched.units.map((u) => (u.id === 'ship' ? { ...u, regionId: 'sea-2' } : u)) };
      const heli = must(cancel(sailed, 'heli').state.units.find((u) => u.id === 'heli'), 'heli');
      expect(heli).toEqual(jasmine.objectContaining({ regionId: 'sea-2', transportedBy: 'ship', movesRemaining: 3 }));
    });

    it('refuses once another unit has taken its place on the ship', () => {
      const launched = launch(shipState(), 'heli', 'front');
      const refilled = {
        ...launched,
        units: [
          ...launched.units,
          unitInstance({ id: 'heli-2', unitId: 'helicopter', ownerId: 'attacker', regionId: 'sea-1', transportedBy: 'ship' }),
        ],
      };
      const result = cancel(refilled, 'heli');
      expect(result.events[0]?.type).toBe('MovementRejected');
      expect(result.state).toBe(refilled);
    });
  });

  it('rejects cancelling outside the Attack Moves phase', () => {
    const attacked = attack(baseState(), 'atk-1', 'front');
    const result = cancel({ ...attacked, phase: 'attack' }, 'atk-1');
    expect(result.events[0]?.type).toBe('MovementRejected');
  });
});

import { UnloadUnitCommand } from './unload-unit.command';
import { UnitDefinition } from '../../models/unit.model';
import { faction, player, region, testState, TEST_ECONOMY_CONFIG, unitDef, unitInstance } from '../test-fixtures';

describe('UnloadUnitCommand', () => {
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land', attack: 1, movement: 2 }),
  };

  it('stamps capturedOnTurn on an undefended amphibious-assault capture (PROJECT_RULES.md sections 18/30), same as any other capture', () => {
    const state = testState({
      phase: 'attackMoves',
      activePlayerId: 'attacker',
      turnNumber: 6,
      players: [player({ id: 'attacker' }), player({ id: 'defender' })],
      regions: { coast: region({ id: 'coast', ownerId: 'defender', neighbors: [] }) },
      seaZones: {
        'sea-1': { id: 'sea-1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: ['coast'] },
      },
      units: [
        unitInstance({
          id: 'cargo-1',
          unitId: 'infantry',
          ownerId: 'attacker',
          regionId: 'sea-1',
          transportedBy: 'ship-1',
          movesRemaining: 1,
        }),
      ],
    });

    const result = new UnloadUnitCommand('attacker', 'cargo-1', 'coast', catalog, TEST_ECONOMY_CONFIG, {}).execute(state);

    expect(result.state.regions['coast'].ownerId).toBe('attacker');
    expect(result.state.regions['coast'].capturedOnTurn).toBe(6);
    const cargo = result.state.units.find((u) => u.id === 'cargo-1');
    expect(cargo?.transportedBy).toBeNull();
    expect(cargo?.regionId).toBe('coast');
    expect(cargo?.movesRemaining).toBe(0);

    const factions = { attacker: faction({ id: 'attacker', teamId: 'west' }), ally: faction({ id: 'ally', teamId: 'west' }) };
    const occupied = {
      ...state,
      players: [...state.players, player({ id: 'ally' })],
      regions: { coast: region({ id: 'coast', ownerId: 'defender', homeOwnerId: 'ally' }) },
    };
    const liberated = new UnloadUnitCommand('attacker', 'cargo-1', 'coast', catalog, TEST_ECONOMY_CONFIG, factions).execute(occupied);
    expect(liberated.state.regions['coast'].ownerId).toBe('ally');
  });

  describe('range', () => {
    const rangeCatalog: Readonly<Record<string, UnitDefinition>> = {
      ...catalog,
      helicopter: unitDef({ id: 'helicopter', category: 'air', attack: 3, movement: 3, canCapture: false }),
    };
    // sea-1 - coast - inland - far - too-far
    const rangeState = (phase: 'attackMoves' | 'tacticalMoves', unitId: string, ownerId: string) =>
      testState({
        phase,
        activePlayerId: 'p1',
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: {
          coast: region({ id: 'coast', ownerId, neighbors: ['inland'] }),
          inland: region({ id: 'inland', ownerId, neighbors: ['coast', 'far'] }),
          far: region({ id: 'far', ownerId, neighbors: ['inland', 'too-far'] }),
          'too-far': region({ id: 'too-far', ownerId, neighbors: ['far'] }),
        },
        seaZones: {
          'sea-1': { id: 'sea-1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: ['coast'] },
        },
        units: [
          unitInstance({ id: 'cargo', unitId, ownerId: 'p1', regionId: 'sea-1', transportedBy: 'ship', movesRemaining: 3 }),
          ...(ownerId === 'p2'
            ? [unitInstance({ id: 'defender', unitId: 'infantry', ownerId: 'p2', regionId: 'far' })]
            : []),
        ],
      });
    const unload = (state: ReturnType<typeof rangeState>, destination: string) =>
      new UnloadUnitCommand('p1', 'cargo', destination, rangeCatalog, TEST_ECONOMY_CONFIG, {}).execute(state);

    it('lets an aircraft fly its full movement from the ship, paying the distance', () => {
      const near = unload(rangeState('tacticalMoves', 'helicopter', 'p1'), 'coast').state.units[0];
      expect(near).toEqual(jasmine.objectContaining({ regionId: 'coast', transportedBy: null, movesRemaining: 2 }));
      const far = unload(rangeState('tacticalMoves', 'helicopter', 'p1'), 'far').state.units[0];
      expect(far).toEqual(jasmine.objectContaining({ regionId: 'far', transportedBy: null, movesRemaining: 0 }));
    });

    it('lets an aircraft attack a defended region within its range', () => {
      const result = unload(rangeState('attackMoves', 'helicopter', 'p2'), 'far');
      expect(result.events.map((event) => event.type)).toContain('RegionContested');
      expect(result.state.units[0]).toEqual(jasmine.objectContaining({ regionId: 'far', hasFoughtThisTurn: true }));
    });

    it('rejects an aircraft beyond its range and a land unit beyond the coast', () => {
      const air = rangeState('tacticalMoves', 'helicopter', 'p1');
      expect(unload(air, 'too-far').state).toBe(air);
      const land = rangeState('tacticalMoves', 'infantry', 'p1');
      expect(unload(land, 'inland').state).toBe(land);
    });
  });
});

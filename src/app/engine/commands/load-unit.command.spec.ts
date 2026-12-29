import { LoadUnitCommand } from './load-unit.command';
import { MoveUnitCommand } from './move-unit.command';
import { UnloadUnitCommand } from './unload-unit.command';
import { faction, player, region, TEST_ECONOMY_CONFIG, testState, unitDef, unitInstance } from '../test-fixtures';
import { RulesEngine } from '../rules-engine';

describe('LoadUnitCommand transport rules', () => {
  const landTransport = unitDef({
    id: 'land-transport',
    category: 'naval',
    transportCapacity: 3,
    transportLandCapacity: 2,
    transportAirCapacity: 1,
    transportAllowedUnitIds: ['infantry', 'tank', 'rocket-system', 'helicopter'],
    transportPassengerSlotCosts: {
      infantry: 1,
      tank: 2,
      'rocket-system': 2,
      helicopter: 1,
    },
  });
  const catalog = {
    infantry: unitDef({ id: 'infantry', category: 'land' }),
    tank: unitDef({ id: 'tank', category: 'land' }),
    'rocket-system': unitDef({ id: 'rocket-system', category: 'support' }),
    helicopter: unitDef({ id: 'helicopter', category: 'air' }),
    fighter: unitDef({ id: 'fighter', category: 'air', requiresCarrier: true }),
    'land-transport': landTransport,
  };

  function stateWith(passengerId: string, passengerUnitId: string, cargo: readonly string[] = []) {
    return testState({
      phase: 'attackMoves',
      activePlayerId: 'p1',
      players: [player({ id: 'p1' })],
      regions: { coast: { id: 'coast', name: 'Coast', ownerId: 'p1', value: 1, factory: 0, isVictoryStar: false, neighbors: [], position: { x: 0, y: 0 } } },
      seaZones: {
        sea: { id: 'sea', label: '1', position: { x: 1, y: 0 }, neighbors: [], adjacentRegionIds: ['coast'] },
      },
      units: [
        unitInstance({ id: 'transport', unitId: 'land-transport', ownerId: 'p1', regionId: 'sea' }),
        unitInstance({ id: passengerId, unitId: passengerUnitId, ownerId: 'p1', regionId: 'coast' }),
        ...cargo.map((unitId, index) =>
          unitInstance({
            id: `cargo-${index}`,
            unitId,
            ownerId: 'p1',
            regionId: 'sea',
            transportedBy: 'transport',
          }),
        ),
      ],
    });
  }

  it('rejects a Fighter with an explicit allowed-passenger hint', () => {
    const result = new LoadUnitCommand('p1', 'fighter-1', 'transport', catalog, {}).execute(
      stateWith('fighter-1', 'fighter'),
    );

    expect(result.events[0]).toEqual(
      jasmine.objectContaining({
        type: 'MovementRejected',
        reason: jasmine.stringContaining('fighter cannot be loaded'),
      }),
    );
  });

  describe("on someone else's ship", () => {
    const factions = {
      p1: faction({ id: 'p1', teamId: 'west' }),
      ally: faction({ id: 'ally', teamId: 'west' }),
      enemy: faction({ id: 'enemy', teamId: 'east' }),
    };
    const rules = new RulesEngine();
    const withShipOf = (ownerId: string) => {
      const base = stateWith('infantry-1', 'infantry');
      return {
        ...base,
        players: ['p1', 'ally', 'enemy'].map((id) => player({ id })),
        regions: { ...base.regions, beach: region({ id: 'beach', ownerId: 'enemy' }) },
        seaZones: {
          sea: { id: 'sea', label: '1', position: { x: 1, y: 0 }, neighbors: ['far'], adjacentRegionIds: ['coast'] },
          far: { id: 'far', label: '2', position: { x: 2, y: 0 }, neighbors: ['sea'], adjacentRegionIds: ['beach'] },
        },
        units: base.units.map((unit) => (unit.id === 'transport' ? { ...unit, ownerId, movesRemaining: 2 } : unit)),
      };
    };
    const board = (state: ReturnType<typeof withShipOf>) =>
      new LoadUnitCommand('p1', 'infantry-1', 'transport', catalog, factions).execute(state);

    it("boards a teammate's transport, sails on its owner's turn and lands on the passenger's own", () => {
      const state = withShipOf('ally');
      expect(rules.getLoadableTransportTargets(state, state.units[1], catalog, factions)).toEqual([
        { seaZoneId: 'sea', transportId: 'transport' },
      ]);
      const boarded = board(state).state;
      const sailed = new MoveUnitCommand('ally', 'transport', 'far', catalog, factions).execute({ ...boarded, activePlayerId: 'ally' }).state;
      expect(sailed.units[1]).toEqual(jasmine.objectContaining({ regionId: 'far', transportedBy: 'transport', ownerId: 'p1' }));

      const land = (playerId: string) =>
        new UnloadUnitCommand(playerId, 'infantry-1', 'beach', catalog, TEST_ECONOMY_CONFIG, factions).execute({ ...sailed, activePlayerId: playerId }).state;
      expect(land('ally').units[1].regionId).toBe('far');
      expect(land('p1').units[1]).toEqual(jasmine.objectContaining({ regionId: 'beach', transportedBy: null }));
      expect(land('p1').regions['beach'].ownerId).toBe('p1');
    });

    it("never boards an enemy's transport", () => {
      const state = withShipOf('enemy');
      expect(rules.getLoadableTransportTargets(state, state.units[1], catalog, factions)).toEqual([]);
      expect(board(state).state).toBe(state);
    });

    it('offers an own ship before a teammate\'s', () => {
      const state = withShipOf('ally');
      const units = [...state.units, unitInstance({ id: 'own-ship', unitId: 'land-transport', ownerId: 'p1', regionId: 'sea' })];
      const targets = rules.getLoadableTransportTargets({ ...state, units }, state.units[1], catalog, factions);
      expect(targets.map(({ transportId }) => transportId)).toEqual(['own-ship']);
    });
  });

  it('counts a Tank as both land slots', () => {
    const state = stateWith('tank-1', 'tank', ['infantry']);

    const result = new LoadUnitCommand('p1', 'tank-1', 'transport', catalog, {}).execute(state);

    expect(result.state).toBe(state);
    expect(result.events[0]?.type).toBe('MovementRejected');
  });

  it('allows two Infantry in the two land slots', () => {
    const state = stateWith('infantry-2', 'infantry', ['infantry']);

    const result = new LoadUnitCommand('p1', 'infantry-2', 'transport', catalog, {}).execute(state);

    const loaded = result.state.units.find((unit) => unit.id === 'infantry-2');
    expect(loaded?.transportedBy).toBe('transport');
  });

  describe('from further away', () => {
    const land = (id: string, neighbors: readonly string[]) => ({
      id, name: id, ownerId: 'p1', value: 1, factory: 0, isVictoryStar: false, neighbors, position: { x: 0, y: 0 },
    });
    /** inland - coast - sea (borders the coast) - ocean, with the transport in `shipAt`. */
    function distantState(passengerUnitId: string, shipAt: string, movesRemaining: number, hasFoughtThisTurn = false) {
      return testState({
        phase: 'tacticalMoves',
        activePlayerId: 'p1',
        players: [player({ id: 'p1' })],
        regions: { inland: land('inland', ['coast']), coast: land('coast', ['inland']) },
        seaZones: {
          sea: { id: 'sea', label: '1', position: { x: 1, y: 0 }, neighbors: ['ocean'], adjacentRegionIds: ['coast'] },
          ocean: { id: 'ocean', label: '2', position: { x: 2, y: 0 }, neighbors: ['sea'], adjacentRegionIds: [] },
        },
        units: [
          unitInstance({ id: 'transport', unitId: 'land-transport', ownerId: 'p1', regionId: shipAt }),
          unitInstance({ id: 'passenger', unitId: passengerUnitId, ownerId: 'p1', regionId: 'inland', movesRemaining, hasFoughtThisTurn }),
        ],
      });
    }
    const load = (state: ReturnType<typeof distantState>) => {
      const rules = new RulesEngine();
      const offered = rules.getLoadableTransportTargets(state, state.units[1], catalog, {}).map(({ seaZoneId }) => seaZoneId);
      const result = new LoadUnitCommand('p1', 'passenger', 'transport', catalog, {}).execute(state);
      return { offered, event: result.events[0]?.type, unit: result.state.units.find(({ id }) => id === 'passenger') };
    };

    it('lets an aircraft fly to a ship within its movement and charges the distance', () => {
      const { offered, unit } = load(distantState('helicopter', 'ocean', 3));

      expect(offered).toEqual(['ocean']);
      expect(unit).toEqual(jasmine.objectContaining({ transportedBy: 'transport', regionId: 'ocean', movesRemaining: 0 }));
    });

    it('refuses a ship beyond the aircraft\'s remaining movement', () => {
      const { offered, event } = load(distantState('helicopter', 'ocean', 2));

      expect(offered).toEqual([]);
      expect(event).toBe('MovementRejected');
    });

    it('refuses an aircraft that already fought', () => {
      const { offered, event } = load(distantState('helicopter', 'sea', 3, true));

      expect(offered).toEqual([]);
      expect(event).toBe('MovementRejected');
    });

    it('still makes land units board from the coast', () => {
      const { offered, event } = load(distantState('infantry', 'sea', 3));

      expect(offered).toEqual([]);
      expect(event).toBe('MovementRejected');
    });

    it('keeps boarding from the bordering coast free', () => {
      const state = distantState('helicopter', 'sea', 3);
      const { unit } = load({ ...state, units: [state.units[0], { ...state.units[1], regionId: 'coast' }] });

      expect(unit).toEqual(jasmine.objectContaining({ transportedBy: 'transport', movesRemaining: 3 }));
    });
  });

  it('does not treat a friendly naval ship as a transport target for another naval ship', () => {
    const state = testState({
      activePlayerId: 'p1',
      seaZones: {
        sea: { id: 'sea', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'destroyer-1', unitId: 'destroyer', ownerId: 'p1', regionId: 'sea' }),
        unitInstance({ id: 'destroyer-2', unitId: 'destroyer', ownerId: 'p1', regionId: 'another' }),
      ],
    });
    const destroyer = state.units[1];
    const navalCatalog = {
      destroyer: unitDef({ id: 'destroyer', category: 'naval', transportCapacity: 0 }),
      'land-transport': landTransport,
    };

    const target = new RulesEngine().getTransportDropTarget(state, destroyer, 'sea', navalCatalog, {});

    expect(target).toBeNull();
  });
});

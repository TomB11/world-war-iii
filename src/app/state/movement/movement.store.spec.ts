import { TestBed } from '@angular/core/testing';
import { MovementStore } from './movement.store';
import { GameCoreStore } from '../core/game-core.store';
import { MapUiStore } from '../map/map-ui.store';
import { DataLoaderService, InitialGameData } from '../../services/data-loader.service';
import { faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../../engine/test-fixtures';

function fakeInitialGameData(overrides: Partial<InitialGameData> = {}): InitialGameData {
  return {
    gameState: testState({
      phase: 'placeNewUnits',
      players: [player({ id: 'p1', reserve: [{ unitId: 'infantry', quantity: 2 }] }), player({ id: 'p2' })],
      regions: {
        home: region({ id: 'home', ownerId: 'p1', factory: 2, neighbors: ['front'] }),
        front: region({ id: 'front', ownerId: 'p2', neighbors: ['home'] }),
      },
      units: [unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' })],
    }),
    factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-west' })],
    units: { infantry: unitDef({ id: 'infantry', attack: 1, defense: 1, movement: 1 }) },
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: { presets: {} },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    ...overrides,
  };
}

describe('MovementStore', () => {
  function setup(fakeData: InitialGameData = fakeInitialGameData()): {
    movementStore: InstanceType<typeof MovementStore>;
    gameCoreStore: InstanceType<typeof GameCoreStore>;
    mapUiStore: InstanceType<typeof MapUiStore>;
  } {
    TestBed.configureTestingModule({
      providers: [
        { provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(fakeData) } },
      ],
    });
    return {
      movementStore: TestBed.inject(MovementStore),
      gameCoreStore: TestBed.inject(GameCoreStore),
      mapUiStore: TestBed.inject(MapUiStore),
    };
  }

  it('starts with no movement rejection', () => {
    const { movementStore } = setup();
    expect(movementStore.movementRejectionReason()).toBeNull();
  });

  it('reportInvalidDestination sets the rejection reason directly (no engine round-trip)', () => {
    const { movementStore } = setup();
    movementStore.reportInvalidDestination();
    expect(movementStore.movementRejectionReason()).toBe('That is not a legal destination for this unit.');
  });

  it('deployUnit succeeds at a friendly factory region and clears any previous rejection', async () => {
    const { movementStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    movementStore.reportInvalidDestination();

    movementStore.deployUnit('p1', 'infantry', 'home');

    expect(movementStore.movementRejectionReason()).toBeNull();
    expect(gameCoreStore.state()?.units.some((u) => u.unitId === 'infantry' && u.regionId === 'home')).toBe(true);
  });

  it('deployUnit rejects outside the Place New Units phase and sets movementRejectionReason', async () => {
    const { movementStore, gameCoreStore } = setup(
      fakeInitialGameData({ gameState: { ...fakeInitialGameData().gameState, phase: 'buyUnits' } }),
    );
    await gameCoreStore.initialize();

    movementStore.deployUnit('p1', 'infantry', 'home');

    expect(movementStore.movementRejectionReason()).not.toBeNull();
  });

  it('armDeployUnit arms MapUiStore\'s pending action with this unit\'s legal deploy destinations', async () => {
    const { movementStore, gameCoreStore, mapUiStore } = setup();
    await gameCoreStore.initialize();

    movementStore.armDeployUnit('infantry');

    expect(mapUiStore.pendingAction()).toEqual({ kind: 'deploy', subjectId: 'infantry', destinations: ['home'] });
  });

  it('resolvePendingActionAt deploys the armed unit at a legal destination and clears the pending action', async () => {
    const { movementStore, gameCoreStore, mapUiStore } = setup();
    await gameCoreStore.initialize();
    movementStore.armDeployUnit('infantry');

    const handled = movementStore.resolvePendingActionAt('home');

    expect(handled).toBe(true);
    expect(mapUiStore.pendingAction()).toBeNull();
    expect(gameCoreStore.state()?.units.some((u) => u.unitId === 'infantry' && u.regionId === 'home')).toBe(true);
  });

  it('legalAttackTargets reaches a hostile neighbor during Attack Moves', async () => {
    const { movementStore, gameCoreStore } = setup(
      fakeInitialGameData({
        gameState: {
          ...fakeInitialGameData().gameState,
          phase: 'attackMoves',
          units: [
            unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
          ],
        },
      }),
    );
    await gameCoreStore.initialize();

    expect(movementStore.legalAttackTargets('atk-1')).toEqual(['front']);
  });

  it('starts and resolves an external attack drag from a unit detail card', async () => {
    const { movementStore, gameCoreStore, mapUiStore } = setup(
      fakeInitialGameData({
        gameState: {
          ...fakeInitialGameData().gameState,
          phase: 'attackMoves',
          units: [
            unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
          ],
        },
      }),
    );
    await gameCoreStore.initialize();

    movementStore.startExternalUnitDrag('atk-1');

    expect(mapUiStore.externalDrag()?.attackTargets).toEqual(['front']);
    movementStore.resolveExternalDrop('front');
    expect(gameCoreStore.state()?.units.find((unit) => unit.id === 'atk-1')?.regionId).toBe('front');
    expect(mapUiStore.externalDrag()).toBeNull();
  });

  it('starts and resolves an external tactical move drag from a unit detail card', async () => {
    const data = fakeInitialGameData({
      gameState: testState({
        phase: 'tacticalMoves',
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['forward'] }),
          forward: region({ id: 'forward', ownerId: 'p1', neighbors: ['home'] }),
        },
        units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'home' })],
      }),
    });
    const { movementStore, gameCoreStore, mapUiStore } = setup(data);
    await gameCoreStore.initialize();

    movementStore.startExternalUnitDrag('u1');

    expect(mapUiStore.externalDrag()?.moveDestinations).toEqual(['forward']);
    movementStore.resolveExternalDrop('forward');
    expect(gameCoreStore.state()?.units.find((unit) => unit.id === 'u1')?.regionId).toBe('forward');
  });

  it('lets a dropped stack choose how many units attack a defended region', async () => {
    const { movementStore, gameCoreStore } = setup(
      fakeInitialGameData({
        gameState: {
          ...fakeInitialGameData().gameState,
          phase: 'attackMoves',
          units: [
            unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'atk-2', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'atk-3', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
          ],
        },
      }),
    );
    await gameCoreStore.initialize();

    movementStore.startExternalUnitDrag('atk-1');
    movementStore.resolveExternalDrop('front');

    expect(movementStore.pendingUnitDrop()?.unitInstanceIds).toEqual(['atk-1', 'atk-2', 'atk-3']);
    movementStore.confirmPendingUnitDrop(2);

    const units = gameCoreStore.state()?.units ?? [];
    expect(units.filter((unit) => unit.ownerId === 'p1' && unit.regionId === 'front').map((unit) => unit.id)).toEqual([
      'atk-1',
      'atk-2',
    ]);
    expect(units.find((unit) => unit.id === 'atk-3')?.regionId).toBe('home');
    expect(movementStore.pendingUnitDrop()).toBeNull();
  });

  it('leads a drag with the launcher that has not fired yet, so the second one can strike too', async () => {
    const base = fakeInitialGameData();
    const { movementStore, gameCoreStore } = setup(
      fakeInitialGameData({
        gameState: {
          ...base.gameState,
          phase: 'attackMoves',
          players: [player({ id: 'p1', reserve: [{ unitId: 'missile-a', quantity: 2 }] }), player({ id: 'p2' })],
          units: [
            unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'launcher-2', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
            unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
            unitInstance({ id: 'def-2', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
          ],
        },
        units: {
          ...base.units,
          'rocket-system': unitDef({ id: 'rocket-system', attack: 0, movement: 1, canDeclareMissile: true }),
          'missile-a': unitDef({ id: 'missile-a', category: 'missile', attack: 2, movement: 0 }),
        },
      }),
    );
    await gameCoreStore.initialize();
    const launchers = () => (gameCoreStore.state()?.units ?? []).filter((unit) => unit.unitId === 'rocket-system');
    expect(movementStore.leadUnitOf(launchers())?.id).toBe('launcher-1');
    movementStore.attackRegion('p1', 'launcher-1', 'front');

    const lead = movementStore.leadUnitOf(launchers());
    expect(lead?.id).toBe('launcher-2');
    movementStore.startExternalUnitDrag(lead?.id ?? '');
    movementStore.resolveExternalDrop('front');

    expect(gameCoreStore.state()?.missileDeclarations['front']).toEqual(['launcher-1', 'launcher-2']);
    expect(movementStore.leadUnitOf([])).toBeNull();
  });

  it('moves the unit that has not fought when its stack is dragged in Tactical Moves', async () => {
    const base = fakeInitialGameData();
    const { movementStore, gameCoreStore } = setup(
      fakeInitialGameData({
        gameState: {
          ...base.gameState,
          phase: 'tacticalMoves',
          regions: {
            home: region({ id: 'home', ownerId: 'p1', neighbors: ['rear'] }),
            rear: region({ id: 'rear', ownerId: 'p1', neighbors: ['home'] }),
          },
          units: [
            unitInstance({ id: 'fought', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1, hasFoughtThisTurn: true }),
            unitInstance({ id: 'fresh', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
          ],
        },
      }),
    );
    await gameCoreStore.initialize();
    const lead = movementStore.leadUnitOf(gameCoreStore.state()?.units ?? []);
    expect(lead?.id).toBe('fresh');

    movementStore.startExternalUnitDrag(lead?.id ?? '');
    movementStore.resolveExternalDrop('rear');

    expect(movementStore.pendingUnitDrop()).toBeNull();
    expect(gameCoreStore.state()?.units.map((unit) => unit.regionId)).toEqual(['home', 'rear']);
  });

  it('moves the selected stack into an undefended capture with one capture penalty', async () => {
    const base = fakeInitialGameData();
    const data = fakeInitialGameData({
      gameState: {
        ...base.gameState,
        phase: 'attackMoves',
        units: [
          unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
          unitInstance({ id: 'atk-2', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
          unitInstance({ id: 'atk-3', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 }),
        ],
      },
    });
    const { movementStore, gameCoreStore } = setup(data);
    await gameCoreStore.initialize();

    movementStore.startExternalUnitDrag('atk-1');
    movementStore.resolveExternalDrop('front');
    movementStore.confirmPendingUnitDrop(2);

    const state = gameCoreStore.state();
    expect(state?.regions['front']?.ownerId).toBe('p1');
    expect(state?.units.filter((unit) => unit.ownerId === 'p1' && unit.regionId === 'front').map((unit) => unit.id)).toEqual([
      'atk-1',
      'atk-2',
    ]);
    expect(state?.attackRecords.map((record) => record.kind)).toEqual(['capture', 'unopposed']);
    expect(state?.regions['home']?.ownerId).toBe('p1');
  });

  it('lets a tactical stack move only the confirmed quantity', async () => {
    const data = fakeInitialGameData({
      gameState: testState({
        phase: 'tacticalMoves',
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['forward'] }),
          forward: region({ id: 'forward', ownerId: 'p1', neighbors: ['home'] }),
        },
        units: [
          unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'home' }),
          unitInstance({ id: 'u2', unitId: 'infantry', ownerId: 'p1', regionId: 'home' }),
          unitInstance({ id: 'u3', unitId: 'infantry', ownerId: 'p1', regionId: 'home' }),
        ],
      }),
    });
    const { movementStore, gameCoreStore } = setup(data);
    await gameCoreStore.initialize();

    movementStore.startExternalUnitDrag('u1');
    movementStore.resolveExternalDrop('forward');
    movementStore.confirmPendingUnitDrop(2);

    const units = gameCoreStore.state()?.units ?? [];
    expect(units.filter((unit) => unit.regionId === 'forward').map((unit) => unit.id)).toEqual(['u1', 'u2']);
    expect(units.find((unit) => unit.id === 'u3')?.regionId).toBe('home');
  });

  it('lets a player resolve a submarine encounter by passing through or launching the attack', async () => {
    const data = fakeInitialGameData({
      gameState: testState({
        phase: 'attackMoves',
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: {},
        seaZones: {
          sea1: { id: 'sea1', label: '1', position: { x: 0, y: 0 }, neighbors: ['sea2'], adjacentRegionIds: [] },
          sea2: { id: 'sea2', label: '2', position: { x: 0, y: 0 }, neighbors: ['sea1'], adjacentRegionIds: [] },
        },
        units: [
          unitInstance({ id: 'sub', unitId: 'submarine', ownerId: 'p1', regionId: 'sea1', movesRemaining: 2 }),
          unitInstance({ id: 'boat', unitId: 'stealth-boat', ownerId: 'p2', regionId: 'sea2' }),
        ],
      }),
      units: {
        submarine: unitDef({
          id: 'submarine',
          category: 'naval',
          attack: 2,
          movement: 2,
          submarineSurpriseAttack: true,
          navalBypassBlockedUnitIds: ['destroyer'],
        }),
        'stealth-boat': unitDef({ id: 'stealth-boat', category: 'naval', movement: 2 }),
      },
    });
    const passSetup = setup(data);
    await passSetup.gameCoreStore.initialize();

    expect(passSetup.movementStore.beginSubmarineEncounter('p1', 'sub', 'sea2')).toBe(true);
    passSetup.movementStore.passThroughSubmarineEncounter();

    const passedSub = passSetup.gameCoreStore.state()?.units.find((unit) => unit.id === 'sub');
    expect(passedSub?.regionId).toBe('sea2');
    expect(passedSub?.hasFoughtThisTurn).toBe(false);
    expect(passSetup.movementStore.submarineEncounter()).toBeNull();

    TestBed.resetTestingModule();
    const attackSetup = setup(data);
    await attackSetup.gameCoreStore.initialize();
    expect(attackSetup.movementStore.beginSubmarineEncounter('p1', 'sub', 'sea2')).toBe(true);
    attackSetup.movementStore.attackSubmarineEncounter();

    const attackingSub = attackSetup.gameCoreStore.state()?.units.find((unit) => unit.id === 'sub');
    expect(attackingSub?.regionId).toBe('sea2');
    expect(attackingSub?.hasFoughtThisTurn).toBe(true);
    expect(attackSetup.gameCoreStore.state()?.attackRecords[0]?.kind).toBe('contest');
  });

  it('drags embarked cargo from transport detail and unloads it at a legal coast', async () => {
    const data = fakeInitialGameData({
      gameState: testState({
        phase: 'tacticalMoves',
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: {
          coast: region({ id: 'coast', ownerId: 'p1' }),
        },
        seaZones: {
          sea1: {
            id: 'sea1',
            label: '1',
            position: { x: 0.5, y: 0.5 },
            neighbors: [],
            adjacentRegionIds: ['coast'],
          },
        },
        units: [
          unitInstance({ id: 'ship-1', unitId: 'transport', ownerId: 'p1', regionId: 'sea1' }),
          unitInstance({
            id: 'cargo-1',
            unitId: 'infantry',
            ownerId: 'p1',
            regionId: 'sea1',
            transportedBy: 'ship-1',
          }),
        ],
      }),
      units: {
        infantry: unitDef({ id: 'infantry', category: 'land', movement: 1 }),
        transport: unitDef({
          id: 'transport',
          category: 'naval',
          movement: 1,
          transportCapacity: 1,
          transportLandCapacity: 1,
        }),
      },
    });
    const { movementStore, gameCoreStore, mapUiStore } = setup(data);
    await gameCoreStore.initialize();

    expect(movementStore.leadUnitOf(gameCoreStore.state()?.units.filter(({ transportedBy }) => transportedBy) ?? [])?.id).toBe('cargo-1');
    movementStore.startExternalUnitDrag('cargo-1');

    expect(mapUiStore.externalDrag()?.moveDestinations).toEqual(['coast']);
    expect(mapUiStore.externalDrag()?.unloadTargets).toEqual(['coast']);
    movementStore.resolveExternalDrop('coast');

    const cargo = gameCoreStore.state()?.units.find((unit) => unit.id === 'cargo-1');
    expect(cargo?.regionId).toBe('coast');
    expect(cargo?.transportedBy).toBeNull();
    expect(cargo?.movesRemaining).toBe(0);
  });
});

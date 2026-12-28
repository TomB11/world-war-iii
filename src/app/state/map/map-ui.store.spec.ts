import { TestBed } from '@angular/core/testing';
import { MapUiStore } from './map-ui.store';
import { GameCoreStore } from '../core/game-core.store';
import { DataLoaderService, InitialGameData } from '../../services/data-loader.service';
import { faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../../engine/test-fixtures';

function fakeInitialGameData(overrides: Partial<InitialGameData> = {}): InitialGameData {
  return {
    gameState: testState({
      phase: 'attackMoves',
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      regions: {
        home: region({ id: 'home', ownerId: 'p1', neighbors: ['front'] }),
        front: region({ id: 'front', ownerId: 'p2', neighbors: ['home'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'home', movesRemaining: 1 })],
    }),
    factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-west' })],
    units: { infantry: unitDef({ id: 'infantry', attack: 1 }) },
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: { presets: {} },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    ...overrides,
  };
}

describe('MapUiStore', () => {
  function setup(fakeData: InitialGameData = fakeInitialGameData()): {
    mapUiStore: InstanceType<typeof MapUiStore>;
    gameCoreStore: InstanceType<typeof GameCoreStore>;
  } {
    TestBed.configureTestingModule({
      providers: [
        { provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(fakeData) } },
      ],
    });
    return { mapUiStore: TestBed.inject(MapUiStore), gameCoreStore: TestBed.inject(GameCoreStore) };
  }

  it('starts with no selection, hover, drag, pending action, or queued animations', () => {
    const { mapUiStore } = setup();
    expect(mapUiStore.unitPanelsVisible()).toBe(true);
    expect(mapUiStore.selectedRegionId()).toBeNull();
    expect(mapUiStore.hoveredRegionId()).toBeNull();
    expect(mapUiStore.externalDrag()).toBeNull();
    expect(mapUiStore.pendingAction()).toBeNull();
    expect(mapUiStore.mapEffectEvents()).toEqual([]);
    expect(mapUiStore.unitMoveEvents()).toEqual([]);
    expect(mapUiStore.missileFiredEvents()).toEqual([]);
    expect(mapUiStore.flagTransitionEvents()).toEqual([]);
  });

  it('setSelected/setHovered/armPendingAction/clearPendingAction update their own signals', () => {
    const { mapUiStore } = setup();
    mapUiStore.setSelected('home');
    expect(mapUiStore.selectedRegionId()).toBe('home');

    mapUiStore.setHovered('front');
    expect(mapUiStore.hoveredRegionId()).toBe('front');

    mapUiStore.armPendingAction({ kind: 'deploy', subjectId: 'infantry', destinations: ['home'] });
    expect(mapUiStore.pendingAction()).toEqual({ kind: 'deploy', subjectId: 'infantry', destinations: ['home'] });

    mapUiStore.clearPendingAction();
    expect(mapUiStore.pendingAction()).toBeNull();
  });

  it('toggles map unit panels without changing game selection', () => {
    const { mapUiStore } = setup();
    mapUiStore.setSelected('home');

    mapUiStore.toggleUnitPanels();

    expect(mapUiStore.unitPanelsVisible()).toBe(false);
    expect(mapUiStore.selectedRegionId()).toBe('home');
  });

  it('selectedRegion/selectedSeaZone/neighborIds resolve against GameCoreStore once state is loaded', async () => {
    const { mapUiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    mapUiStore.setSelected('home');
    expect(mapUiStore.selectedRegion()?.id).toBe('home');
    expect(mapUiStore.selectedSeaZone()).toBeNull();
    expect(mapUiStore.neighborIds()).toEqual(['front']);
  });

  it('stops highlighting a unit once it attacked, although it has movement left', async () => {
    const data = fakeInitialGameData();
    const [attacker] = data.gameState.units;
    const highlighted = async (hasFoughtThisTurn: boolean) => {
      TestBed.resetTestingModule();
      const units = [{ ...attacker, hasFoughtThisTurn }];
      const { mapUiStore, gameCoreStore } = setup({ ...data, gameState: { ...data.gameState, units } });
      await gameCoreStore.initialize();
      return [...mapUiStore.movableUnitIds()];
    };
    expect(await highlighted(false)).toEqual(['u1']);
    expect(await highlighted(true)).toEqual([]);
  });

  it('reactToEvents(RegionContested) selects the region and queues an explosion map effect', () => {
    const { mapUiStore } = setup();
    mapUiStore.reactToEvents([{ type: 'RegionContested', playerId: 'p1', regionId: 'front' }]);
    expect(mapUiStore.selectedRegionId()).toBe('front');
    expect(mapUiStore.mapEffectEvents()).toEqual([{ id: 1, regionId: 'front', kind: 'explosion' }]);
  });

  it('reactToEvents(UnitMoved) queues a sliding-icon animation', () => {
    const { mapUiStore } = setup();
    mapUiStore.reactToEvents([{ type: 'UnitMoved', unitInstanceId: 'u1', fromRegionId: 'home', toRegionId: 'front' }]);
    expect(mapUiStore.unitMoveEvents()).toEqual([
      { id: 1, unitInstanceId: 'u1', fromRegionId: 'home', toRegionId: 'front' },
    ]);
  });

  it('reactToEvents(PhaseAdvanced) clears the armed pending action', () => {
    const { mapUiStore } = setup();
    mapUiStore.armPendingAction({ kind: 'unload', subjectId: 'u1', destinations: ['front'] });
    mapUiStore.reactToEvents([{ type: 'PhaseAdvanced', phase: 'attack' }]);
    expect(mapUiStore.pendingAction()).toBeNull();
  });

  it('closes the region detail whenever the turn cycle reaches Buy Units', () => {
    const { mapUiStore } = setup();
    mapUiStore.setSelected('home');

    mapUiStore.reactToEvents([{ type: 'PhaseAdvanced', phase: 'buyUnits' }]);

    expect(mapUiStore.selectedRegionId()).toBeNull();
  });

  it('closes the region detail when a turn ends into the next player Buy Units phase', () => {
    const { mapUiStore } = setup();
    mapUiStore.setSelected('front');

    mapUiStore.reactToEvents([
      { type: 'TurnEnded', previousPlayerId: 'p1', nextPlayerId: 'p2', turnNumber: 1 },
    ]);

    expect(mapUiStore.selectedRegionId()).toBeNull();
  });

  it('focuses the capital when a human turn starts, but not when an AI turn does', async () => {
    const factions = [faction({ id: 'p1', teamId: 'team-east', capitalRegionId: 'home' }), faction({ id: 'p2', teamId: 'team-west', capitalRegionId: 'front' })];
    const base = fakeInitialGameData();
    const { mapUiStore, gameCoreStore } = setup({
      ...base,
      factions,
      gameState: { ...base.gameState, aiConfig: { aiTeamId: null, aiFactionIds: ['p2'], difficulty: 'normal' } as unknown as typeof base.gameState.aiConfig },
    });
    await gameCoreStore.initialize();
    mapUiStore.reactToEvents([{ type: 'TurnEnded', previousPlayerId: 'p1', nextPlayerId: 'p2', turnNumber: 1 }]);
    expect(mapUiStore.focusRequest()).toBeNull();
    mapUiStore.reactToEvents([{ type: 'TurnEnded', previousPlayerId: 'p2', nextPlayerId: 'p1', turnNumber: 2 }]);
    expect(mapUiStore.focusRequest()?.locationId).toBe('home');
  });

  it('steps through the unresolved battles each time leaving the Attack Phase is refused', async () => {
    const base = fakeInitialGameData();
    const { mapUiStore, gameCoreStore } = setup({
      ...base,
      gameState: {
        ...base.gameState,
        phase: 'attack',
        units: ['home', 'front'].flatMap((regionId) => [
          unitInstance({ id: `a-${regionId}`, unitId: 'infantry', ownerId: 'p1', regionId }),
          unitInstance({ id: `d-${regionId}`, unitId: 'infantry', ownerId: 'p2', regionId }),
        ]),
      },
    });
    await gameCoreStore.initialize();
    const press = () => {
      mapUiStore.reactToEvents(gameCoreStore.advancePhase('p1'));
      return mapUiStore.focusRequest()?.locationId;
    };
    expect([press(), press(), press()]).toEqual(['front', 'home', 'front']);
  });

  it('gathers everyone attacking along the same way, without lost units and missile strikes', async () => {
    const base = fakeInitialGameData();
    const attack = (unitInstanceId: string, kind: 'contest' | 'missile') => ({
      kind, unitInstanceId, fromRegionId: 'home', toRegionId: 'front', movesBefore: 1, hadFoughtBefore: false,
    });
    const { mapUiStore, gameCoreStore } = setup({
      ...base,
      gameState: {
        ...base.gameState,
        units: ['u1', 'u2', 'u3'].map((id) => unitInstance({ id, unitId: 'infantry', ownerId: 'p1', regionId: 'front' })),
        attackRecords: [attack('u1', 'contest'), attack('u2', 'contest'), attack('u3', 'missile'), attack('lost', 'contest')],
      },
    });
    await gameCoreStore.initialize();
    expect(mapUiStore.attackTrajectories().map(({ units }) => units.map(({ id }) => id))).toEqual([['u1', 'u2']]);
  });

  it('attackTrajectories tells who still defends the target, leaving out allies of the attacker', async () => {
    const { mapUiStore, gameCoreStore } = setup(
      fakeInitialGameData({
        gameState: testState({
          phase: 'attackMoves',
          players: [player({ id: 'p1' }), player({ id: 'p2' }), player({ id: 'p3' })],
          units: [
            unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'front' }),
            unitInstance({ id: 'd1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
            unitInstance({ id: 'a1', unitId: 'infantry', ownerId: 'p3', regionId: 'front' }),
          ],
          attackRecords: [
            { kind: 'contest', unitInstanceId: 'u1', fromRegionId: 'home', toRegionId: 'front', movesBefore: 1, hadFoughtBefore: false },
          ],
        }),
        factions: [
          faction({ id: 'p1', teamId: 'team-east' }),
          faction({ id: 'p2', teamId: 'team-west' }),
          faction({ id: 'p3', teamId: 'team-east' }),
        ],
      }),
    );
    await gameCoreStore.initialize();
    expect(mapUiStore.attackTrajectories().map(({ defenders }) => defenders.map(({ id }) => id))).toEqual([['d1']]);
  });

  it('movableUnitIds is empty outside a movement phase', async () => {
    const { mapUiStore, gameCoreStore } = setup(fakeInitialGameData({ gameState: testState({ phase: 'buyUnits' }) }));
    await gameCoreStore.initialize();
    expect(mapUiStore.movableUnitIds().size).toBe(0);
  });

  it('marks a battle for two full rounds: burning first, then smoldering', async () => {
    const { mapUiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    const endRound = (): void => {
      mapUiStore.reactToEvents([
        { type: 'TurnEnded', previousPlayerId: 'p1', nextPlayerId: 'p2', turnNumber: 1 },
        { type: 'TurnEnded', previousPlayerId: 'p2', nextPlayerId: 'p1', turnNumber: 2 },
      ]);
    };
    mapUiStore.reactToEvents([
      { type: 'RegionCombatResolved', regionId: 'front', attackerId: 'p1', captured: false, attackerWon: false },
    ]);
    expect(mapUiStore.battleAftermath()).toEqual([{ locationId: 'front', stage: 'burning' }]);
    endRound();
    expect(mapUiStore.battleAftermath()).toEqual([{ locationId: 'front', stage: 'smoldering' }]);
    endRound();
    expect(mapUiStore.battleAftermath()).toEqual([]);
  });

  it('leaves no marks after a lone missile that missed, nor in a newly opened game', async () => {
    const { mapUiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    const strike = { type: 'RegionCombatResolved', regionId: 'front', attackerId: 'p1', captured: false } as const;
    mapUiStore.reactToEvents([{ ...strike, attackerWon: false, standaloneStrikeOutcome: 'miss' }]);
    expect(mapUiStore.battleAftermath()).toEqual([]);
    mapUiStore.reactToEvents([{ ...strike, attackerWon: true, standaloneStrikeOutcome: 'hit' }]);
    expect(mapUiStore.battleAftermath().length).toBe(1);
    mapUiStore.focusActiveCapital();
    expect(mapUiStore.battleAftermath()).toEqual([]);
  });

  it('marks the capital of an unhappy faction, but not while an enemy holds it', async () => {
    const unhappy = { citizenSatisfaction: 20, rebellionLevel: 2 };
    const { mapUiStore, gameCoreStore } = setup(
      fakeInitialGameData({
        gameState: testState({
          players: [
            player({ id: 'p1', ...unhappy }),
            player({ id: 'p2', ...unhappy }),
            player({ id: 'p3', citizenSatisfaction: 21 }),
          ],
          regions: {
            home: region({ id: 'home', ownerId: 'p1' }),
            front: region({ id: 'front', ownerId: 'p1' }),
            calm: region({ id: 'calm', ownerId: 'p3' }),
          },
        }),
        factions: [
          faction({ id: 'p1', teamId: 'a', capitalRegionId: 'home' }),
          faction({ id: 'p2', teamId: 'b', capitalRegionId: 'front' }),
          faction({ id: 'p3', teamId: 'b', capitalRegionId: 'calm' }),
        ],
      }),
    );
    await gameCoreStore.initialize();
    expect(mapUiStore.unrestCapitals()).toEqual([{ regionId: 'home', level: 2 }]);
  });
});

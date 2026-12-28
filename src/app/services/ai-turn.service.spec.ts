import { TestBed } from '@angular/core/testing';
import { aiConfig, faction, player, region, testState, TEST_ECONOMY_CONFIG, unitDef, unitInstance } from '../engine/test-fixtures';
import { AiPlaybackStore } from '../state/ai-playback/ai-playback.store';
import { GameCoreStore } from '../state/core/game-core.store';
import { GameState } from '../models/game-state.model';
import { AiTurnService } from './ai-turn.service';
import { DataLoaderService, InitialGameData } from './data-loader.service';

/** Two AI factions in a row, then the human. Without strategy data they only pass through their phases. */
function initialData(): InitialGameData {
  return {
    gameState: testState({
      phase: 'buyUnits',
      activePlayerId: 'ai1',
      players: [player({ id: 'ai1' }), player({ id: 'ai2' }), player({ id: 'human' })],
      regions: { home: region({ id: 'home', ownerId: 'human' }) },
      aiConfig: { doctrine: 'aggressor', difficulty: 'normal', aiFactionIds: ['ai1', 'ai2'], threatLevel: 0, totalWarActive: false },
      randomSeed: 1,
    }),
    factions: ['ai1', 'ai2', 'human'].map((id) => faction({ id, teamId: `team-${id}` })),
    units: {},
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: {} as unknown as InitialGameData['aiDifficulty'],
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
  };
}

/** "ai1" attacks a sea zone that the ship of its teammate "human" shares with two enemy ships; the teammate's is the cheapest of them. */
function sharedSeaZoneData(): InitialGameData {
  const data = initialData();
  const ship = (id: string, unitId: string, ownerId: string) => unitInstance({ id, unitId, ownerId, regionId: 'sea' });
  return {
    ...data,
    gameState: {
      ...data.gameState,
      phase: 'attack',
      seaZones: { sea: { id: 'sea', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: [] } },
      units: [
        ship('ally', 'patrol', 'human'),
        ship('enemy-1', 'destroyer', 'ai2'),
        ship('enemy-2', 'destroyer', 'ai2'),
        ...['own-1', 'own-2', 'own-3', 'own-4'].map((id) => ship(id, 'destroyer', 'ai1')),
      ],
      attackRecords: [
        { kind: 'contest', unitInstanceId: 'own-1', fromRegionId: 'port', toRegionId: 'sea', movesBefore: 2, hadFoughtBefore: false },
      ],
    },
    factions: [
      faction({ id: 'ai1', teamId: 'west' }),
      faction({ id: 'human', teamId: 'west' }),
      faction({ id: 'ai2', teamId: 'east' }),
    ],
    units: {
      patrol: unitDef({ id: 'patrol', category: 'naval', cost: 1 }),
      destroyer: unitDef({ id: 'destroyer', category: 'naval', cost: 5, attack: 6, defense: 1 }),
    },
  };
}

/** A battle no command can settle: the only enemy unit in the region is cargo, which never fights. */
function unresolvableBattleData(): InitialGameData {
  const data = initialData();
  return {
    ...data,
    gameState: {
      ...data.gameState,
      phase: 'attack',
      units: [
        unitInstance({ id: 'own', unitId: 'infantry', ownerId: 'ai1', regionId: 'home' }),
        unitInstance({ id: 'cargo', unitId: 'infantry', ownerId: 'human', regionId: 'home', transportedBy: 'missing-ship' }),
      ],
    },
    units: { infantry: unitDef({ id: 'infantry' }) },
  };
}

describe('AiTurnService', () => {
  let service: AiTurnService;
  let playback: InstanceType<typeof AiPlaybackStore>;
  let gameCoreStore: InstanceType<typeof GameCoreStore>;

  async function setup(data: InitialGameData = initialData()): Promise<void> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    service = TestBed.inject(AiTurnService);
    playback = TestBed.inject(AiPlaybackStore);
    gameCoreStore = TestBed.inject(GameCoreStore);
    await gameCoreStore.initialize();
    jasmine.clock().install();
    TestBed.tick();
  }

  const activePlayerId = (): string | undefined => gameCoreStore.state()?.activePlayerId;
  const showMap = (): void => {
    playback.setMapReady(true);
    TestBed.tick();
  };

  beforeEach(() => setup());
  afterEach(() => {
    service.stop();
    jasmine.clock().uninstall();
  });

  it('leaves the human turn alone when the last allowed dispatch reaches it', async () => {
    // 6 phases of the first faction and 7 of each of the other 42 make exactly 300 dispatches.
    const aiIds = Array.from({ length: 43 }, (_, index) => `ai${index + 1}`);
    const ids = [...aiIds, 'human'];
    const data = initialData();
    const errors = spyOn(console, 'error');
    service.stop();
    jasmine.clock().uninstall();
    await setup({
      ...data,
      gameState: {
        ...data.gameState,
        phase: 'cyberAttack',
        players: ids.map((id) => player({ id })),
        aiConfig: aiConfig({ aiFactionIds: aiIds }),
      },
      factions: ids.map((id) => faction({ id, teamId: `team-${id}` })),
    });
    showMap();
    service.skipAll();

    expect(activePlayerId()).toBe('human');
    expect(errors).not.toHaveBeenCalled();
  });

  it('waits until the map can be seen', () => {
    expect(playback.isPlaying()).toBe(false);
    expect(activePlayerId()).toBe('ai1');

    showMap();

    expect(playback.isPlaying()).toBe(true);
    expect(playback.playerId()).toBe('ai1');
  });

  it('shows one faction after the other and hands over to the human', () => {
    showMap();
    jasmine.clock().tick(1000);
    expect(playback.playerId()).toBe('ai2');

    jasmine.clock().tick(5000);
    expect(playback.isPlaying()).toBe(false);
    expect(activePlayerId()).toBe('human');
  });

  it('skips one faction, or all of them, at once', () => {
    showMap();
    service.skipPlayer();
    expect(playback.playerId()).toBe('ai2');
    expect(playback.isPlaying()).toBe(true);

    service.skipAll();
    expect(playback.isPlaying()).toBe(false);
    expect(activePlayerId()).toBe('human');
  });

  it('ends in the same game whether watched or skipped', async () => {
    showMap();
    jasmine.clock().tick(10_000);
    const watched: GameState | null = gameCoreStore.state();
    jasmine.clock().uninstall();

    await setup();
    showMap();
    service.skipAll();
    expect(gameCoreStore.state()).toEqual(watched);
  });

  it('plays nothing more once the game is left', () => {
    showMap();
    playback.setMapReady(false);
    service.stop();
    jasmine.clock().tick(10_000);

    expect(playback.isPlaying()).toBe(false);
    expect(activePlayerId()).toBe('ai1');
  });

  describe('in the Attack Phase', () => {
    async function playAll(data: InitialGameData): Promise<void> {
      service.stop();
      jasmine.clock().uninstall();
      await setup(data);
      showMap();
      service.skipAll();
    }

    it('destroys the enemy fleet and spares a teammate sharing the sea zone', async () => {
      const errors = spyOn(console, 'error');
      await playAll(sharedSeaZoneData());

      const unitIds = gameCoreStore.state()?.units.map(({ id }) => id) ?? [];
      expect(unitIds).toContain('ally');
      expect(unitIds).toContain('own-1');
      expect(unitIds).not.toContain('enemy-1');
      expect(unitIds).not.toContain('enemy-2');
      expect(gameCoreStore.state()?.combats).toEqual({});
      expect(activePlayerId()).toBe('human');
      expect(errors).not.toHaveBeenCalled();
    });

    it('ends the turn by force when a battle cannot be settled', async () => {
      const errors = spyOn(console, 'error');
      await playAll(unresolvableBattleData());

      expect(activePlayerId()).toBe('human');
      expect(playback.isPlaying()).toBe(false);
      expect(errors).toHaveBeenCalledTimes(1);
    });
  });
});

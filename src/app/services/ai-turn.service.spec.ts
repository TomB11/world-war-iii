import { TestBed } from '@angular/core/testing';
import { faction, player, region, testState, TEST_ECONOMY_CONFIG } from '../engine/test-fixtures';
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

describe('AiTurnService', () => {
  let service: AiTurnService;
  let playback: InstanceType<typeof AiPlaybackStore>;
  let gameCoreStore: InstanceType<typeof GameCoreStore>;

  async function setup(): Promise<void> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(initialData()) } }],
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

  beforeEach(setup);
  afterEach(() => {
    service.stop();
    jasmine.clock().uninstall();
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
});

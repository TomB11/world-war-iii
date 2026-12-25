import { TestBed } from '@angular/core/testing';
import { AiStore } from './ai.store';
import { GameCoreStore } from '../core/game-core.store';
import { DataLoaderService, InitialGameData } from '../../services/data-loader.service';
import { faction, player, testState, TEST_ECONOMY_CONFIG } from '../../engine/test-fixtures';
import { AiThreatTrackData } from '../../models/ai-threat-track.model';

const THREAT_TRACK: AiThreatTrackData = {
  maxLevel: 10,
  thresholds: [{ level: 1, bonus: 'treasury', amount: 5 }],
};

function fakeInitialGameData(overrides: Partial<InitialGameData> = {}): InitialGameData {
  return {
    gameState: testState({
      phase: 'buyUnits',
      activePlayerId: 'p1',
      players: [player({ id: 'p1', treasury: 10 }), player({ id: 'p2' })],
      aiConfig: {
        doctrine: 'aggressor',
        difficulty: 'hard',
        aiFactionIds: ['p1'],
        threatLevel: 0,
        totalWarActive: false,
      },
      randomSeed: 1,
    }),
    factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-west' })],
    units: {},
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: THREAT_TRACK,
    aiDifficulty: { presets: { hard: { startingTreasuryDelta: 0, treasuryPerTurn: 3, freeCyberAttackEveryNTurns: 0, threatTrackEnabled: false, sabotageEnabled: false } } },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    ...overrides,
  };
}

describe('AiStore', () => {
  function setup(fakeData: InitialGameData = fakeInitialGameData()): {
    aiStore: InstanceType<typeof AiStore>;
    gameCoreStore: InstanceType<typeof GameCoreStore>;
  } {
    TestBed.configureTestingModule({
      providers: [
        { provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(fakeData) } },
      ],
    });
    return { aiStore: TestBed.inject(AiStore), gameCoreStore: TestBed.inject(GameCoreStore) };
  }

  it('starts with no static data and no scratch signals set', () => {
    const { aiStore } = setup();
    expect(aiStore.aiThreatTrack()).toBeNull();
    expect(aiStore.aiStrategy()).toBeNull();
    expect(aiStore.aiTurnSummary()).toBeNull();
  });

  it('setStaticAiData stores the Solo Command Mode static tuning data', async () => {
    const { aiStore, gameCoreStore } = setup();
    const data = await gameCoreStore.initialize();
    if (!data) {
      throw new Error('Expected initialize() to resolve');
    }

    aiStore.setStaticAiData(data);

    expect(aiStore.aiThreatTrack()).toEqual(THREAT_TRACK);
    expect(aiStore.aiStrategy()).toBe(data.aiStrategy);
  });

  it('isActivePlayerAiControlled reflects aiConfig.aiFactionIds', async () => {
    const { aiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    expect(aiStore.isActivePlayerAiControlled()).toBe(true);
  });

  it('aiDifficultyPreset resolves the preset matching aiConfig.difficulty', async () => {
    const { aiStore, gameCoreStore } = setup();
    const data = await gameCoreStore.initialize();
    if (!data) {
      throw new Error('Expected initialize() to resolve');
    }
    aiStore.setStaticAiData(data);

    expect(aiStore.aiDifficultyPreset()).toEqual({ startingTreasuryDelta: 0, treasuryPerTurn: 3, freeCyberAttackEveryNTurns: 0, threatTrackEnabled: false, sabotageEnabled: false });
  });

  it('incrementThreat dispatches and reports a crossed threshold on level 1', async () => {
    const { aiStore, gameCoreStore } = setup();
    const data = await gameCoreStore.initialize();
    if (!data) {
      throw new Error('Expected initialize() to resolve');
    }
    aiStore.setStaticAiData(data);

    aiStore.incrementThreat('p1');

    expect(aiStore.lastThreatCrossedThreshold()).toEqual({ level: 1, bonus: 'treasury', amount: 5 });
    expect(gameCoreStore.state()?.aiConfig?.threatLevel).toBe(1);
  });

  it('grantFreeTreasury credits the player with no cost', async () => {
    const { aiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    aiStore.grantFreeTreasury('p1', 7, 'test bonus');

    expect(gameCoreStore.state()?.players.find((p) => p.id === 'p1')?.treasury).toBe(17);
  });

  it('narrateAiAction/beginAiTurnLog/finishAiTurnLog groups entries into aiTurnSummary by faction', async () => {
    const { aiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    aiStore.beginAiTurnLog();
    aiStore.narrateAiAction('p1', {
      kind: 'attack',
      message: 'p1 attacked.',
      targetOwnerIds: ['p1', 'neutral', 'rebels'],
      units: [{ unitId: 'tank', quantity: 2 }],
    });
    aiStore.narrateAiAction('p1', { kind: 'purchase', message: 'p1 bought something.' });
    aiStore.finishAiTurnLog();

    const summary = aiStore.aiTurnSummary();
    expect(summary).not.toBeNull();
    expect(summary?.[0]?.playerId).toBe('p1');
    const [attack, purchase] = summary?.[0]?.actions ?? [];
    expect(attack?.kind).toBe('attack');
    expect(attack?.units).toEqual([{ unitId: 'tank', quantity: 2 }]);
    const p1Name = gameCoreStore.state()?.players.find((p) => p.id === 'p1')?.displayName;
    expect(attack?.targets.map((target) => target.name)).toEqual([p1Name ?? '', 'Neutral', 'Rebels']);
    expect(purchase).toEqual({ kind: 'purchase', message: 'p1 bought something.', targets: [], units: [] });
  });

  it('finishAiTurnLog leaves aiTurnSummary untouched when nothing was narrated', async () => {
    const { aiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    aiStore.beginAiTurnLog();
    aiStore.finishAiTurnLog();

    expect(aiStore.aiTurnSummary()).toBeNull();
  });

  it('dismissAiTurnSummary clears the summary', async () => {
    const { aiStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    aiStore.beginAiTurnLog();
    aiStore.narrateAiAction('p1', { kind: 'purchase', message: 'p1 acted.' });
    aiStore.finishAiTurnLog();
    expect(aiStore.aiTurnSummary()).not.toBeNull();

    aiStore.dismissAiTurnSummary();

    expect(aiStore.aiTurnSummary()).toBeNull();
  });
});

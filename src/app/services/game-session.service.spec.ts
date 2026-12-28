import { TestBed } from '@angular/core/testing';
import { aiConfig, faction, player, region, testState, unitDef, TEST_ECONOMY_CONFIG } from '../engine/test-fixtures';
import { CombatStore } from '../state/combat/combat.store';
import { GameCoreStore } from '../state/core/game-core.store';
import { CyberAttackStore } from '../state/cyber/cyber-attack.store';
import { MapUiStore } from '../state/map/map-ui.store';
import { MovementStore } from '../state/movement/movement.store';
import { DataLoaderService, InitialGameData } from './data-loader.service';
import { GameSessionService } from './game-session.service';

describe('GameSessionService', () => {
  const data: InitialGameData = {
    gameState: testState({
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      regions: { front: region({ id: 'front' }) },
      aiConfig: aiConfig(),
    }),
    factions: [faction({ id: 'p1', teamId: 'east' }), faction({ id: 'p2', teamId: 'west' })],
    units: { infantry: unitDef({ id: 'infantry' }) },
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: { presets: {} },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
  };
  const saved = { ...data.gameState, turnNumber: 7 };
  let loader: jasmine.SpyObj<Pick<DataLoaderService, 'loadInitialGameData'>>;
  let session: GameSessionService;

  beforeEach(async () => {
    loader = jasmine.createSpyObj<Pick<DataLoaderService, 'loadInitialGameData'>>(['loadInitialGameData']);
    loader.loadInitialGameData.and.resolveTo(data);
    TestBed.configureTestingModule({ providers: [{ provide: DataLoaderService, useValue: loader }] });
    session = TestBed.inject(GameSessionService);
    await session.start(null);

    // In the middle of a battle, a map action and a rejected move and hack.
    TestBed.inject(CombatStore).openCombat('front');
    TestBed.inject(MapUiStore).setSelected('front');
    TestBed.inject(MapUiStore).armPendingAction({ kind: 'deploy', subjectId: 'infantry', destinations: ['front'] });
    TestBed.inject(MovementStore).reportInvalidDestination();
    TestBed.inject(CyberAttackStore).reactToEvents([{ type: 'CyberAttackRejected', playerId: 'p1', reason: 'no' }]);
  });

  it('starts a saved game without anything left over from the one before', async () => {
    expect(await session.start(saved)).toBeTrue();

    expect(TestBed.inject(GameCoreStore).state()?.turnNumber).toBe(7);
    expect(TestBed.inject(CombatStore).combatRegionId()).toBeNull();
    expect(TestBed.inject(MapUiStore).selectedRegionId()).toBeNull();
    expect(TestBed.inject(MapUiStore).pendingAction()).toBeNull();
    expect(TestBed.inject(MovementStore).movementRejectionReason()).toBeNull();
    expect(TestBed.inject(CyberAttackStore).cyberAttackRejectionReason()).toBeNull();
  });

  it('leaves the running game as it is when the other one cannot be loaded', async () => {
    loader.loadInitialGameData.and.rejectWith(new Error('offline'));
    expect(await session.start(saved)).toBeFalse();

    expect(TestBed.inject(GameCoreStore).state()?.turnNumber).toBe(1);
    expect(TestBed.inject(CombatStore).combatRegionId()).toBe('front');
  });
});

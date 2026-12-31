import { TestBed } from '@angular/core/testing';
import { CyberAttackStore } from './cyber-attack.store';
import { GameCoreStore } from '../core/game-core.store';
import { MapUiStore } from '../map/map-ui.store';
import { DataLoaderService, InitialGameData } from '../../services/data-loader.service';
import { faction, player, region, testState, TEST_ECONOMY_CONFIG } from '../../engine/test-fixtures';

function fakeInitialGameData(overrides: Partial<InitialGameData> = {}): InitialGameData {
  return {
    gameState: testState({
      phase: 'cyberAttack',
      activePlayerId: 'p1',
      players: [player({ id: 'p1', treasury: 10, hackLevel: 6 }), player({ id: 'p2', treasury: 10 })],
      regions: { home: region({ id: 'home', ownerId: null, neighbors: [] }) },
      randomSeed: 1,
    }),
    factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-west' })],
    units: {},
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: { presets: {} },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    ...overrides,
  };
}

describe('CyberAttackStore', () => {
  function setup(fakeData: InitialGameData = fakeInitialGameData()): {
    cyberAttackStore: InstanceType<typeof CyberAttackStore>;
    gameCoreStore: InstanceType<typeof GameCoreStore>;
  } {
    TestBed.configureTestingModule({
      providers: [
        { provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(fakeData) } },
      ],
    });
    return { cyberAttackStore: TestBed.inject(CyberAttackStore), gameCoreStore: TestBed.inject(GameCoreStore) };
  }

  it('starts with no rejection or result message', () => {
    const { cyberAttackStore } = setup();
    expect(cyberAttackStore.cyberAttackRejectionReason()).toBeNull();
    expect(cyberAttackStore.cyberAttackResultMessage()).toBeNull();
  });

  it('hack rejects a teammate and sets cyberAttackRejectionReason', async () => {
    const { cyberAttackStore, gameCoreStore } = setup(
      fakeInitialGameData({ factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-east' })] }),
    );
    await gameCoreStore.initialize();

    cyberAttackStore.hack('p1', 'p2');

    expect(cyberAttackStore.cyberAttackRejectionReason()).toBe('You cannot hack a teammate (PROJECT_RULES.md section 2)');
  });

  it('hack against a rival succeeds and sets a result message, clearing any stale rejection', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    cyberAttackStore.hack('p1', 'p2');

    expect(cyberAttackStore.cyberAttackRejectionReason()).toBeNull();
    expect(cyberAttackStore.cyberAttackResultMessage()).toMatch(/^Hack (succeeded|failed) \(rolled \d, needed 1–6\)/);
  });

  it('shows the die of a hack until the phase ends, holding its result back while it tumbles', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    cyberAttackStore.hack('p1', 'p2');

    expect(cyberAttackStore.cyberRoll()).toEqual(jasmine.objectContaining({ playerId: 'p1', needed: '1–6', succeeded: true }));
    expect(cyberAttackStore.isCyberDieTumbling()).toBeTrue();

    cyberAttackStore.settleCyberDie();
    expect(cyberAttackStore.isCyberDieTumbling()).toBeFalse();

    cyberAttackStore.reactToEvents([{ type: 'PhaseAdvanced', phase: 'attackMoves' }]);
    expect(cyberAttackStore.cyberRoll()).toBeNull();
  });

  it("shows the die of an AI's free hack without a result message of its own", async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    cyberAttackStore.reactToEvents([
      { type: 'AiFreeCyberAttackResolved', playerId: 'p2', targetPlayerId: 'p1', attackRoll: 5, succeeded: false, moneyStolen: 0 },
    ]);

    expect(cyberAttackStore.cyberRoll()).toEqual(jasmine.objectContaining({ roll: 5, succeeded: false }));
    expect(cyberAttackStore.cyberAttackResultMessage()).toBeNull();
  });

  it('upgradeHackLevel succeeds and sets a result message', async () => {
    const { cyberAttackStore, gameCoreStore } = setup(
      fakeInitialGameData({ gameState: testState({ phase: 'cyberAttack', activePlayerId: 'p1', players: [player({ id: 'p1', treasury: 10 })] }) }),
    );
    await gameCoreStore.initialize();

    cyberAttackStore.upgradeHackLevel('p1');

    expect(cyberAttackStore.cyberAttackResultMessage()).toBe('Hack Level upgraded to 2.');
  });

  it('politicalInfluence on a neutral region resolves and sets a result message', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    cyberAttackStore.politicalInfluence('p1', 'home');

    expect(cyberAttackStore.cyberAttackResultMessage()).toMatch(/^Political Influence (succeeded|failed)/);
  });

  it('marks a failed Political Influence result as a warning', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    cyberAttackStore.reactToEvents([
      {
        type: 'PoliticalInfluenceResolved',
        playerId: 'p1',
        regionId: 'home',
        roll: 6,
        succeeded: false,
        capturedRegion: false,
      },
    ]);

    expect(cyberAttackStore.cyberAttackResultTone()).toBe('warning');
    expect(cyberAttackStore.cyberAttackResultMessage()).toBe('Political Influence failed (rolled 6, needed 1–3).');
  });

  it('armHack highlights only hostile capitals and toggles off on a second call', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    const mapUiStore = TestBed.inject(MapUiStore);

    cyberAttackStore.armHack('p1');
    expect(mapUiStore.pendingAction()).toEqual({ kind: 'hack', subjectId: 'p1', destinations: ['p2'] });

    cyberAttackStore.armHack('p1');
    expect(mapUiStore.pendingAction()).toBeNull();
  });

  it('armInfluence highlights neutral regions', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    cyberAttackStore.armInfluence('p1');

    expect(TestBed.inject(MapUiStore).pendingAction()).toEqual({ kind: 'influence', subjectId: 'p1', destinations: ['home'] });
  });

  it('resolvePendingActionAt on a highlighted capital hacks its owner and clears the armed action', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    cyberAttackStore.armHack('p1');

    expect(cyberAttackStore.resolvePendingActionAt('p2')).toBeTrue();

    expect(cyberAttackStore.cyberAttackResultMessage()).toMatch(/^Hack (succeeded|failed)/);
    expect(TestBed.inject(MapUiStore).pendingAction()).toBeNull();
  });

  it('resolvePendingActionAt on a non-highlighted click only cancels, spending nothing', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    cyberAttackStore.armInfluence('p1');

    expect(cyberAttackStore.resolvePendingActionAt(null)).toBeTrue();

    expect(cyberAttackStore.cyberAttackResultMessage()).toBeNull();
    expect(TestBed.inject(MapUiStore).pendingAction()).toBeNull();
  });

  it('resolvePendingActionAt ignores deploy/unload actions', async () => {
    const { cyberAttackStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    TestBed.inject(MapUiStore).armPendingAction({ kind: 'deploy', subjectId: 'tank', destinations: ['home'] });

    expect(cyberAttackStore.resolvePendingActionAt('home')).toBeFalse();
    expect(TestBed.inject(MapUiStore).pendingAction()).not.toBeNull();
  });

  it('reactToEvents clears the rejection reason on a "success elsewhere" event like RegionCaptured', async () => {
    const { cyberAttackStore, gameCoreStore } = setup(
      fakeInitialGameData({ factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-east' })] }),
    );
    await gameCoreStore.initialize();
    cyberAttackStore.hack('p1', 'p2');
    expect(cyberAttackStore.cyberAttackRejectionReason()).not.toBeNull();

    cyberAttackStore.reactToEvents([{ type: 'RegionCaptured', playerId: 'p1', regionId: 'home', previousOwnerId: null }]);

    expect(cyberAttackStore.cyberAttackRejectionReason()).toBeNull();
  });
});

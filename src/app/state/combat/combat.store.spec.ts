import { TestBed } from '@angular/core/testing';
import { CombatStore } from './combat.store';
import { GameCoreStore } from '../core/game-core.store';
import { DataLoaderService, InitialGameData } from '../../services/data-loader.service';
import { AiConfig } from '../../models/ai-config.model';
import { NEUTRAL_ARMY_OWNER_ID, REBEL_OWNER_ID } from '../../core/constants/synthetic-owner-ids.constants';
import { RulesEngine } from '../../engine/rules-engine';
import { aiConfig, faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../../engine/test-fixtures';

function fakeInitialGameData(overrides: Partial<InitialGameData> = {}): InitialGameData {
  return {
    gameState: testState({
      phase: 'buyUnits',
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      regions: {
        front: region({ id: 'front', ownerId: 'p1', neighbors: [] }),
      },
      units: [
        unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'p1', regionId: 'front' }),
        unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
      ],
    }),
    factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-west' })],
    units: { infantry: unitDef({ id: 'infantry', attack: 1, defense: 1 }) },
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: { presets: {} },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    ...overrides,
  };
}

describe('CombatStore', () => {
  function setup(fakeData: InitialGameData = fakeInitialGameData()): {
    combatStore: InstanceType<typeof CombatStore>;
    gameCoreStore: InstanceType<typeof GameCoreStore>;
  } {
    TestBed.configureTestingModule({
      providers: [
        { provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(fakeData) } },
      ],
    });
    return { combatStore: TestBed.inject(CombatStore), gameCoreStore: TestBed.inject(GameCoreStore) };
  }

  it('starts with no open battle and no messages', () => {
    const { combatStore } = setup();
    expect(combatStore.combatRegionId()).toBeNull();
    expect(combatStore.combatRejectionReason()).toBeNull();
    expect(combatStore.combatOutcomeMessage()).toBeNull();
    expect(combatStore.missileStrikeMessage()).toBeNull();
    expect(combatStore.activeCombat()).toBeNull();
  });

  it('openCombat sets the region and clears stale messages; closeCombat clears it again', () => {
    const { combatStore } = setup();
    combatStore.openCombat('front');
    expect(combatStore.combatRegionId()).toBe('front');
    combatStore.closeCombat();
    expect(combatStore.combatRegionId()).toBeNull();
  });

  it('rollCombat rejects outside the Attack Phase and sets combatRejectionReason', async () => {
    const { combatStore, gameCoreStore } = setup();
    await gameCoreStore.initialize(); // fixture phase is 'buyUnits', not 'attack'

    combatStore.rollCombat('p1', 'front');

    expect(combatStore.combatRejectionReason()).toBe('Combat can only be rolled during the Attack Phase');
  });

  it('activeCombat materializes an initial combat once a region is opened, even before any roll', async () => {
    const baseData = fakeInitialGameData();
    const { combatStore, gameCoreStore } = setup(
      fakeInitialGameData({ gameState: { ...baseData.gameState, phase: 'attack' } }),
    );
    await gameCoreStore.initialize();

    combatStore.openCombat('front');

    expect(combatStore.activeCombat()?.step).toBe('attackerRoll');
    expect(combatStore.activeCombat()?.round).toBe(1);
  });

  describe('automaticCasualtyId', () => {
    /** A round is rolled and `defenderId` owes one unit, having a tank and a cheaper infantry. */
    async function pendingCasualty(
      defenderId: string,
      ai: AiConfig | null,
      tankOwnerId = defenderId,
    ): Promise<string | null> {
      const base = fakeInitialGameData();
      const state = {
        ...base.gameState,
        phase: 'attack' as const,
        aiConfig: ai,
        units: [
          unitInstance({ id: 'atk-1', unitId: 'infantry', ownerId: 'p1', regionId: 'front' }),
          unitInstance({ id: 'def-tank', unitId: 'tank', ownerId: tankOwnerId, regionId: 'front' }),
          unitInstance({ id: 'def-infantry', unitId: 'infantry', ownerId: defenderId, regionId: 'front' }),
        ],
      };
      const combat = new RulesEngine().createInitialCombat(state, 'front', 'p1', {});
      const { combatStore, gameCoreStore } = setup({
        ...base,
        gameState: { ...state, combats: { front: { ...combat, step: 'defenderCasualty', pendingDefenderCasualties: 1 } } },
        units: { infantry: unitDef({ id: 'infantry', cost: 5 }), tank: unitDef({ id: 'tank', cost: 8 }) },
      });
      await gameCoreStore.initialize();
      combatStore.openCombat('front');
      return combatStore.automaticCasualtyId();
    }

    it('is the cheapest unit of an AI defender', async () => {
      expect(await pendingCasualty('p2', aiConfig({ aiFactionIds: ['p2'] }))).toBe('def-infantry');
    });

    it('is also chosen for a neutral army', async () => {
      expect(await pendingCasualty(NEUTRAL_ARMY_OWNER_ID, null)).toBe('def-infantry');
    });

    it('leaves the choice to a human defender', async () => {
      expect(await pendingCasualty('p2', null)).toBeNull();
      expect([...TestBed.inject(CombatStore).selectableDefenderIds()]).toEqual(['def-tank', 'def-infantry']);
    });

    it('takes the cheapest unit of a mixed defense when no person commands it', async () => {
      expect(await pendingCasualty(REBEL_OWNER_ID, null, 'p2')).toBe('def-infantry');
      expect(TestBed.inject(CombatStore).selectableDefenderIds().size).toBe(0);
    });

    it('lets a human in a mixed defense choose only among their own units', async () => {
      expect(await pendingCasualty('p2', null, REBEL_OWNER_ID)).toBeNull();
      expect([...TestBed.inject(CombatStore).selectableDefenderIds()]).toEqual(['def-infantry']);
    });
  });

  it('reactToEvents(MissileStrikeDeclared) sets the missile strike message from another store\'s dispatch', async () => {
    const { combatStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    combatStore.reactToEvents([
      { type: 'MissileStrikeDeclared', playerId: 'p1', regionId: 'front', unitInstanceId: 'atk-1' },
    ]);

    expect(combatStore.missileStrikeMessage()).toBe('Missile strike declared on front.');
  });

  it('surfaces a missed missile as a warning message and records a battle win separately', async () => {
    const { combatStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();

    combatStore.reactToEvents([
      {
        type: 'MissileStrikeResolved',
        regionId: 'front',
        missileId: 'missile-a',
        attackRoll: 6,
        outcome: 'miss',
      },
      {
        type: 'RegionCombatResolved',
        regionId: 'front',
        attackerId: 'p1',
        captured: false,
        attackerWon: true,
      },
    ]);

    expect(combatStore.missileWarningMessage()).toContain('missed its target');
    expect(combatStore.combatOutcomeWon()).toBeTrue();
  });

  it('keeps the dice of a finished standalone strike until the board is closed', async () => {
    const { combatStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    const missileResult = { missileId: 'missile-a', attackRoll: 1, interceptRoll: 2, outcome: 'intercepted' as const };

    combatStore.openCombat('front');
    combatStore.reactToEvents([
      {
        type: 'RegionCombatResolved',
        regionId: 'front',
        attackerId: 'p1',
        captured: false,
        attackerWon: false,
        standaloneStrikeOutcome: 'intercepted',
        missileResult,
      },
    ]);
    expect(combatStore.standaloneMissileResult()).toEqual(missileResult);

    combatStore.closeCombat();
    expect(combatStore.standaloneMissileResult()).toBeNull();
  });

  it('leaves the missile toast out while the combat board shows that battle', async () => {
    const { combatStore, gameCoreStore } = setup();
    await gameCoreStore.initialize();
    combatStore.openCombat('front');
    combatStore.reactToEvents([
      { type: 'MissileStrikeResolved', regionId: 'front', missileId: 'missile-a', attackRoll: 6, outcome: 'miss' },
    ]);
    expect(combatStore.missileWarningMessage()).toBeNull();
  });
});

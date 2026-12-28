import { TestBed } from '@angular/core/testing';
import { AttackRecord } from '../models/attack-record.model';
import { GameState } from '../models/game-state.model';
import { RegionCombat } from '../models/region-combat.model';
import { faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../engine/test-fixtures';
import { DataLoaderService, InitialGameData } from './data-loader.service';
import { SAVE_GAME_LOCAL_STORAGE_KEY, SAVE_GAME_VERSION } from './save-game.constants';
import { SaveGameService } from './save-game.service';

describe('SaveGameService', () => {
  const saved = testState({
    players: [player({ id: 'p1' })],
    regions: { front: region({ id: 'front' }), flank: region({ id: 'flank' }) },
    units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'front' })],
  });
  const data: InitialGameData = {
    gameState: saved,
    factions: [faction({ id: 'p1', teamId: 'east' })],
    units: { infantry: unitDef({ id: 'infantry' }) },
    economyConfig: TEST_ECONOMY_CONFIG,
    aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
    aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
    aiDifficulty: { presets: {} },
    aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
  };
  let service: SaveGameService;
  let previousSave: string | null;

  beforeEach(() => {
    previousSave = localStorage.getItem(SAVE_GAME_LOCAL_STORAGE_KEY);
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    service = TestBed.inject(SaveGameService);
  });

  afterEach(() => {
    if (previousSave === null) {
      localStorage.removeItem(SAVE_GAME_LOCAL_STORAGE_KEY);
    } else {
      localStorage.setItem(SAVE_GAME_LOCAL_STORAGE_KEY, previousSave);
    }
  });

  /** Imports a save whose raw JSON differs from today's GameState shape. */
  const load = (overrides: Readonly<Record<string, unknown>>): Promise<GameState> =>
    service.importFromFile(new File([JSON.stringify({ ...saved, ...overrides })], 'save.json'));
  const combat = (overrides: Partial<RegionCombat>): RegionCombat => ({
    regionId: 'front', round: 1, step: 'missileChoice', pendingDefenderCasualties: 0, pendingAttackerCasualties: 0,
    lastAttackerRolls: [], lastDefenderRolls: [], attackerCasualties: [], defenderCasualties: [],
    armedMissileUnitId: null, missileResult: null, ...overrides,
  });
  const fired = combat({
    step: 'missileCasualty',
    pendingDefenderCasualties: 1,
    missileResult: { missileId: 'missile-a', interceptRoll: null, attackRoll: 1, outcome: 'hit' },
  });

  it('turns the single launcher id of an old save into a list', async () => {
    const state = await load({ missileDeclarations: { front: 'rocket' } });
    expect(state.missileDeclarations).toEqual({ front: ['rocket'] });
  });

  it('keeps an old launcher that is armed but has not fired yet', async () => {
    const armed = combat({ step: 'missileRoll', armedMissileUnitId: 'missile-a' });
    const state = await load({ missileDeclarations: { front: 'rocket' }, combats: { front: armed } });
    expect(state.missileDeclarations).toEqual({ front: ['rocket'] });
  });

  it('does not let an old launcher that already fired fire again', async () => {
    const state = await load({ missileDeclarations: { front: 'rocket', flank: 'rocket-2' }, combats: { front: fired } });
    expect(state.missileDeclarations).toEqual({ front: [], flank: ['rocket-2'] });
  });

  it('leaves launchers of a current save untouched, even after one of them fired', async () => {
    const state = await load({ missileDeclarations: { front: ['rocket-2'] }, combats: { front: fired } });
    expect(state.missileDeclarations).toEqual({ front: ['rocket-2'] });
  });

  it('fills in fields that older saves lack', async () => {
    const state = await load({ attackRecords: undefined, tacticalMoveRecords: undefined, teamVictoryOnly: undefined, warRecord: undefined });
    expect(state.attackRecords).toEqual([]);
    expect(state.tacticalMoveRecords).toEqual([]);
    expect(state.teamVictoryOnly).toBeFalse();
    expect(state.warRecord).toEqual({ regionsTaken: {}, unitsLost: {}, largestBattle: null });
  });

  it('stores a save with its version and reads the same game back', () => {
    expect(service.saveToLocalStorage(saved)).toBeTrue();
    expect(JSON.parse(localStorage.getItem(SAVE_GAME_LOCAL_STORAGE_KEY) ?? '{}').saveVersion).toBe(SAVE_GAME_VERSION);
    expect(service.loadFromLocalStorage()).toEqual(saved);
  });

  it('reports storage that is full or blocked instead of failing', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');
    expect(service.saveToLocalStorage(saved)).toBeFalse();
    expect(service.loadFromLocalStorage()).toBeNull();
  });

  it('rejects a save of a newer version', async () => {
    await expectAsync(load({ saveVersion: SAVE_GAME_VERSION + 1 })).toBeRejectedWithError(/newer version/);
  });

  const unit = { ...saved.units[0] };
  const capture: AttackRecord = {
    kind: 'capture', unitInstanceId: 'u1', fromRegionId: 'flank', toRegionId: 'front', movesBefore: 1,
    hadFoughtBefore: false, previousOwnerId: null, satisfactionDelta: { p1: -1 },
  };
  const damaged: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
    ['a unit without a place', { units: [{ ...unit, regionId: undefined }] }],
    ['a unit in an unknown place', { units: [{ ...unit, regionId: 'atlantis' }] }],
    ['two units sharing an id', { units: [unit, unit] }],
    ['an active player who does not play', { activePlayerId: 'nobody' }],
    ['a player without money', { players: [{ ...saved.players[0], treasury: null }] }],
    ['an unknown phase', { phase: 'lunch' }],
    ['a list of regions', { regions: [] }],
    ['a broken battle', { combats: { front: {} } }],
    ['a battle without its casualties', { combats: { front: { ...fired, attackerCasualties: undefined } } }],
    ['a battle with a broken roll', { combats: { front: { ...fired, lastDefenderRolls: [{ roll: 3 }] } } }],
    ['a battle in an unknown step', { combats: { front: { ...fired, step: 'lunch' } } }],
    ['a battle with a broken missile result', { combats: { front: { ...fired, missileResult: {} } } }],
    ['a broken attack record', { attackRecords: [{}] }],
    ['a capture that cannot be undone', { attackRecords: [{ ...capture, satisfactionDelta: { p1: 'x' } }] }],
    ['a broken tactical move', { tacticalMoveRecords: [null] }],
    ['a broken war record', { warRecord: { regionsTaken: {} } }],
  ];
  for (const [what, overrides] of damaged) {
    it(`rejects ${what}`, async () => {
      await expectAsync(load(overrides)).toBeRejectedWithError(/not a valid/);
    });
  }

  it('accepts a battle from before missiles were armed', async () => {
    const { armedMissileUnitId: _armed, ...older } = combat({ step: 'attackerRoll' });
    await expectAsync(load({ combats: { front: older } })).toBeResolved();
  });

  it('keeps the record of a capture', async () => {
    expect((await load({ attackRecords: [capture] })).attackRecords).toEqual([capture]);
  });

  it('tells whether a save still fits the game data', async () => {
    expect(await service.fitsCurrentGame(saved)).toBeTrue();
    expect(await service.fitsCurrentGame({ ...saved, units: [{ ...unit, unitId: 'dragon' }] })).toBeFalse();
  });

  it('rejects a save with units or regions this game does not have', async () => {
    const mismatch = /does not match/;
    await expectAsync(load({ units: [{ ...unit, unitId: 'dragon' }] })).toBeRejectedWithError(mismatch);
    await expectAsync(load({ regions: { front: saved.regions['front'] } })).toBeRejectedWithError(mismatch);
  });

  it('rejects a file that is not a save', async () => {
    await expectAsync(service.importFromFile(new File(['{}'], 'x.json'))).toBeRejectedWithError(/not a valid/);
    await expectAsync(service.importFromFile(new File(['nope'], 'x.json'))).toBeRejectedWithError(/not valid JSON/);
  });
});

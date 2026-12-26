import { GameState } from '../models/game-state.model';
import { RegionCombat } from '../models/region-combat.model';
import { testState } from '../engine/test-fixtures';
import { SaveGameService } from './save-game.service';

describe('SaveGameService', () => {
  const service = new SaveGameService();
  /** Imports a save whose raw JSON differs from today's GameState shape. */
  const load = (overrides: Readonly<Record<string, unknown>>): Promise<GameState> =>
    service.importFromFile(new File([JSON.stringify({ ...testState({}), ...overrides })], 'save.json'));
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

  it('rejects a file that is not a save', async () => {
    await expectAsync(service.importFromFile(new File(['{}'], 'x.json'))).toBeRejectedWithError(/not a valid/);
    await expectAsync(service.importFromFile(new File(['nope'], 'x.json'))).toBeRejectedWithError(/not valid JSON/);
  });
});

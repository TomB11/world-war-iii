import { GameEngineEvent } from '../interfaces/game-events';
import { GameState } from '../models/game-state.model';
import { RegionCombat } from '../models/region-combat.model';
import { WarRecord } from '../models/war-record.model';
import { RulesEngine } from './rules-engine';
import { faction, player, region, testState, unitDef, unitInstance } from './test-fixtures';
import { updateWarRecord } from './war-record';

describe('updateWarRecord', () => {
  const catalog = { infantry: unitDef({ id: 'infantry' }) };
  const factions = { p1: faction({ id: 'p1', teamId: 'west' }), p2: faction({ id: 'p2', teamId: 'east' }) };
  const update = (before: GameState, after: GameState, events: readonly GameEngineEvent[]): WarRecord =>
    updateWarRecord({ before, after, events }, catalog, factions, new RulesEngine());
  const infantry = (id: string, ownerId: string) => unitInstance({ id, unitId: 'infantry', ownerId, regionId: 'field' });
  const combat: RegionCombat = {
    regionId: 'field',
    round: 2,
    step: 'defenderCasualty',
    pendingDefenderCasualties: 1,
    pendingAttackerCasualties: 0,
    lastAttackerRolls: [],
    lastDefenderRolls: [],
    attackerCasualties: [{ instanceId: 'a0', unitId: 'infantry' }],
    defenderCasualties: [{ instanceId: 'd0', unitId: 'infantry' }],
    armedMissileUnitId: null,
    missileResult: null,
  };
  const battle = testState({
    turnNumber: 4,
    players: [player({ id: 'p1' }), player({ id: 'p2' })],
    regions: { field: region({ id: 'field', ownerId: 'p2' }) },
    units: [infantry('a1', 'p1'), infantry('a2', 'p1'), infantry('d1', 'p2')],
    combats: { field: combat },
  });
  const won: GameState = {
    ...battle,
    regions: { field: region({ id: 'field', ownerId: 'p1' }) },
    units: battle.units.filter(({ id }) => id !== 'd1'),
    combats: {},
  };
  const wonEvents: readonly GameEngineEvent[] = [
    { type: 'CasualtyRemoved', regionId: 'field', unitInstanceId: 'd1' },
    { type: 'RegionCaptured', playerId: 'p1', regionId: 'field', previousOwnerId: 'p2' },
    { type: 'RegionCombatResolved', regionId: 'field', attackerId: 'p1', captured: true, attackerWon: true },
  ];

  it('counts the captured region, the lost unit and the whole battle, earlier casualties included', () => {
    expect(update(battle, won, wonEvents)).toEqual({
      regionsTaken: { p1: 1 },
      unitsLost: { p2: 1 },
      largestBattle: {
        locationId: 'field',
        turnNumber: 4,
        attackerId: 'p1',
        defenderId: 'p2',
        attackers: 3,
        defenders: 2,
        attackerLosses: 1,
        defenderLosses: 2,
        attackerWon: true,
      },
    });
  });

  it('keeps an earlier battle that was larger', () => {
    const first = update(battle, won, wonEvents).largestBattle;
    const larger = first && { ...first, attackers: 20 };
    const before = { ...battle, warRecord: { ...battle.warRecord, largestBattle: larger } };
    expect(update(before, won, wonEvents).largestBattle).toBe(larger);
  });

  it('takes a region back off the count when the attack is undone', () => {
    const before = { ...won, warRecord: { ...won.warRecord, regionsTaken: { p1: 2 } } };
    const undone = update(before, { ...before, regions: battle.regions }, [
      { type: 'AttackCancelled', playerId: 'p1', unitInstanceId: 'a1', kind: 'capture', fromRegionId: 'home', toRegionId: 'field' },
    ]);
    expect(undone.regionsTaken).toEqual({ p1: 1 });
  });

  it('credits the liberator of a region that went back to a teammate, and takes it off when undone', () => {
    const freed = { ...won, regions: { field: region({ id: 'field', ownerId: 'ally' }) } };
    const record = update(battle, freed, wonEvents);
    expect(record.regionsTaken).toEqual({ p1: 1 });
    const undone = update({ ...freed, warRecord: record }, { ...freed, regions: battle.regions }, [
      { type: 'AttackCancelled', playerId: 'p1', unitInstanceId: 'a1', kind: 'capture', fromRegionId: 'home', toRegionId: 'field' },
    ]);
    expect(undone.regionsTaken).toEqual({ p1: 0 });
  });

  it('is no battle when only a missile struck, but its victim counts', () => {
    const struck = update(battle, { ...won, regions: battle.regions }, [
      { type: 'CasualtyRemoved', regionId: 'field', unitInstanceId: 'd1' },
      {
        type: 'RegionCombatResolved',
        regionId: 'field',
        attackerId: 'p1',
        captured: false,
        attackerWon: true,
        standaloneStrikeOutcome: 'hit',
      },
    ]);
    expect(struck).toEqual({ regionsTaken: {}, unitsLost: { p2: 1 }, largestBattle: null });
  });

  it('returns the same record when nothing in it changed', () => {
    expect(update(battle, { ...battle, phase: 'attack' }, [])).toBe(battle.warRecord);
  });
});

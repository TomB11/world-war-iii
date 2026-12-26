import unitsJson from '../../data/units.json';
import { GameState } from '../../models/game-state.model';
import { RegionCombat } from '../../models/region-combat.model';
import { UnitDefinition } from '../../models/unit.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { RulesEngine } from '../rules-engine';
import { must, player, region, testState, TEST_ECONOMY_CONFIG, unitInstance } from '../test-fixtures';
import { AttackCommand } from './attack.command';
import { CancelAttackCommand } from './cancel-attack.command';
import { RemoveCasualtyCommand } from './remove-casualty.command';
import { UnloadUnitCommand } from './unload-unit.command';

/** Fighters and Helicopters attacking ships (PROJECT_RULES.md sections 22/26), against the real unit catalog. */
describe('aircraft attacking ships', () => {
  const catalog: Readonly<Record<string, UnitDefinition>> = Object.fromEntries(
    (unitsJson.units as readonly UnitDefinition[]).map((unit) => [unit.id, unit]),
  );
  const rules = new RulesEngine();
  const zone = (id: string, neighbors: string[], coast: string[]) => ({
    id, label: id, position: { x: 0, y: 0 }, neighbors, adjacentRegionIds: coast,
  });
  // base - near-sea - far-sea - other
  const baseState = (units: readonly UnitInstance[]): GameState =>
    testState({
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      regions: { base: region({ id: 'base', ownerId: 'p1' }), other: region({ id: 'other', ownerId: 'p1' }) },
      seaZones: { 'near-sea': zone('near-sea', ['far-sea'], ['base']), 'far-sea': zone('far-sea', ['near-sea'], ['other']) },
      units: [unitInstance({ id: 'enemy', unitId: 'destroyer', ownerId: 'p2', regionId: 'far-sea' }), ...units],
    });
  const own = (id: string, unitId: string, regionId: string, extra: Partial<UnitInstance> = {}) =>
    unitInstance({ id, unitId, ownerId: 'p1', regionId, movesRemaining: catalog[unitId].movement, ...extra });
  const attack = (state: GameState, id: string) =>
    new AttackCommand('p1', id, 'far-sea', catalog, TEST_ECONOMY_CONFIG, {}).execute(state);
  const launch = (state: GameState, id: string) =>
    new UnloadUnitCommand('p1', id, 'far-sea', catalog, TEST_ECONOMY_CONFIG, {}).execute(state).state;
  const win = (state: GameState): GameState => {
    const combat: RegionCombat = {
      regionId: 'far-sea', round: 1, step: 'defenderCasualty', pendingDefenderCasualties: 1, pendingAttackerCasualties: 0,
      lastAttackerRolls: [], lastDefenderRolls: [], attackerCasualties: [], defenderCasualties: [],
      armedMissileUnitId: null, missileResult: null,
    };
    return new RemoveCasualtyCommand('p1', 'far-sea', 'enemy', catalog, TEST_ECONOMY_CONFIG).execute({
      ...state, phase: 'attack', combats: { 'far-sea': combat },
    }).state;
  };
  const find = (state: GameState, id: string) => must(state.units.find((unit) => unit.id === id), id);

  for (const unitId of ['fighter', 'helicopter']) {
    it(`lets a ${unitId} open a battle against ships and fly back to its region after winning`, () => {
      const attacked = attack(baseState([own('air', unitId, 'base')]), 'air').state;
      expect(find(attacked, 'air')).toEqual(jasmine.objectContaining({ regionId: 'far-sea', hasFoughtThisTurn: true }));
      expect(rules.getContestedRegionIds({ ...attacked, phase: 'attack' }, 'p1', {}, catalog)).toEqual(['far-sea']);

      const won = win(attacked);
      expect(find(won, 'air').regionId).toBe('base');
      expect(won.combats).toEqual({});
    });
  }

  it('does not offer empty sea zones, nor ships to Airborne Infantry', () => {
    const state = baseState([own('air', 'fighter', 'base'), own('para', 'infantry-airborne', 'base')]);
    expect(rules.getLegalAttackTargets(state, find(state, 'air'), catalog, {})).toEqual(['far-sea']);
    expect(rules.getLegalAttackTargets(state, find(state, 'para'), catalog, {})).toEqual([]);
    expect(attack(state, 'para').events[0]?.type).toBe('MovementRejected');
  });

  it('can be cancelled', () => {
    const before = baseState([own('air', 'fighter', 'base')]);
    const cancelled = new CancelAttackCommand('p1', 'air', catalog, TEST_ECONOMY_CONFIG).execute(attack(before, 'air').state);
    expect(cancelled.state.units).toEqual(before.units);
  });

  describe('from a carrier', () => {
    const carrierState = () =>
      baseState([
        own('carrier', 'aircraft-carrier', 'near-sea'),
        own('air', 'fighter', 'near-sea', { transportedBy: 'carrier' }),
      ]);

    it('takes off against ships and lands back on board', () => {
      const launched = launch(carrierState(), 'air');
      expect(find(launched, 'air')).toEqual(jasmine.objectContaining({ regionId: 'far-sea', transportedBy: null }));
      expect(find(win(launched), 'air')).toEqual(
        jasmine.objectContaining({ regionId: 'near-sea', transportedBy: 'carrier' }),
      );
    });

    it('flies to the nearest own region when the carrier is gone, and is lost without one', () => {
      const launched = launch(carrierState(), 'air');
      const sunk = { ...launched, units: launched.units.filter((unit) => unit.id !== 'carrier') };
      expect(find(win(sunk), 'air')).toEqual(jasmine.objectContaining({ regionId: 'other', transportedBy: null }));
      expect(win({ ...sunk, regions: {} }).units).toEqual([]);
    });

    describe('that has meanwhile opened its own battle elsewhere', () => {
      /** The carrier sits in "near-sea" with an enemy ship, its battle there still unresolved. */
      const carrierBusy = (): GameState => {
        const launched = launch(carrierState(), 'air');
        const enemy = unitInstance({ id: 'enemy-2', unitId: 'destroyer', ownerId: 'p2', regionId: 'near-sea' });
        const record = { ...launched.attackRecords[0], unitInstanceId: 'carrier', fromRegionId: 'far-sea', toRegionId: 'near-sea' };
        return {
          ...launched,
          units: [...launched.units, enemy],
          attackRecords: [...launched.attackRecords, { ...record, kind: 'contest', launchedFromTransportId: undefined }],
        };
      };

      it('lands elsewhere instead of joining that battle', () => {
        const won = win(carrierBusy());
        expect(rules.getContestedRegionIds(won, 'p1', {}, catalog)).toEqual(['near-sea']);
        expect(find(won, 'air')).toEqual(jasmine.objectContaining({ regionId: 'other', transportedBy: null }));
      });

      it('still boards it when the aircraft would otherwise be lost', () => {
        const won = win({ ...carrierBusy(), regions: {} });
        expect(find(won, 'air')).toEqual(jasmine.objectContaining({ regionId: 'near-sea', transportedBy: 'carrier' }));
      });
    });
  });

  it('keeps a sea battle pending after the aircraft that opened it is shot down next to an own ship', () => {
    const state = baseState([own('ship', 'destroyer', 'far-sea')]);
    expect(rules.getContestedRegionIds(state, 'p1', {}, catalog)).toEqual([]);
    const underWay = { ...state, combats: { 'far-sea': rules.createInitialCombat(state, 'far-sea', 'p1', catalog) } };
    expect(rules.getContestedRegionIds(underWay, 'p1', {}, catalog)).toEqual(['far-sea']);
  });
});

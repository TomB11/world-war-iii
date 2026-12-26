import unitsJson from '../../data/units.json';
import { CommandResult } from '../../interfaces/command';
import { MissileOutcome } from '../../models/region-combat.model';
import { GameState } from '../../models/game-state.model';
import { UnitDefinition } from '../../models/unit.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { REBEL_OWNER_ID } from '../../core/constants/synthetic-owner-ids.constants';
import { RulesEngine } from '../rules-engine';
import { player, region, testState, TEST_ECONOMY_CONFIG, unitInstance } from '../test-fixtures';
import { AdvancePhaseCommand } from './advance-phase.command';
import { AttackCommand } from './attack.command';
import { CancelAttackCommand } from './cancel-attack.command';
import { FireMissileCommand } from './fire-missile.command';
import { RemoveCasualtyCommand } from './remove-casualty.command';
import { SelectMissileCommand } from './select-missile.command';

/** A missile strike with no ground attack (PROJECT_RULES.md section 15), played through every command it touches. */
describe('standalone missile strike', () => {
  const catalog: Readonly<Record<string, UnitDefinition>> = Object.fromEntries(
    (unitsJson.units as readonly UnitDefinition[]).map((unit) => [unit.id, unit]),
  );
  const rules = new RulesEngine();
  const baseState = (missiles = 1, defenders: readonly UnitInstance[] = [], extra: Partial<GameState> = {}): GameState =>
    testState({
      players: [player({ id: 'p1', reserve: [{ unitId: 'missile-a', quantity: missiles }] }), player({ id: 'p2' })],
      regions: {
        home: region({ id: 'home', ownerId: 'p1', neighbors: ['front', 'flank', 'empty'] }),
        front: region({ id: 'front', ownerId: 'p2', neighbors: ['home'] }),
        flank: region({ id: 'flank', ownerId: 'p2', neighbors: ['home'] }),
        empty: region({ id: 'empty', ownerId: 'p2', neighbors: ['home'] }),
      },
      units: [
        unitInstance({ id: 'rocket', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }),
        unitInstance({ id: 'rocket-2', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }),
        unitInstance({ id: 'def-front', unitId: 'infantry', ownerId: 'p2', regionId: 'front' }),
        unitInstance({ id: 'def-flank', unitId: 'infantry', ownerId: 'p2', regionId: 'flank' }),
        ...defenders,
      ],
      ...extra,
    });
  const declare = (state: GameState, launcher: string, target: string): CommandResult =>
    new AttackCommand('p1', launcher, target, catalog, TEST_ECONOMY_CONFIG, {}).execute(state);
  const select = (state: GameState, target: string): CommandResult =>
    new SelectMissileCommand('p1', target, 'missile-a', catalog).execute(state);
  const contested = (state: GameState) => rules.getContestedRegionIds(state, 'p1', {}, catalog);
  const armed = (state: GameState): GameState => select({ ...declare(state, 'rocket', 'front').state, phase: 'attack' }, 'front').state;
  /** Fires with the first seed that gives the wanted outcome. */
  const fire = (state: GameState, wanted: MissileOutcome): CommandResult => {
    for (let randomSeed = 1; randomSeed < 500; randomSeed += 1) {
      const result = new FireMissileCommand('p1', 'front', catalog).execute({ ...state, randomSeed });
      if (result.events.some((event) => event.type === 'MissileStrikeResolved' && event.outcome === wanted)) {
        return result;
      }
    }
    throw new Error(`no seed gives "${wanted}"`);
  };
  const advance = (state: GameState) => new AdvancePhaseCommand('p1', catalog).execute(state);

  it('is a battle that must be resolved before leaving the Attack Phase', () => {
    const state: GameState = { ...declare(baseState(), 'rocket', 'front').state, phase: 'attack' };
    expect(contested(state)).toEqual(['front']);
    expect(advance(state).events[0]?.type).toBe('PhaseAdvanceRejected');
  });

  it('destroys one unit on a hit, then ends without a capture', () => {
    const hit = fire(armed(baseState()), 'hit').state;
    expect(hit.combats['front'].step).toBe('missileCasualty');
    expect(contested(hit)).toEqual(['front']);

    const done = new RemoveCasualtyCommand('p1', 'front', 'def-front', catalog, TEST_ECONOMY_CONFIG).execute(hit);
    expect(done.events[1]).toEqual(
      jasmine.objectContaining({ type: 'RegionCombatResolved', attackerWon: true, captured: false, standaloneStrikeOutcome: 'hit' }),
    );
    expect(done.state.units.some((unit) => unit.id === 'def-front')).toBe(false);
    expect(done.state.regions['front'].ownerId).toBe('p2');
    expect(done.state.players[0].reserve).toEqual([]);
    expect(done.state.combats).toEqual({});
    expect(done.state.missileDeclarations).toEqual({});
    expect(done.state.attackRecords).toEqual([]);
    expect(advance(done.state).state.phase).toBe('tacticalMoves');
  });

  it('simply ends on a miss or an interception', () => {
    const miss = fire(armed(baseState()), 'miss');
    const defended = baseState(1, [unitInstance({ id: 'aa', unitId: 'rocket-system', ownerId: 'p2', regionId: 'front' })]);
    const intercepted = fire(armed(defended), 'intercepted');
    for (const result of [miss, intercepted]) {
      expect(result.events[result.events.length - 1]?.type).toBe('RegionCombatResolved');
      expect(contested(result.state)).toEqual([]);
      expect(result.state.combats).toEqual({});
      expect(result.state.units.some((unit) => unit.id === 'def-front')).toBe(true);
    }
    // The battle is gone from the state, so the event has to carry the dice for the battle report.
    const diceOf = (result: CommandResult) =>
      result.events.flatMap((event) => (event.type === 'RegionCombatResolved' ? [event.missileResult] : []));
    expect(diceOf(miss)).toEqual([
      { missileId: 'missile-a', outcome: 'miss', attackRoll: jasmine.any(Number), interceptRoll: null },
    ]);
    expect(diceOf(intercepted)).toEqual([
      { missileId: 'missile-a', outcome: 'intercepted', attackRoll: jasmine.any(Number), interceptRoll: jasmine.any(Number) },
    ]);
  });

  it('does not hand a region to surviving rebels', () => {
    const rebels = ['r1', 'r2'].map((id) => unitInstance({ id, unitId: 'infantry', ownerId: REBEL_OWNER_ID, regionId: 'front' }));
    const hit = fire(armed(baseState(1, rebels)), 'hit').state;
    const done = new RemoveCasualtyCommand('p1', 'front', 'r1', catalog, TEST_ECONOMY_CONFIG).execute(hit).state;
    expect(done.regions['front'].ownerId).toBe('p2');
  });

  it('still opens a normal battle when own units attack the same region', () => {
    const joined = armed(baseState(1, [unitInstance({ id: 'atk', unitId: 'tank', ownerId: 'p1', regionId: 'front' })]));
    expect(fire(joined, 'miss').state.combats['front'].step).toBe('attackerRoll');
  });

  it('needs a separate missile for every strike, and a defended target', () => {
    const first = declare(baseState(1), 'rocket', 'front').state;
    expect(declare(first, 'rocket-2', 'flank').events[0]?.type).toBe('MovementRejected');
    const twoMissiles = declare(baseState(2), 'rocket', 'front').state;
    expect(declare(twoMissiles, 'rocket-2', 'flank').events[0]?.type).toBe('MissileStrikeDeclared');
    expect(declare(baseState(1), 'rocket', 'empty').events[0]?.type).toBe('MovementRejected');
    expect([...rules.getMissileStrikeTargets(first, first.units[0], catalog, {}).keys()].sort()).toEqual(['flank', 'front']);
  });

  describe('with several launchers on one region', () => {
    const guards = [unitInstance({ id: 'def-2', unitId: 'tank', ownerId: 'p2', regionId: 'front' })];
    const bothDeclared = (extra: readonly UnitInstance[] = guards): GameState =>
      declare(declare(baseState(2, extra), 'rocket', 'front').state, 'rocket-2', 'front').state;
    const casualty = (state: GameState, id: string): CommandResult =>
      new RemoveCasualtyCommand('p1', 'front', id, catalog, TEST_ECONOMY_CONFIG).execute(state);
    const firstArmed = (state: GameState): GameState => select({ ...state, phase: 'attack' }, 'front').state;

    it('accepts one missile from each launcher, but only one per launcher', () => {
      const state = bothDeclared();
      expect(state.missileDeclarations['front']).toEqual(['rocket', 'rocket-2']);
      expect(declare({ ...state, players: baseState(9).players }, 'rocket', 'front').events[0]?.type).toBe('MovementRejected');
    });

    it('withdraws only the cancelled launcher', () => {
      const state = new CancelAttackCommand('p1', 'rocket', catalog, TEST_ECONOMY_CONFIG).execute(bothDeclared()).state;
      expect(state.missileDeclarations['front']).toEqual(['rocket-2']);
    });

    it('fires them one after another and ends after the last, never capturing', () => {
      const firstHit = casualty(fire(firstArmed(bothDeclared()), 'hit').state, 'def-front').state;
      expect(firstHit.combats['front'].step).toBe('missileChoice');
      expect(contested(firstHit)).toEqual(['front']);
      const done = casualty(fire(firstArmed(firstHit), 'hit').state, 'def-2').state;
      expect(done.units.some((unit) => unit.regionId === 'front')).toBe(false);
      expect(done.regions['front'].ownerId).toBe('p2');
      expect(done.players[0].reserve).toEqual([]);
      expect(done.combats).toEqual({});
      expect(done.missileDeclarations).toEqual({});
    });

    it('goes on after a miss and still reports an earlier hit at the end', () => {
      expect(fire(firstArmed(bothDeclared()), 'miss').state.combats['front'].step).toBe('missileChoice');
      const firstHit = casualty(fire(firstArmed(bothDeclared()), 'hit').state, 'def-front').state;
      const last = fire(firstArmed(firstHit), 'miss');
      expect(last.events).toContain(
        jasmine.objectContaining({ type: 'RegionCombatResolved', attackerWon: true, standaloneStrikeOutcome: 'hit' }),
      );
    });

    it('keeps the remaining missiles once nobody is left to hit', () => {
      const done = casualty(fire(firstArmed(bothDeclared([])), 'hit').state, 'def-front').state;
      expect(done.players[0].reserve).toEqual([{ unitId: 'missile-a', quantity: 1 }]);
      expect(done.missileDeclarations).toEqual({});
      expect(contested(done)).toEqual([]);
    });

    it('continues with the ground battle after the last missile', () => {
      const attacker = unitInstance({ id: 'atk', unitId: 'tank', ownerId: 'p1', regionId: 'front' });
      const afterFirst = fire(firstArmed(bothDeclared([...guards, attacker])), 'miss').state;
      expect(fire(firstArmed(afterFirst), 'miss').state.combats['front'].step).toBe('attackerRoll');
    });
  });

  it('never arms the same last missile for two battles at once', () => {
    const mixed = baseState(1);
    const state: GameState = {
      ...mixed,
      phase: 'attack',
      players: [
        player({ id: 'p1', reserve: [{ unitId: 'missile-a', quantity: 1 }, { unitId: 'missile-b', quantity: 1 }] }),
        player({ id: 'p2' }),
      ],
      missileDeclarations: { front: ['rocket'], flank: ['rocket-2'] },
    };
    const armedFront = select(state, 'front').state;
    expect(select(armedFront, 'flank').events[0]?.type).toBe('CombatRejected');
  });
});

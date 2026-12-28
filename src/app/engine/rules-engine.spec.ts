import { RulesEngine } from './rules-engine';
import { faction, player, region, unitDef, unitInstance, testState } from './test-fixtures';
import { UnitDefinition } from '../models/unit.model';
import { Faction } from '../models/faction.model';

describe('RulesEngine AI control', () => {
  const rules = new RulesEngine();

  it('supports AI and human factions within the same alliance', () => {
    const state = testState({
      players: [
        player({ id: 'euto', factionId: 'euto' }),
        player({ id: 'usa', factionId: 'usa' }),
        player({ id: 'seato', factionId: 'seato' }),
        player({ id: 'russia', factionId: 'russia' }),
      ],
      aiConfig: {
        doctrine: 'aggressor',
        difficulty: 'normal',
        aiFactionIds: ['seato', 'russia'],
        threatLevel: 0,
        totalWarActive: false,
      },
    });
    const factions: Readonly<Record<string, Faction>> = {
      euto: faction({ id: 'euto', teamId: 'team-west' }),
      usa: faction({ id: 'usa', teamId: 'team-west' }),
      seato: faction({ id: 'seato', teamId: 'team-west' }),
      russia: faction({ id: 'russia', teamId: 'team-east' }),
    };

    expect(rules.isAiControlled(state, 'euto', factions)).toBe(false);
    expect(rules.isAiControlled(state, 'usa', factions)).toBe(false);
    expect(rules.isAiControlled(state, 'seato', factions)).toBe(true);
    expect(rules.isAiControlled(state, 'russia', factions)).toBe(true);
  });

  it('keeps recognizing AI teams from legacy saves', () => {
    const state = testState({
      players: [player({ id: 'russia', factionId: 'russia' })],
      aiConfig: {
        doctrine: 'fortress',
        difficulty: 'normal',
        aiFactionIds: [],
        aiTeamId: 'team-east',
        threatLevel: 0,
        totalWarActive: false,
      },
    });
    const factions = {
      russia: faction({ id: 'russia', teamId: 'team-east' }),
    };

    expect(rules.isAiControlled(state, 'russia', factions)).toBe(true);
  });
});

describe('RulesEngine movement/attack reach (computeReach)', () => {
  const rules = new RulesEngine();

  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land', movement: 2 }),
    fighter: unitDef({ id: 'fighter', category: 'air', movement: 3 }),
    destroyer: unitDef({ id: 'destroyer', category: 'naval', movement: 2 }),
    submarine: unitDef({
      id: 'submarine',
      category: 'naval',
      movement: 2,
      navalBypassBlockedUnitIds: ['destroyer'],
      submarineSurpriseAttack: true,
    }),
    'stealth-boat': unitDef({ id: 'stealth-boat', category: 'naval', movement: 2 }),
  };

  it('reaches an empty friendly-adjacent region as a move, multi-hop up to movesRemaining', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: null, neighbors: ['a', 'c'] }),
        c: region({ id: 'c', ownerId: null, neighbors: ['b'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 2 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});

    expect(moves.get('b')).toBe(1);
    expect(moves.get('c')).toBe(2);
  });

  it('does not go beyond movesRemaining', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: null, neighbors: ['a', 'c'] }),
        c: region({ id: 'c', ownerId: null, neighbors: ['b'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 1 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});

    expect(moves.has('b')).toBe(true);
    expect(moves.has('c')).toBe(false);
  });

  it('lists an enemy-owned neighbor as an attack target, not a move', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: 'p2', neighbors: ['a'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 1 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});
    const attacks = rules.getReachableAttacks(state, unit, catalog, {});

    expect(moves.has('b')).toBe(false);
    expect(attacks.get('b')).toBe(1);
  });

  it('blocks a land unit from pathing through enemy-held territory to reach farther regions', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: 'p2', neighbors: ['a', 'c'] }),
        c: region({ id: 'c', ownerId: null, neighbors: ['b'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 3 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});
    const attacks = rules.getReachableAttacks(state, unit, catalog, {});

    expect(attacks.get('b')).toBe(1);
    expect(moves.has('c')).toBe(false);
    expect(attacks.has('c')).toBe(false);
  });

  it('an air unit ignores terrain ownership and reaches through enemy territory by hop count alone', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: 'p2', neighbors: ['a', 'c'] }),
        c: region({ id: 'c', ownerId: null, neighbors: ['b'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'fighter', ownerId: 'p1', regionId: 'a', movesRemaining: 2 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});

    expect(moves.get('c')).toBe(2);
  });

  it('an air unit can cross sea zones to attack from an island without land neighbors', () => {
    const state = testState({
      regions: {
        island: region({ id: 'island', ownerId: 'p1', neighbors: [] }),
        coast: region({ id: 'coast', ownerId: 'p2', neighbors: [] }),
      },
      seaZones: {
        sea1: { id: 'sea1', label: '1', position: { x: 0, y: 0 }, neighbors: ['sea2'], adjacentRegionIds: ['island'] },
        sea2: { id: 'sea2', label: '2', position: { x: 1, y: 0 }, neighbors: ['sea1'], adjacentRegionIds: ['coast'] },
      },
      units: [unitInstance({ id: 'fighter-1', unitId: 'fighter', ownerId: 'p1', regionId: 'island', movesRemaining: 3 })],
    });

    const attacks = rules.getReachableAttacks(state, state.units[0], catalog, {});

    expect(attacks.get('coast')).toBe(3);
  });

  it('treats a surviving hostile Fighter as a battle defender when the region owner brings units back in', () => {
    const state = testState({
      activePlayerId: 'p2',
      regions: {
        home: region({ id: 'home', ownerId: 'p2', neighbors: ['occupied'] }),
        occupied: region({ id: 'occupied', ownerId: 'p2', neighbors: ['home'] }),
      },
      units: [
        unitInstance({ id: 'inf-1', unitId: 'infantry', ownerId: 'p2', regionId: 'home', movesRemaining: 1 }),
        unitInstance({ id: 'inf-2', unitId: 'infantry', ownerId: 'p2', regionId: 'occupied' }),
        unitInstance({ id: 'fighter-1', unitId: 'fighter', ownerId: 'p1', regionId: 'occupied' }),
      ],
    });

    const attacks = rules.getLegalAttackTargets(state, state.units[0], catalog, {});
    const contested = rules.getContestedRegionIds(state, 'p2', {}, {});

    expect(attacks).toContain('occupied');
    expect(contested).toContain('occupied');
  });

  it('a naval unit moves only through sea zones, following SeaZone.neighbors', () => {
    const state = testState({
      seaZones: {
        's1': { id: 's1', label: '1', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
        's2': { id: 's2', label: '2', position: { x: 0, y: 0 }, neighbors: ['s1'], adjacentRegionIds: [] },
      },
      units: [unitInstance({ id: 'u1', unitId: 'destroyer', ownerId: 'p1', regionId: 's1', movesRemaining: 1 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});

    expect(moves.get('s2')).toBe(1);
  });

  it('lets a land unit cross a strait only when it owns both sides', () => {
    const withoutBothSides = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: [] }),
        b: region({ id: 'b', ownerId: 'p2', neighbors: [] }),
      },
      straits: [{ id: 'strait-1', regionA: 'a', regionB: 'b' }],
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 1 })],
    });
    const withBothSides = testState({
      ...withoutBothSides,
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: [] }),
        b: region({ id: 'b', ownerId: 'p1', neighbors: [] }),
      },
    });

    const blockedMoves = rules.getReachableMoves(withoutBothSides, withoutBothSides.units[0], catalog, {});
    const allowedMoves = rules.getReachableMoves(withBothSides, withBothSides.units[0], catalog, {});

    expect(blockedMoves.has('b')).toBe(false);
    expect(allowedMoves.get('b')).toBe(1);
  });

  it('never lets a land unit walk across a strait only aircraft can cross', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: [] }),
        b: region({ id: 'b', ownerId: 'p1', neighbors: [] }),
      },
      straits: [{ id: 'wide', regionA: 'a', regionB: 'b', aircraftOnly: true }],
      units: [
        unitInstance({ id: 'east', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 3 }),
        unitInstance({ id: 'west', unitId: 'infantry', ownerId: 'p1', regionId: 'b', movesRemaining: 3 }),
        unitInstance({ id: 'plane', unitId: 'plane', ownerId: 'p1', regionId: 'a', movesRemaining: 3 }),
      ],
    });
    const units = { ...catalog, plane: unitDef({ id: 'plane', category: 'air', movement: 3 }) };
    const reach = state.units.map((unit) => [...rules.getReachableMoves(state, unit, units, {}).keys()]);
    expect(reach).toEqual([[], [], ['b']]);
  });

  it('opens a strait to land units only the turn after its far side was captured', () => {
    const state = (turnNumber: number) =>
      testState({
        turnNumber,
        regions: {
          a: region({ id: 'a', ownerId: 'p1', neighbors: [] }),
          b: region({ id: 'b', ownerId: 'p1', neighbors: ['c'], capturedOnTurn: 3 }),
          c: region({ id: 'c', ownerId: 'p2', neighbors: ['b'] }),
        },
        straits: [{ id: 'strait-1', regionA: 'a', regionB: 'b' }],
        units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 2 })],
      });
    const reach = (turnNumber: number) => {
      const current = state(turnNumber);
      return {
        moves: [...rules.getReachableMoves(current, current.units[0], catalog, {}).keys()],
        attacks: [...rules.getReachableAttacks(current, current.units[0], catalog, {}).keys()],
      };
    };
    expect(reach(3)).toEqual({ moves: [], attacks: [] });
    expect(reach(4)).toEqual({ moves: ['b'], attacks: ['c'] });
  });

  it('treats a region defended by a neutral garrison as hostile (attack target, not a move)', () => {
    const state = testState({
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: null, neighbors: ['a'] }),
      },
      units: [
        unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 1 }),
        unitInstance({ id: 'garrison-1', unitId: 'infantry', ownerId: 'neutral', regionId: 'b' }),
      ],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});
    const attacks = rules.getReachableAttacks(state, unit, catalog, {});

    expect(moves.has('b')).toBe(false);
    expect(attacks.get('b')).toBe(1);
  });

  it('lists an enemy-occupied sea zone as a naval attack target, not a move (PROJECT_RULES.md section 30 extension)', () => {
    const state = testState({
      seaZones: {
        s1: { id: 's1', label: '1', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
        s2: { id: 's2', label: '2', position: { x: 0, y: 0 }, neighbors: ['s1'], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'u1', unitId: 'destroyer', ownerId: 'p1', regionId: 's1', movesRemaining: 1 }),
        unitInstance({ id: 'enemy-ship', unitId: 'destroyer', ownerId: 'p2', regionId: 's2' }),
      ],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});
    const attacks = rules.getReachableAttacks(state, unit, catalog, {});

    expect(moves.has('s2')).toBe(false);
    expect(attacks.get('s2')).toBe(1);
  });

  it('an empty sea zone is a move for a naval unit, never an attack target', () => {
    const state = testState({
      seaZones: {
        s1: { id: 's1', label: '1', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
        s2: { id: 's2', label: '2', position: { x: 0, y: 0 }, neighbors: ['s1'], adjacentRegionIds: [] },
      },
      units: [unitInstance({ id: 'u1', unitId: 'destroyer', ownerId: 'p1', regionId: 's1', movesRemaining: 1 })],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, {});
    const attacks = rules.getReachableAttacks(state, unit, catalog, {});

    expect(moves.get('s2')).toBe(1);
    expect(attacks.has('s2')).toBe(false);
  });

  it('a submarine can pass through a non-destroyer enemy ship and continue for its full two-zone movement', () => {
    const state = testState({
      seaZones: {
        s1: { id: 's1', label: '1', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
        s2: { id: 's2', label: '2', position: { x: 0, y: 0 }, neighbors: ['s1', 's3'], adjacentRegionIds: [] },
        s3: { id: 's3', label: '3', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'sub', unitId: 'submarine', ownerId: 'p1', regionId: 's1', movesRemaining: 2 }),
        unitInstance({ id: 'enemy-boat', unitId: 'stealth-boat', ownerId: 'p2', regionId: 's2' }),
      ],
    });

    const moves = rules.getReachableMoves(state, state.units[0], catalog, {});
    const attacks = rules.getReachableAttacks(state, state.units[0], catalog, {});

    expect(moves.get('s2')).toBe(1);
    expect(moves.get('s3')).toBe(2);
    expect(attacks.get('s2')).toBe(1);
  });

  it('an enemy Destroyer blocks a submarine from entering or passing through its sea zone', () => {
    const state = testState({
      seaZones: {
        s1: { id: 's1', label: '1', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
        s2: { id: 's2', label: '2', position: { x: 0, y: 0 }, neighbors: ['s1', 's3'], adjacentRegionIds: [] },
        s3: { id: 's3', label: '3', position: { x: 0, y: 0 }, neighbors: ['s2'], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'sub', unitId: 'submarine', ownerId: 'p1', regionId: 's1', movesRemaining: 2 }),
        unitInstance({ id: 'enemy-destroyer', unitId: 'destroyer', ownerId: 'p2', regionId: 's2' }),
      ],
    });

    const moves = rules.getReachableMoves(state, state.units[0], catalog, {});
    const attacks = rules.getReachableAttacks(state, state.units[0], catalog, {});

    expect(moves.has('s2')).toBe(false);
    expect(moves.has('s3')).toBe(false);
    expect(attacks.get('s2')).toBe(1);
  });
});

describe('RulesEngine team alliance (PROJECT_RULES.md section 2 — teammates never fight each other)', () => {
  const rules = new RulesEngine();
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land', movement: 2 }),
    destroyer: unitDef({ id: 'destroyer', category: 'naval', movement: 2 }),
  };
  const factions: Readonly<Record<string, Faction>> = {
    p1: faction({ id: 'p1', teamId: 'team-east' }),
    p2: faction({ id: 'p2', teamId: 'team-east' }),
    p3: faction({ id: 'p3', teamId: 'team-west' }),
  };

  it('never lists a teammate-owned region as an attack target, even though it lists a non-teammate identically-shaped neighbor as one', () => {
    const state = testState({
      players: [player({ id: 'p1' }), player({ id: 'p2' }), player({ id: 'p3' })],
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['ally', 'enemy'] }),
        ally: region({ id: 'ally', ownerId: 'p2', neighbors: ['a'] }),
        enemy: region({ id: 'enemy', ownerId: 'p3', neighbors: ['a'] }),
      },
      units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 1 })],
    });
    const unit = state.units[0];

    const attacks = rules.getReachableAttacks(state, unit, catalog, factions);

    expect(attacks.has('ally')).toBe(false);
    expect(attacks.get('enemy')).toBe(1);
  });

  it('a teammate\'s garrison in a neutral region is never an attack target, and does not block pathing through it to reach farther regions', () => {
    const state = testState({
      players: [player({ id: 'p1' }), player({ id: 'p2' }), player({ id: 'p3' })],
      regions: {
        a: region({ id: 'a', ownerId: 'p1', neighbors: ['b'] }),
        b: region({ id: 'b', ownerId: null, neighbors: ['a', 'c'] }),
        c: region({ id: 'c', ownerId: null, neighbors: ['b'] }),
      },
      units: [
        unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'a', movesRemaining: 2 }),
        unitInstance({ id: 'ally-garrison', unitId: 'infantry', ownerId: 'p2', regionId: 'b' }),
      ],
    });
    const unit = state.units[0];

    const moves = rules.getReachableMoves(state, unit, catalog, factions);
    const attacks = rules.getReachableAttacks(state, unit, catalog, factions);

    // 'b' itself isn't a legal move destination (it isn't empty — an
    // ally's garrison sits there — nor owned by this player), but it's
    // never an attack target either (a teammate's garrison isn't hostile),
    // and the path through it to the empty 'c' beyond stays open.
    expect(attacks.has('b')).toBe(false);
    expect(moves.has('b')).toBe(false);
    expect(moves.get('c')).toBe(2);
  });

  it('two teammates\' ships may share a sea zone without it ever counting as contested', () => {
    const state = testState({
      phase: 'attack',
      activePlayerId: 'p1',
      players: [player({ id: 'p1' }), player({ id: 'p2' }), player({ id: 'p3' })],
      seaZones: {
        's1': { id: 's1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'u1', unitId: 'destroyer', ownerId: 'p1', regionId: 's1' }),
        unitInstance({ id: 'u2', unitId: 'destroyer', ownerId: 'p2', regionId: 's1' }),
      ],
    });

    expect(rules.getContestedRegionIds(state, 'p1', factions, {})).toEqual([]);
  });

  it('still reports a region contested when a true (non-allied) rival shares it', () => {
    const state = testState({
      phase: 'attack',
      activePlayerId: 'p1',
      players: [player({ id: 'p1' }), player({ id: 'p2' }), player({ id: 'p3' })],
      regions: {
        front: region({ id: 'front', ownerId: 'p1', neighbors: [] }),
      },
      units: [
        unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'front' }),
        unitInstance({ id: 'u2', unitId: 'infantry', ownerId: 'p3', regionId: 'front' }),
      ],
    });

    expect(rules.getContestedRegionIds(state, 'p1', factions, {})).toEqual(['front']);
  });

  it('does not open combat for a submarine that only passed through an occupied sea zone', () => {
    const state = testState({
      phase: 'attack',
      activePlayerId: 'p1',
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      seaZones: {
        sea1: { id: 'sea1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'sub', unitId: 'submarine', ownerId: 'p1', regionId: 'sea1' }),
        unitInstance({ id: 'boat', unitId: 'stealth-boat', ownerId: 'p2', regionId: 'sea1' }),
      ],
    });

    expect(rules.getContestedRegionIds(state, 'p1', {}, {})).toEqual([]);
  });

  it('opens a naval battle when the co-location came from an explicit attack', () => {
    const state = testState({
      phase: 'attack',
      activePlayerId: 'p1',
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      seaZones: {
        sea1: { id: 'sea1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: [] },
      },
      units: [
        unitInstance({ id: 'sub', unitId: 'submarine', ownerId: 'p1', regionId: 'sea1' }),
        unitInstance({ id: 'boat', unitId: 'stealth-boat', ownerId: 'p2', regionId: 'sea1' }),
      ],
      attackRecords: [
        {
          kind: 'contest',
          unitInstanceId: 'sub',
          fromRegionId: 'sea2',
          toRegionId: 'sea1',
          movesBefore: 2,
          hadFoughtBefore: false,
        },
      ],
    });

    expect(rules.getContestedRegionIds(state, 'p1', {}, {})).toEqual(['sea1']);
  });
});

describe('RulesEngine.isCombatParticipant (PROJECT_RULES.md section 30 extension: naval battles)', () => {
  const rules = new RulesEngine();
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land' }),
    'rocket-system': unitDef({ id: 'rocket-system', category: 'support' }),
    fighter: unitDef({ id: 'fighter', category: 'air' }),
    destroyer: unitDef({ id: 'destroyer', category: 'naval' }),
  };

  it('a unit not embarked always participates, regardless of category', () => {
    const unit = unitInstance({ id: 'u1', unitId: 'destroyer', ownerId: 'p1', regionId: 's1' });
    expect(rules.isCombatParticipant(unit, catalog)).toBe(true);
  });

  it('embarked land/support cargo never participates', () => {
    const infantryCargo = unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 's1', transportedBy: 'ship-1' });
    const rocketCargo = unitInstance({ id: 'u2', unitId: 'rocket-system', ownerId: 'p1', regionId: 's1', transportedBy: 'ship-1' });
    expect(rules.isCombatParticipant(infantryCargo, catalog)).toBe(false);
    expect(rules.isCombatParticipant(rocketCargo, catalog)).toBe(false);
  });

  it('embarked air cargo (a carried Fighter/Helicopter) still participates', () => {
    const fighterCargo = unitInstance({ id: 'u1', unitId: 'fighter', ownerId: 'p1', regionId: 's1', transportedBy: 'carrier-1' });
    expect(rules.isCombatParticipant(fighterCargo, catalog)).toBe(true);
  });
});

describe('RulesEngine.hasPendingMissileStrike / createInitialCombat (PROJECT_RULES.md section 15)', () => {
  const rules = new RulesEngine();
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    'missile-a': unitDef({ id: 'missile-a', category: 'missile' }),
  };

  it('is false with no declaration for the region', () => {
    const state = testState({ missileDeclarations: {} });
    expect(rules.hasPendingMissileStrike(state, 'front', 'p1', catalog)).toBe(false);
  });

  it('is false when declared but the player has no missile in Reserve', () => {
    const state = testState({
      missileDeclarations: { front: ['launcher-1'] },
      units: [unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' })],
      players: [player({ id: 'p1' })],
    });
    expect(rules.hasPendingMissileStrike(state, 'front', 'p1', catalog)).toBe(false);
  });

  it('is true once declared by this player and their Reserve holds a missile', () => {
    const state = testState({
      missileDeclarations: { front: ['launcher-1'] },
      units: [unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' })],
      players: [player({ id: 'p1', reserve: [{ unitId: 'missile-a', quantity: 1 }] })],
    });
    expect(rules.hasPendingMissileStrike(state, 'front', 'p1', catalog)).toBe(true);
    expect(rules.createInitialCombat(state, 'front', 'p1', catalog).step).toBe('missileChoice');
  });

  it('is false for a declaration owned by a different player', () => {
    const state = testState({
      missileDeclarations: { front: ['launcher-1'] },
      units: [unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'p2', regionId: 'home' })],
      players: [player({ id: 'p1', reserve: [{ unitId: 'missile-a', quantity: 1 }] })],
    });
    expect(rules.hasPendingMissileStrike(state, 'front', 'p1', catalog)).toBe(false);
  });

  it('opens a declared submarine attack with the surprise roll', () => {
    const seaCatalog: Readonly<Record<string, UnitDefinition>> = {
      submarine: unitDef({
        id: 'submarine',
        category: 'naval',
        submarineSurpriseAttack: true,
        navalBypassBlockedUnitIds: ['destroyer'],
      }),
      'stealth-boat': unitDef({ id: 'stealth-boat', category: 'naval' }),
    };
    const state = testState({
      seaZones: {
        'sea-1': { id: 'sea-1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: [] },
      },
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      units: [
        unitInstance({ id: 'sub', unitId: 'submarine', ownerId: 'p1', regionId: 'sea-1' }),
        unitInstance({ id: 'boat', unitId: 'stealth-boat', ownerId: 'p2', regionId: 'sea-1' }),
      ],
      attackRecords: [
        {
          kind: 'contest',
          unitInstanceId: 'sub',
          fromRegionId: 'sea-2',
          toRegionId: 'sea-1',
          movesBefore: 2,
          hadFoughtBefore: false,
        },
      ],
    });

    expect(rules.createInitialCombat(state, 'sea-1', 'p1', seaCatalog).step).toBe('submarineSurpriseRoll');
  });
});

describe('RulesEngine.getMissileStrikeTargets / getLegalAttackTargets (PROJECT_RULES.md section 16 — Missile B range)', () => {
  const rules = new RulesEngine();
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land', attack: 1 }),
    'rocket-system': unitDef({ id: 'rocket-system', category: 'support', attack: 0, canDeclareMissile: true }),
    'missile-a': unitDef({ id: 'missile-a', category: 'missile' }),
    'missile-b': unitDef({ id: 'missile-b', category: 'missile', missileRange: 2 }),
  };

  function twoHopState(reserve: readonly { unitId: string; quantity: number }[]) {
    return testState({
      players: [player({ id: 'p1', reserve }), player({ id: 'p2' })],
      regions: {
        home: region({ id: 'home', ownerId: 'p1', neighbors: ['mid'] }),
        mid: region({ id: 'mid', ownerId: 'p1', neighbors: ['home', 'far'] }),
        far: region({ id: 'far', ownerId: 'p2', neighbors: ['mid'] }),
      },
      units: [
        unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }),
        unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'far' }),
      ],
    });
  }

  it('only reaches 1 hop with an empty Reserve', () => {
    const state = twoHopState([]);
    const launcher = state.units[0];
    expect([...rules.getMissileStrikeTargets(state, launcher, catalog, {}).keys()]).toEqual([]);
    expect(rules.getLegalAttackTargets(state, launcher, catalog, {})).toEqual([]);
  });

  it('only reaches 1 hop while holding just a Missile A', () => {
    const state = twoHopState([{ unitId: 'missile-a', quantity: 1 }]);
    const launcher = state.units[0];
    expect([...rules.getMissileStrikeTargets(state, launcher, catalog, {}).keys()]).toEqual([]);
  });

  it('flies over a hostile region in between to reach the 2-hop target with a Missile B', () => {
    const state = testState({
      players: [player({ id: 'p1', reserve: [{ unitId: 'missile-b', quantity: 1 }] }), player({ id: 'p2' })],
      regions: {
        home: region({ id: 'home', ownerId: 'p1', neighbors: ['mid'] }),
        mid: region({ id: 'mid', ownerId: 'p2', neighbors: ['home', 'far'] }),
        far: region({ id: 'far', ownerId: 'p2', neighbors: ['mid'] }),
      },
      units: [
        unitInstance({ id: 'launcher-1', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }),
        unitInstance({ id: 'def-1', unitId: 'infantry', ownerId: 'p2', regionId: 'mid' }),
        unitInstance({ id: 'def-2', unitId: 'infantry', ownerId: 'p2', regionId: 'far' }),
      ],
    });
    const targets = [...rules.getMissileStrikeTargets(state, state.units[0], catalog, {}).keys()];
    expect(targets).toContain('mid');
    expect(targets).toContain('far');
  });

  it('reaches the 2-hop hostile region while holding a Missile B', () => {
    const state = twoHopState([{ unitId: 'missile-b', quantity: 1 }]);
    const launcher = state.units[0];
    expect([...rules.getMissileStrikeTargets(state, launcher, catalog, {}).keys()]).toEqual(['far']);
    expect(rules.getLegalAttackTargets(state, launcher, catalog, {})).toEqual(['far']);
  });

  it('leaves an ordinary (non-canDeclareMissile) unit on its normal movement-based reach, unaffected by missile logic', () => {
    const state = twoHopState([]);
    const infantryAttacker = unitInstance({ id: 'inf-1', unitId: 'infantry', ownerId: 'p1', regionId: 'mid', movesRemaining: 1 });
    // An ordinary unit at 'mid' (1 hop from 'far') reaches it via normal reach, missile range never enters into it.
    expect(rules.getLegalAttackTargets(state, infantryAttacker, catalog, {})).toEqual(['far']);
  });
});

describe('RulesEngine deploy destinations (PROJECT_RULES.md section 18)', () => {
  const rules = new RulesEngine();
  const catalog: Readonly<Record<string, UnitDefinition>> = {
    infantry: unitDef({ id: 'infantry', category: 'land' }),
    destroyer: unitDef({ id: 'destroyer', category: 'naval' }),
    'missile-a': unitDef({ id: 'missile-a', category: 'missile' }),
  };

  it('excludes a factory region the player does not own, has no factory, or captured this very turn', () => {
    const state = testState({
      turnNumber: 3,
      regions: {
        owned: region({ id: 'owned', ownerId: 'p1', factory: 2 }),
        enemy: region({ id: 'enemy', ownerId: 'p2', factory: 2 }),
        'no-factory': region({ id: 'no-factory', ownerId: 'p1', factory: 0 }),
        'just-captured': region({ id: 'just-captured', ownerId: 'p1', factory: 2, capturedOnTurn: 3 }),
      },
    });

    expect(rules.getDeployDestinations(state, 'p1', 'infantry', catalog)).toEqual(['owned']);
  });

  it('excludes a region once its factory capacity is used up this turn', () => {
    const state = testState({
      regions: { owned: region({ id: 'owned', ownerId: 'p1', factory: 1 }) },
      unitsDeployedThisTurn: { owned: 1 },
    });

    expect(rules.getDeployDestinations(state, 'p1', 'infantry', catalog)).toEqual([]);
  });

  it('returns adjacent sea zones (not the region itself) for a naval unit', () => {
    const state = testState({
      regions: { coast: region({ id: 'coast', ownerId: 'p1', factory: 1, neighbors: [] }) },
      seaZones: {
        'sea-1': { id: 'sea-1', label: '1', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: ['coast'] },
      },
    });

    expect(rules.getDeployDestinations(state, 'p1', 'destroyer', catalog)).toEqual(['sea-1']);
    // A land unit deploys directly at the region itself, not the sea zone.
    expect(rules.getDeployDestinations(state, 'p1', 'infantry', catalog)).toEqual(['coast']);
  });

  it('is always empty for a missile — it never has a physical presence on the map (PROJECT_RULES.md section 15)', () => {
    const state = testState({
      regions: { owned: region({ id: 'owned', ownerId: 'p1', factory: 2 }) },
    });

    expect(rules.getDeployDestinations(state, 'p1', 'missile-a', catalog)).toEqual([]);
  });
});

describe('RulesEngine.getHostileOwnerIds', () => {
  const rules = new RulesEngine();
  const factions: Readonly<Record<string, Faction>> = {
    a: faction({ id: 'a', teamId: 'west' }),
    b: faction({ id: 'b', teamId: 'west' }),
    c: faction({ id: 'c', teamId: 'east' }),
  };
  const players = [
    player({ id: 'p1', factionId: 'a' }),
    player({ id: 'p2', factionId: 'b' }),
    player({ id: 'p3', factionId: 'c' }),
  ];

  it('lists the owner first, then other hostile armies, without duplicates, allies or the player', () => {
    const state = testState({
      players,
      regions: { r: region({ id: 'r', ownerId: 'p3' }) },
      units: ['rebels', 'p3', 'p2', 'p1'].map((ownerId) => unitInstance({ id: `u-${ownerId}`, unitId: 'infantry', ownerId, regionId: 'r' })),
    });
    expect(rules.getHostileOwnerIds(state, 'r', 'p1', factions)).toEqual(['p3', 'rebels']);
  });

  it('reports an unowned region as neutral', () => {
    const state = testState({ players, regions: { r: region({ id: 'r', ownerId: null }) } });
    expect(rules.getHostileOwnerIds(state, 'r', 'p1', factions)).toEqual(['neutral']);
  });

  it('uses only the units present in a sea zone', () => {
    const state = testState({ players, units: [unitInstance({ id: 'u', unitId: 'infantry', ownerId: 'p3', regionId: 'sea-1' })] });
    expect(rules.getHostileOwnerIds(state, 'sea-1', 'p1', factions)).toEqual(['p3']);
  });
});

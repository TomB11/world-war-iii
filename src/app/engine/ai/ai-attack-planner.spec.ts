import { GameState } from '../../models/game-state.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { player, region, testState, unitInstance } from '../test-fixtures';
import { NEUTRAL_ARMY_OWNER_ID } from '../../core/constants/synthetic-owner-ids.constants';
import { AiAttackPlanner } from './ai-attack-planner';
import { AI_TEST_UNITS, aiContext } from './ai-test-fixtures';

describe('AiAttackPlanner', () => {
  let nextId = 0;
  const units = (ownerId: string, regionId: string, ...unitIds: string[]): UnitInstance[] =>
    unitIds.map((unitId) =>
      unitInstance({
        id: `${ownerId}-${unitId}-${(nextId += 1)}`,
        unitId,
        ownerId,
        regionId,
        movesRemaining: AI_TEST_UNITS[unitId].movement,
      }),
    );
  const players = ['p1', 'p2', 'p3', 'p4'].map((id) => player({ id }));
  const plan = (state: Partial<GameState>, excluded: ReadonlySet<string> = new Set()) =>
    new AiAttackPlanner(aiContext(testState({ players, ...state })), 0).bestAttack(excluded);

  const border = {
    home: region({ id: 'home', ownerId: 'p1', value: 1, neighbors: ['rich', 'poor'] }),
    rich: region({ id: 'rich', ownerId: 'p3', value: 6, neighbors: ['home'] }),
    poor: region({ id: 'poor', ownerId: 'p3', value: 2, neighbors: ['home'] }),
  };

  it('prefers the more valuable of two equally defended targets, and moves on once that one is excluded', () => {
    const state = {
      regions: border,
      units: [
        ...units('p1', 'home', 'tank', 'tank', 'tank', 'tank'),
        ...units('p3', 'rich', 'infantry'),
        ...units('p3', 'poor', 'infantry'),
      ],
    };
    expect(plan(state)?.targetId).toBe('rich');
    expect(plan(state, new Set(['rich']))?.targetId).toBe('poor');
  });

  it('counts public anger against a neutral target only', () => {
    const scoreAgainst = (ownerId: string | null): number =>
      plan({
        regions: { home: { ...border.home, neighbors: ['rich'] }, rich: { ...border.rich, ownerId } },
        units: [
          ...units('p1', 'home', 'tank', 'tank', 'tank', 'tank'),
          ...units(ownerId ?? NEUTRAL_ARMY_OWNER_ID, 'rich', 'infantry'),
        ],
      })?.score ?? 0;
    expect(scoreAgainst('p3')).toBeGreaterThan(scoreAgainst(null));
  });

  it('attacks nothing when the odds are bad everywhere', () => {
    expect(
      plan({
        regions: border,
        units: [
          ...units('p1', 'home', 'tank', 'infantry'),
          ...units('p3', 'rich', 'tank', 'tank', 'tank', 'tank'),
          ...units('p3', 'poor', 'tank', 'tank', 'tank', 'tank'),
        ],
      }),
    ).toBeNull();
  });

  it('sends only as many units as the attack needs', () => {
    const best = plan({
      regions: border,
      units: [...units('p1', 'home', ...Array<string>(12).fill('tank')), ...units('p3', 'rich', 'infantry')],
    });
    expect(best?.targetId).toBe('rich');
    expect(best?.unitIds.length).toBeLessThan(6);
    expect(best?.winChance).toBeGreaterThan(0.8);
  });

  it('opens an attack with missiles from several launchers when that makes it worth launching', () => {
    const launchers = units('p1', 'home', 'rocket-system', 'rocket-system');
    const state = (missiles: number): Partial<GameState> => ({
      regions: { home: { ...border.home, neighbors: ['rich'] }, rich: border.rich },
      players: players.map((entry) =>
        entry.id === 'p1' ? { ...entry, reserve: [{ unitId: 'missile-b', quantity: missiles }] } : entry,
      ),
      units: [...launchers, ...units('p1', 'home', 'tank', 'tank'), ...units('p3', 'rich', 'tank', 'tank')],
    });
    expect(plan(state(0))).toBeNull();
    expect(plan(state(2))?.strikeLauncherIds).toEqual(launchers.map((unit) => unit.id));
  });

  it('never attacks a teammate, even an undefended one', () => {
    expect(
      plan({
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['ally'] }),
          ally: region({ id: 'ally', ownerId: 'p2', value: 6, neighbors: ['home'] }),
        },
        units: units('p1', 'home', 'tank', 'tank'),
      }),
    ).toBeNull();
  });

  it('does not strip a threatened capital to take a neighbour', () => {
    expect(
      plan({
        regions: {
          'p1-capital': region({ id: 'p1-capital', ownerId: 'p1', value: 6, neighbors: ['empty', 'army'] }),
          empty: region({ id: 'empty', ownerId: 'p3', value: 2, neighbors: ['p1-capital'] }),
          army: region({ id: 'army', ownerId: 'p3', value: 2, neighbors: ['p1-capital'] }),
        },
        units: [
          ...units('p1', 'p1-capital', 'infantry', 'infantry'),
          ...units('p3', 'army', 'tank', 'tank', 'tank', 'tank'),
        ],
      }),
    ).toBeNull();
  });

  it('loads a transport to capacity and lands everyone on an overseas target', () => {
    const [ship] = units('p1', 'sea-a', 'land-transport');
    const troops = units('p1', 'island', 'infantry', 'infantry', 'helicopter', 'infantry');
    const best = plan({
      regions: {
        island: region({ id: 'island', ownerId: 'p1' }),
        coast: region({ id: 'coast', ownerId: 'p3', value: 6 }),
      },
      seaZones: {
        'sea-a': { id: 'sea-a', label: 'A', position: { x: 0, y: 0 }, neighbors: ['sea-b'], adjacentRegionIds: ['island'] },
        'sea-b': { id: 'sea-b', label: 'B', position: { x: 0, y: 0 }, neighbors: ['sea-a'], adjacentRegionIds: ['coast'] },
      },
      units: [ship, ...troops.map((unit) => ({ ...unit, movesRemaining: 1 })), ...units('p3', 'coast', 'rocket-system')],
    });
    expect(best?.targetId).toBe('coast');
    expect(best?.sealifts.length).toBe(1);
    expect(best?.sealifts[0]).toEqual(
      jasmine.objectContaining({ transportId: ship.id, pickupZoneId: 'sea-a', dropZoneId: 'sea-b' }),
    );
    expect(best?.sealifts[0].landingUnitIds.length).toBe(3);
  });

  it('leaves aircraft out of a landing on an empty region, which they cannot capture', () => {
    const [ship] = units('p1', 'sea-a', 'land-transport');
    const [infantry] = units('p1', 'island', 'infantry');
    const aircraft = units('p1', 'base', 'fighter', 'helicopter');
    const best = plan({
      regions: {
        island: region({ id: 'island', ownerId: 'p1' }),
        base: region({ id: 'base', ownerId: 'p1', neighbors: ['coast'] }),
        coast: region({ id: 'coast', ownerId: 'p3', value: 6, neighbors: ['base'] }),
      },
      seaZones: {
        'sea-a': {
          id: 'sea-a', label: 'A', position: { x: 0, y: 0 }, neighbors: [], adjacentRegionIds: ['island', 'coast'],
        },
      },
      units: [ship, infantry, ...aircraft],
    });

    expect(best?.targetId).toBe('coast');
    expect(best?.unitIds).toEqual([]);
    expect(best?.sealifts[0].landingUnitIds).toEqual([infantry.id]);
  });

  it('flies aircraft out to a carrier to strike a target beyond their own range', () => {
    const zone = (id: string, neighbors: string[], adjacentRegionIds: string[]) => ({
      id, label: id, position: { x: 0, y: 0 }, neighbors, adjacentRegionIds,
    });
    const [ship] = units('p1', 's2', 'aircraft-carrier');
    const fighters = units('p1', 'home', 'fighter', 'fighter', 'fighter');
    const best = plan({
      regions: {
        home: region({ id: 'home', ownerId: 'p1' }),
        coast: region({ id: 'coast', ownerId: 'p3', value: 6 }),
      },
      seaZones: {
        s1: zone('s1', ['s2'], ['home']),
        s2: zone('s2', ['s1', 's3'], []),
        s3: zone('s3', ['s2', 's4'], []),
        s4: zone('s4', ['s3'], ['coast']),
      },
      // Coast is five steps from home, a Fighter flies four.
      units: [ship, ...fighters, ...units('p1', 'coast', 'infantry'), ...units('p3', 'coast', 'infantry')],
    });

    expect(best?.targetId).toBe('coast');
    expect(best?.unitIds).toEqual([]);
    expect(best?.sealifts[0]).toEqual(jasmine.objectContaining({ transportId: ship.id, dropZoneId: 's4' }));
    expect(best?.sealifts[0].boardingUnitIds.length).toBeGreaterThan(0);
  });
});

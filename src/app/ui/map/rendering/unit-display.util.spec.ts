import { UnitCategory } from '../../../models/unit.model';
import { unitInstance } from '../../../engine/test-fixtures';
import { countUnitGroups, countUnitOwners, unitDetailAt } from './unit-display.util';

const CATEGORIES: Readonly<Record<string, UnitCategory>> = {
  infantry: 'land',
  'infantry-airborne': 'air',
  tank: 'land',
  'rocket-system': 'support',
  fighter: 'air',
  helicopter: 'air',
  destroyer: 'naval',
};

describe('unit display', () => {
  it('shows more detail the closer the map is', () => {
    expect(unitDetailAt(1)).toBe('token');
    expect(unitDetailAt(2)).toBe('summary');
    expect(unitDetailAt(4)).toBe('full');
  });

  it('counts units by kind and leaves out the kinds with none', () => {
    const units = ['tank', 'rocket-system', 'destroyer'].map((unitId, index) =>
      unitInstance({ id: `u${index}`, unitId, ownerId: 'usa', regionId: 'home' }),
    );
    expect(countUnitGroups(units, (unitId) => CATEGORIES[unitId])).toEqual([
      { kind: 'vehicle', unitId: 'tank', count: 2 },
      { kind: 'naval', unitId: 'destroyer', count: 1 },
    ]);
  });

  it('never shows a silhouette of a unit that is not there', () => {
    const units = ['infantry', 'infantry', 'infantry-airborne', 'helicopter', 'fighter', 'fighter'].map((unitId, index) =>
      unitInstance({ id: `u${index}`, unitId, ownerId: 'usa', regionId: 'home' }),
    );
    expect(countUnitGroups(units, (unitId) => CATEGORIES[unitId])).toEqual([
      { kind: 'infantry', unitId: 'infantry', count: 3 },
      { kind: 'air', unitId: 'fighter', count: 3 },
    ]);
  });

  it('keeps the two sides of a pending battle apart', () => {
    const units = [
      unitInstance({ id: 'a', unitId: 'tank', ownerId: 'usa', regionId: 'home' }),
      unitInstance({ id: 'b', unitId: 'tank', ownerId: 'china', regionId: 'home' }),
      unitInstance({ id: 'c', unitId: 'tank', ownerId: 'usa', regionId: 'home' }),
    ];
    expect(countUnitOwners(units)).toEqual([
      { ownerId: 'usa', count: 2 },
      { ownerId: 'china', count: 1 },
    ]);
  });
});

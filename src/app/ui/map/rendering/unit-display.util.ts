import { UnitCategory } from '../../../models/unit.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { UnitDetail, UnitGroupCount, UnitOwnerCount } from '../../../interfaces/unit-display';
import {
  FULL_FROM_SCALE,
  SUMMARY_FROM_SCALE,
  UNIT_GROUP_BY_CATEGORY,
  UNIT_GROUP_ORDER,
} from './unit-display.constants';

export function unitDetailAt(scale: number): UnitDetail {
  if (scale < SUMMARY_FROM_SCALE) {
    return 'token';
  }
  return scale < FULL_FROM_SCALE ? 'summary' : 'full';
}

/** How many land, air and naval units there are, leaving out the kinds with none. */
export function countUnitGroups(
  units: readonly UnitInstance[],
  categoryOf: (unitId: string) => UnitCategory | undefined,
): readonly UnitGroupCount[] {
  return UNIT_GROUP_ORDER.map((kind) => ({
    kind,
    count: units.filter((unit) => UNIT_GROUP_BY_CATEGORY[categoryOf(unit.unitId) ?? 'land'] === kind).length,
  })).filter((group) => group.count > 0);
}

/** How many units each side has here; more than one side only while a battle is pending. */
export function countUnitOwners(units: readonly UnitInstance[]): readonly UnitOwnerCount[] {
  const counts = new Map<string, number>();
  for (const unit of units) {
    counts.set(unit.ownerId, (counts.get(unit.ownerId) ?? 0) + 1);
  }
  return [...counts].map(([ownerId, count]) => ({ ownerId, count }));
}

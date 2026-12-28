import { UnitCategory } from '../../../models/unit.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { UnitDetail, UnitGroupCount, UnitGroupKind, UnitOwnerCount } from '../../../interfaces/unit-display';
import { UNIT_ICON_ORDER } from './unit-icon-config';
import {
  FOOT_UNIT_IDS,
  FULL_FROM_SCALE,
  SUMMARY_FROM_SCALE,
  UNIT_GROUP_BY_CATEGORY,
  UNIT_GROUP_ORDER,
} from './unit-display.constants';

/**
 * The zoom that icons, numbers and outlines are sized for. They keep their
 * size on the screen, except when a phone shows the whole map in a few
 * centimeters: there they shrink too, or they would cover each other.
 */
export function iconScaleAt(scale: number): number {
  return scale < 1 ? Math.sqrt(scale) : scale;
}

export function unitDetailAt(scale: number): UnitDetail {
  if (scale < SUMMARY_FROM_SCALE) {
    return 'token';
  }
  return scale < FULL_FROM_SCALE ? 'summary' : 'full';
}

function groupOf(unitId: string, category: UnitCategory | undefined): UnitGroupKind {
  return FOOT_UNIT_IDS.includes(unitId) ? 'infantry' : UNIT_GROUP_BY_CATEGORY[category ?? 'land'];
}

/** The unit type there is most of; a tie goes to the one drawn first in a full cluster. */
function mostCommonUnitId(unitIds: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const unitId of unitIds) {
    counts.set(unitId, (counts.get(unitId) ?? 0) + 1);
  }
  const [first] = [...counts].sort(
    ([idA, countA], [idB, countB]) => countB - countA || UNIT_ICON_ORDER.indexOf(idA) - UNIT_ICON_ORDER.indexOf(idB),
  );
  return first?.[0] ?? '';
}

/** How many foot soldiers, vehicles, aircraft and ships there are, leaving out the kinds with none. */
export function countUnitGroups(
  units: readonly UnitInstance[],
  categoryOf: (unitId: string) => UnitCategory | undefined,
): readonly UnitGroupCount[] {
  return UNIT_GROUP_ORDER.flatMap((kind) => {
    const unitIds = units.map(({ unitId }) => unitId).filter((unitId) => groupOf(unitId, categoryOf(unitId)) === kind);
    return unitIds.length > 0 ? [{ kind, unitId: mostCommonUnitId(unitIds), count: unitIds.length }] : [];
  });
}

/** How many units each side has here; more than one side only while a battle is pending. */
export function countUnitOwners(units: readonly UnitInstance[]): readonly UnitOwnerCount[] {
  const counts = new Map<string, number>();
  for (const unit of units) {
    counts.set(unit.ownerId, (counts.get(unit.ownerId) ?? 0) + 1);
  }
  return [...counts].map(([ownerId, count]) => ({ ownerId, count }));
}

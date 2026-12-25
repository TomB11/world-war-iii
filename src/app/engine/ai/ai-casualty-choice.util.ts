import { UnitDefinition } from '../../models/unit.model';
import { UnitInstance } from '../../models/unit-instance.model';

/**
 * The order in which a side gives up its units: cheapest first. With
 * `protectCapturer`, its best ground-holding unit goes last, because a battle
 * won with only aircraft left standing captures nothing. BattleOdds assumes
 * exactly this order, so an estimate matches how the AI then fights.
 */
export function casualtyOrder<T extends { readonly unitId: string }>(
  units: readonly T[],
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  protectCapturer: boolean,
): readonly T[] {
  const costOf = (unit: T): number => unitCatalog[unit.unitId]?.cost ?? 0;
  const order = [...units].sort((a, b) => costOf(a) - costOf(b));
  if (!protectCapturer) {
    return order;
  }
  for (let index = order.length - 1; index >= 0; index -= 1) {
    if (unitCatalog[order[index].unitId]?.canCapture !== false) {
      const [capturer] = order.splice(index, 1);
      order.push(capturer);
      break;
    }
  }
  return order;
}

/** The unit to remove next. `candidates` must be non-empty — callers only ask while a casualty is pending. */
export function chooseCasualtyUnit(
  candidates: readonly UnitInstance[],
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  protectCapturer = false,
): string {
  return casualtyOrder(candidates, unitCatalog, protectCapturer)[0].id;
}

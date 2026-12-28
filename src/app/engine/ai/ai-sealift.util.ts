import { AiContext } from '../../interfaces/ai-context';
import { AiSealift } from '../../models/ai-plan.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { attackPower, boardingZones, defendersAt, isTransport, pickPassengers, sailingRange } from './ai-situation.util';

/**
 * Finds which transports can land troops on `targetId` this turn, and with
 * whom: each ship may first sail to where units can board it (from the coast,
 * or by flying out), take as many as fit, sail on, and land them all. Ships are added strongest first for
 * as long as `needsMore` says the landing is still too weak.
 */
export function planSealifts(
  context: AiContext,
  targetId: string,
  committedUnitIds: ReadonlySet<string>,
  needsMore: (passengers: readonly UnitInstance[]) => boolean,
  mayBoard: (unit: UnitInstance) => boolean,
): readonly AiSealift[] {
  const { state, playerId } = context;
  const usedIds = new Set(committedUnitIds);
  const lifts: AiSealift[] = [];
  const passengers: UnitInstance[] = [];
  const transports = state.units.filter(
    (unit) => unit.ownerId === playerId && isTransport(context, unit) && !unit.hasFoughtThisTurn,
  );
  const remaining = new Set(transports);

  while (remaining.size > 0 && needsMore(passengers)) {
    let best: { ship: UnitInstance; lift: AiSealift; landing: readonly UnitInstance[]; power: number } | null = null;
    for (const ship of remaining) {
      const option = bestLift(context, ship, targetId, (unit) => !usedIds.has(unit.id) && mayBoard(unit));
      const power = option ? attackPower(context, option.landing) : 0;
      if (option && power > (best?.power ?? 0)) {
        best = { ship, ...option, power };
      }
    }
    if (!best) {
      break;
    }
    remaining.delete(best.ship);
    lifts.push(best.lift);
    for (const unit of best.landing) {
      usedIds.add(unit.id);
      passengers.push(unit);
    }
  }
  return lifts;
}

function bestLift(
  context: AiContext,
  ship: UnitInstance,
  targetId: string,
  isFree: (unit: UnitInstance) => boolean,
): { readonly lift: AiSealift; readonly landing: readonly UnitInstance[] } | null {
  const { state, unitCatalog, playerId } = context;
  const canLand = (unit: UnitInstance): boolean =>
    unit.ownerId === playerId &&
    unit.movesRemaining > 0 &&
    !unit.hasFoughtThisTurn &&
    (unitCatalog[unit.unitId]?.attack ?? 0) > 0;
  const cargo = state.units.filter((unit) => unit.transportedBy === ship.id && canLand(unit));
  const isUndefended = defendersAt(context, targetId).length === 0;

  let best: { lift: AiSealift; landing: readonly UnitInstance[]; power: number; distance: number } | null = null;
  for (const [pickupZoneId, pickupCost] of sailingRange(context, ship)) {
    const waiting = state.units.filter(
      (unit) =>
        unit.transportedBy === null &&
        // Whoever flies out to the ship must keep a move for the landing.
        (boardingZones(context, unit).get(pickupZoneId) ?? Infinity) < unit.movesRemaining &&
        unit.regionId !== targetId &&
        canLand(unit) &&
        defendersAt(context, unit.regionId).length === 0 &&
        isFree(unit),
    );
    const boarding = pickPassengers(context, ship, waiting);
    let landing: readonly UnitInstance[] = [...cargo, ...boarding];
    if (isUndefended) {
      // An empty region needs one unit to walk in; the rest stay available for other work.
      landing = landing.filter((unit) => unitCatalog[unit.unitId]?.canCapture !== false).slice(0, 1);
    }
    const power = attackPower(context, landing);
    if (power === 0) {
      continue;
    }
    const shipAtPickup = { ...ship, regionId: pickupZoneId, movesRemaining: ship.movesRemaining - pickupCost };
    for (const [dropZoneId, dropCost] of sailingRange(context, shipAtPickup)) {
      if (!state.seaZones[dropZoneId]?.adjacentRegionIds.includes(targetId)) {
        continue;
      }
      const distance = pickupCost + dropCost;
      if (!best || power > best.power || (power === best.power && distance < best.distance)) {
        const landingIds = landing.map((unit) => unit.id);
        best = {
          lift: {
            transportId: ship.id,
            pickupZoneId,
            dropZoneId,
            boardingUnitIds: boarding.filter((unit) => landingIds.includes(unit.id)).map((unit) => unit.id),
            landingUnitIds: landingIds,
          },
          landing,
          power,
          distance,
        };
      }
    }
  }
  return best;
}

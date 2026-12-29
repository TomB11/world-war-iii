import { AiContext } from '../../interfaces/ai-context';
import { AiTransportOrder } from '../../models/ai-plan.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { AiPositionBoard } from './ai-position-board';
import { regionWorth } from './ai-region-worth.util';
import {
  boardingZones,
  defencePower,
  defendersAt,
  garrisonAt,
  isTransport,
  isWorthwhileTarget,
  pickPassengers,
  sailingRange,
} from './ai-situation.util';

/** Sea-zone hops from `fromIds` to every zone, ignoring ships in the way. */
export function seaDistances(context: AiContext, fromIds: readonly string[]): ReadonlyMap<string, number> {
  const distances = new Map<string, number>(fromIds.map((id) => [id, 0]));
  const queue = [...fromIds];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const neighbourId of context.state.seaZones[current]?.neighbors ?? []) {
      if (context.state.seaZones[neighbourId] && !distances.has(neighbourId)) {
        distances.set(neighbourId, (distances.get(current) ?? 0) + 1);
        queue.push(neighbourId);
      }
    }
  }
  return distances;
}

/** Own land and air units standing where they neither defend nor threaten anything, and which such a ship could come and collect. */
export function strandedUnits(
  context: AiContext,
  board: AiPositionBoard,
  shipUnitId: string = context.strategy.purchase.transportUnitId,
): readonly UnitInstance[] {
  const { state, playerId, unitCatalog } = context;
  const allowed = unitCatalog[shipUnitId]?.transportAllowedUnitIds ?? [];
  return state.units.filter(
    (unit) =>
      unit.ownerId === playerId &&
      unit.transportedBy === null &&
      (unitCatalog[unit.unitId]?.attack ?? 0) > 0 &&
      allowed.includes(unit.unitId) &&
      boardingZones(context, unit).size > 0 &&
      board.isIdle(unit),
  );
}

/** How attractive landing on this coast is: worth taking, lightly held, and not already within reach of the army on land. */
export function overseasAppeal(context: AiContext, regionId: string): number {
  const region = context.state.regions[regionId];
  if (!region || !isWorthwhileTarget(context, region) || !isOnCoast(context, regionId)) {
    return 0;
  }
  const bordersOwnLand = region.neighbors.some(
    (id) => context.state.regions[id]?.ownerId === context.playerId && garrisonAt(context, id).length > 0,
  );
  const resistance = 1 + defencePower(context, defendersAt(context, regionId)) / 3;
  return regionWorth(context, region) / resistance / (bordersOwnLand ? 2 : 1);
}

function isOnCoast(context: AiContext, regionId: string): boolean {
  return Object.values(context.state.seaZones).some((zone) => zone.adjacentRegionIds.includes(regionId));
}

/**
 * What a transport does during Tactical Moves so that it can strike next turn:
 * collect units that are idle where they stand, then carry them towards the
 * most attractive foreign coast. An empty ship heads back to where units are
 * waiting; cargo that would do more good defending a nearby own coast lands.
 * A teammate's troops aboard are carried along; when to land is their owner's call.
 */
export function planTransportOrder(
  context: AiContext,
  ship: UnitInstance,
  board: AiPositionBoard,
): AiTransportOrder | null {
  const { state } = context;
  const cargo = state.units.filter((unit) => unit.transportedBy === ship.id);
  const landings = planLandings(context, ship, cargo, board);
  if (landings.length > 0) {
    return { transportId: ship.id, landings, pickupZoneId: null, boardingUnitIds: [], sailToZoneId: null };
  }

  const waiting = strandedUnits(context, board, ship.unitId).filter((unit) => !unit.hasFoughtThisTurn);
  let pickup: { zoneId: string; units: readonly UnitInstance[]; cost: number } | null = null;
  for (const [zoneId, cost] of sailingRange(context, ship)) {
    const units = pickPassengers(context, ship, waiting.filter((unit) => boardingZones(context, unit).has(zoneId)));
    if (units.length > 0 && (!pickup || units.length > pickup.units.length || (units.length === pickup.units.length && cost < pickup.cost))) {
      pickup = { zoneId, units, cost };
    }
  }
  const startZoneId = pickup?.zoneId ?? ship.regionId;
  const movesLeft = ship.movesRemaining - (pickup?.cost ?? 0);
  const hasPassengers = cargo.length > 0 || pickup !== null;

  const goalZoneIds = hasPassengers
    ? bestLandingZones(context, startZoneId)
    : Object.values(state.seaZones)
        .filter((zone) => waiting.some((unit) => boardingZones(context, unit).has(zone.id)))
        .map((zone) => zone.id);
  const sailToZoneId = stepTowards(context, { ...ship, regionId: startZoneId, movesRemaining: movesLeft }, goalZoneIds);
  if (!pickup && !sailToZoneId) {
    return null;
  }
  return {
    transportId: ship.id,
    landings: [],
    pickupZoneId: pickup?.zoneId ?? null,
    boardingUnitIds: pickup?.units.map((unit) => unit.id) ?? [],
    sailToZoneId,
  };
}

/** Warships without a transport to protect sail to the nearest one that has no escort. */
export function planEscort(context: AiContext, warship: UnitInstance): string | null {
  const ownShips = context.state.units.filter(
    (unit) => unit.ownerId === context.playerId && context.unitCatalog[unit.unitId]?.category === 'naval',
  );
  const zonesWith = (transports: boolean): ReadonlySet<string> =>
    new Set(
      ownShips
        .filter((unit) => unit.id !== warship.id && isTransport(context, unit) === transports)
        .map((unit) => unit.regionId),
    );
  const transportZones = zonesWith(true);
  const escortedZones = zonesWith(false);
  if (transportZones.has(warship.regionId) && !escortedZones.has(warship.regionId)) {
    return null;
  }
  return stepTowards(
    context,
    warship,
    [...transportZones].filter((zoneId) => !escortedZones.has(zoneId)),
  );
}

function planLandings(
  context: AiContext,
  ship: UnitInstance,
  cargo: readonly UnitInstance[],
  board: AiPositionBoard,
): AiTransportOrder['landings'] {
  const { idleGain } = context.strategy.positioning;
  const landings: { unitId: string; regionId: string }[] = [];
  for (const unit of cargo.filter((passenger) => passenger.ownerId === context.playerId && passenger.movesRemaining > 0)) {
    let best: { regionId: string; gain: number } | null = null;
    for (const regionId of context.state.seaZones[ship.regionId]?.adjacentRegionIds ?? []) {
      if (context.state.regions[regionId]?.ownerId !== context.playerId || !board.isConnectedToFront(regionId)) {
        continue;
      }
      const gain = board.gainOf(unit, regionId);
      if (gain > idleGain && (!best || gain > best.gain)) {
        best = { regionId, gain };
      }
    }
    if (best) {
      landings.push({ unitId: unit.id, regionId: best.regionId });
      board.add(unit, best.regionId);
    }
  }
  return landings;
}

/** The sea zones next to whichever foreign coast is worth the most for the time it takes to get there. */
function bestLandingZones(context: AiContext, fromZoneId: string): readonly string[] {
  const distances = seaDistances(context, [fromZoneId]);
  let best: { zoneIds: readonly string[]; value: number } | null = null;
  const coasts = new Set(Object.values(context.state.seaZones).flatMap((zone) => zone.adjacentRegionIds));
  for (const regionId of coasts) {
    const appeal = overseasAppeal(context, regionId);
    if (appeal <= 0) {
      continue;
    }
    const zoneIds = Object.values(context.state.seaZones)
      .filter((zone) => zone.adjacentRegionIds.includes(regionId) && distances.has(zone.id))
      .map((zone) => zone.id);
    const distance = Math.min(...zoneIds.map((id) => distances.get(id) ?? Infinity));
    const value = appeal / (1 + distance);
    if (Number.isFinite(distance) && (!best || value > best.value)) {
      best = { zoneIds, value };
    }
  }
  return best?.zoneIds ?? [];
}

/** The reachable zone that brings the ship closest to any goal, or null if it is already as close as it can get. */
function stepTowards(context: AiContext, ship: UnitInstance, goalZoneIds: readonly string[]): string | null {
  if (goalZoneIds.length === 0) {
    return null;
  }
  let best: { zoneId: string; distance: number } | null = null;
  for (const zoneId of sailingRange(context, ship).keys()) {
    if (zoneId !== ship.regionId && defendersAt(context, zoneId).length > 0) {
      continue;
    }
    const distances = seaDistances(context, [zoneId]);
    const distance = Math.min(...goalZoneIds.map((id) => distances.get(id) ?? Infinity));
    if (!best || distance < best.distance || (distance === best.distance && zoneId === ship.regionId)) {
      best = { zoneId, distance };
    }
  }
  return best && best.zoneId !== ship.regionId && Number.isFinite(best.distance) ? best.zoneId : null;
}

import { AiContext } from '../../interfaces/ai-context';
import { UnitInstance } from '../../models/unit-instance.model';
import { Region } from '../../models/region.model';

/** Hostile units standing at a location that would actually fight there. */
export function defendersAt(context: AiContext, locationId: string): readonly UnitInstance[] {
  const { state, playerId, rules, factions, unitCatalog } = context;
  return state.units.filter(
    (unit) =>
      unit.regionId === locationId &&
      rules.isCombatParticipant(unit, unitCatalog) &&
      rules.isHostileTo(state, unit.ownerId, playerId, factions),
  );
}

/** Own units standing on this land region. */
export function garrisonAt(context: AiContext, regionId: string): readonly UnitInstance[] {
  return context.state.units.filter(
    (unit) => unit.regionId === regionId && unit.ownerId === context.playerId && unit.transportedBy === null,
  );
}

export function isAlliedRegion(context: AiContext, region: Region): boolean {
  return (
    region.ownerId !== null &&
    region.ownerId !== context.playerId &&
    !context.rules.isHostileTo(context.state, region.ownerId, context.playerId, context.factions)
  );
}

/** A region the AI wants to take: enemy or neutral, or its own soil with hostile units on it — never a teammate's. */
export function isWorthwhileTarget(context: AiContext, region: Region): boolean {
  if (isAlliedRegion(context, region)) {
    return false;
  }
  return region.ownerId !== context.playerId || defendersAt(context, region.id).length > 0;
}

export function attackPower(context: AiContext, units: readonly { readonly unitId: string }[]): number {
  return units.reduce((total, unit) => total + (context.unitCatalog[unit.unitId]?.attack ?? 0), 0);
}

export function defencePower(context: AiContext, units: readonly { readonly unitId: string }[]): number {
  return units.reduce((total, unit) => total + (context.unitCatalog[unit.unitId]?.defense ?? 0), 0);
}

/** The unit as it will be at the start of its owner's next Attack Moves phase, if it stood at `locationId`. */
export function refreshedAt(context: AiContext, unit: UnitInstance, locationId: string): UnitInstance {
  return {
    ...unit,
    regionId: locationId,
    movesRemaining: context.unitCatalog[unit.unitId]?.movement ?? 0,
    transportedBy: null,
    hasFoughtThisTurn: false,
  };
}

/** Sea zones a ship could be in after sailing from where it stands, including not sailing at all, with the moves each costs. */
export function sailingRange(context: AiContext, ship: UnitInstance): ReadonlyMap<string, number> {
  const reach = new Map(
    context.rules.getReachableMoves(context.state, ship, context.unitCatalog, context.factions),
  );
  reach.set(ship.regionId, 0);
  return reach;
}

const boardingCostsByContext = new WeakMap<AiContext, Map<string, ReadonlyMap<string, number>>>();

/** Sea zones where this unit could board a ship right now, with the moves each costs. Remembered per decision: planning asks for the same units over and over. */
export function boardingZones(context: AiContext, unit: UnitInstance): ReadonlyMap<string, number> {
  let known = boardingCostsByContext.get(context);
  if (!known) {
    known = new Map();
    boardingCostsByContext.set(context, known);
  }
  let zones = known.get(unit.id);
  if (!zones) {
    zones = context.rules.getBoardingCosts(context.state, unit, context.unitCatalog);
    known.set(unit.id, zones);
  }
  return zones;
}

export function isTransport(context: AiContext, unit: UnitInstance): boolean {
  return (context.unitCatalog[unit.unitId]?.transportCapacity ?? 0) > 0;
}

/** The strongest set of candidates that fits into the transport's free slots, best attackers first. */
export function pickPassengers(
  context: AiContext,
  transport: UnitInstance,
  candidates: readonly UnitInstance[],
): readonly UnitInstance[] {
  const { unitCatalog, state } = context;
  const definition = unitCatalog[transport.unitId];
  if (!definition) {
    return [];
  }
  const slotCost = (unit: UnitInstance): number => definition.transportPassengerSlotCosts?.[unit.unitId] ?? 1;
  const isAir = (unit: UnitInstance): boolean => unitCatalog[unit.unitId]?.category === 'air';
  let landSlots = definition.transportLandCapacity ?? 0;
  let airSlots = definition.transportAirCapacity ?? 0;
  for (const cargo of state.units.filter((unit) => unit.transportedBy === transport.id)) {
    if (isAir(cargo)) {
      airSlots -= slotCost(cargo);
    } else {
      landSlots -= slotCost(cargo);
    }
  }
  const attackOf = (unit: UnitInstance): number => unitCatalog[unit.unitId]?.attack ?? 0;
  const chosen: UnitInstance[] = [];
  const strongestFirst = candidates
    .filter((unit) => context.rules.canLoadUnitOntoTransport(state, unit, transport, unitCatalog))
    .sort((a, b) => attackOf(b) / slotCost(b) - attackOf(a) / slotCost(a) || attackOf(b) - attackOf(a));
  for (const unit of strongestFirst) {
    const cost = slotCost(unit);
    if (isAir(unit) ? cost <= airSlots : cost <= landSlots) {
      chosen.push(unit);
      if (isAir(unit)) {
        airSlots -= cost;
      } else {
        landSlots -= cost;
      }
    }
  }
  return chosen;
}

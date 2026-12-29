import { GameEngineEvent } from '../../../interfaces/game-events';
import { Faction } from '../../../models/faction.model';
import { GameState } from '../../../models/game-state.model';
import { UnitDefinition } from '../../../models/unit.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { RulesEngine } from '../../rules-engine';

/**
 * Sends aircraft home after a won sea battle (PROJECT_RULES.md section 26):
 * they cannot stay over open water. Each one returns to where it attacked
 * from: the ship it took off from, or its own region. If that is no longer
 * possible it boards an own or a teammate's ship with room in the same sea zone, else it
 * flies to the nearest own region, and is lost when there is none. A home ship
 * with an unresolved battle of its own is only the last resort, so the
 * aircraft is not dragged into a second fight.
 */
export function returnAircraftFromSea(
  state: GameState,
  seaZoneId: string,
  playerId: string,
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  factions: Readonly<Record<string, Faction>>,
  rules: RulesEngine,
): { readonly units: readonly UnitInstance[]; readonly events: readonly GameEngineEvent[] } {
  const airborneIds = state.units
    .filter(
      (unit) =>
        unit.regionId === seaZoneId &&
        unit.ownerId === playerId &&
        unit.transportedBy === null &&
        unitCatalog[unit.unitId]?.category === 'air',
    )
    .map((unit) => unit.id);

  let units = state.units;
  const events: GameEngineEvent[] = [];
  for (const unitId of airborneIds) {
    // Rebuilt for every aircraft, so two of them never claim the same free slot.
    const current: GameState = { ...state, units };
    const aircraft = rules.getUnitInstance(current, unitId);
    if (!aircraft) {
      continue;
    }
    const landed = landingFor(current, aircraft, unitCatalog, factions, rules);
    if (!landed) {
      units = units.filter((unit) => unit.id !== unitId);
      events.push({ type: 'CasualtyRemoved', regionId: seaZoneId, unitInstanceId: unitId });
      continue;
    }
    units = units.map((unit) => (unit.id === unitId ? landed : unit));
    if (landed.regionId !== seaZoneId) {
      events.push({ type: 'UnitMoved', unitInstanceId: unitId, fromRegionId: seaZoneId, toRegionId: landed.regionId });
    }
  }
  return { units, events };
}

function landingFor(
  state: GameState,
  aircraft: UnitInstance,
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  factions: Readonly<Record<string, Faction>>,
  rules: RulesEngine,
): UnitInstance | null {
  const record = [...state.attackRecords]
    .reverse()
    .find((entry) => entry.unitInstanceId === aircraft.id && entry.toRegionId === aircraft.regionId);
  const canBoard = (ship: UnitInstance): boolean =>
    !rules.isHostileTo(state, ship.ownerId, aircraft.ownerId, factions) &&
    rules.canLoadUnitOntoTransport(state, aircraft, ship, unitCatalog);

  const homeShip = state.units.find((unit) => unit.id === record?.launchedFromTransportId);
  const onHomeShip: UnitInstance | null =
    homeShip && canBoard(homeShip) ? { ...aircraft, regionId: homeShip.regionId, transportedBy: homeShip.id } : null;
  const contestedIds = rules.getContestedRegionIds(state, aircraft.ownerId, factions, unitCatalog);
  if (onHomeShip && !contestedIds.includes(onHomeShip.regionId)) {
    return onHomeShip;
  }
  if (record && state.regions[record.fromRegionId]?.ownerId === aircraft.ownerId) {
    return { ...aircraft, regionId: record.fromRegionId };
  }
  const nearbyShip = rules.boardableShipsIn(state, aircraft.regionId, aircraft.ownerId, factions).find(canBoard);
  if (nearbyShip) {
    return { ...aircraft, transportedBy: nearbyShip.id };
  }

  const inRange = rules.getReachableMoves(state, { ...aircraft, movesRemaining: Infinity }, unitCatalog, factions);
  const nearestOwnRegion = [...inRange]
    .filter(([regionId]) => state.regions[regionId]?.ownerId === aircraft.ownerId)
    .sort(([, a], [, b]) => a - b)[0];
  return nearestOwnRegion ? { ...aircraft, regionId: nearestOwnRegion[0] } : onHomeShip;
}

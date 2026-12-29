import { GameEngineEvent, RegionCombatResolvedEvent } from '../interfaces/game-events';
import { Faction } from '../models/faction.model';
import { GameState } from '../models/game-state.model';
import { UnitDefinition } from '../models/unit.model';
import { BattleRecord, WarRecord } from '../models/war-record.model';
import { NEUTRAL_ARMY_OWNER_ID } from '../core/constants/synthetic-owner-ids.constants';
import { RulesEngine } from './rules-engine';

/** Everything the war record needs to know about one executed command. */
export interface WarStep {
  readonly before: GameState;
  readonly after: GameState;
  readonly events: readonly GameEngineEvent[];
}

/** The war record after one executed command; the same object when that command changed nothing in it. */
export function updateWarRecord(
  { before, after, events }: WarStep,
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  factions: Readonly<Record<string, Faction>>,
  rules: RulesEngine,
): WarRecord {
  const record = before.warRecord;
  const regionsTaken = countRegionsTaken(record.regionsTaken, { before, after, events });
  const unitsLost = countUnitsLost(record.unitsLost, { before, after, events });
  const largestBattle = events
    .filter((event) => event.type === 'RegionCombatResolved')
    .map((event) => describeBattle(before, after, event, unitCatalog, factions, rules))
    .reduce(largerBattle, record.largestBattle);
  return regionsTaken === record.regionsTaken && unitsLost === record.unitsLost && largestBattle === record.largestBattle
    ? record
    : { regionsTaken, unitsLost, largestBattle };
}

function countRegionsTaken(taken: WarRecord['regionsTaken'], { before, after, events }: WarStep): WarRecord['regionsTaken'] {
  if (before.regions === after.regions) {
    return taken;
  }
  const undoneBy = events.find((event) => event.type === 'AttackCancelled')?.playerId;
  const isUndone = undoneBy !== undefined;
  // Whoever took a region gets the credit, even if it went back to a teammate.
  const captors = new Map(events.filter((event) => event.type === 'RegionCaptured').map((event) => [event.regionId, event.playerId]));
  return Object.values(after.regions).reduce((counts, region) => {
    const previousOwnerId = before.regions[region.id]?.ownerId ?? null;
    if (previousOwnerId === region.ownerId) {
      return counts;
    }
    // An undone attack gives the region back: it was never taken.
    const takerId = undoneBy ?? captors.get(region.id) ?? region.ownerId;
    return takerId === null ? counts : addTo(counts, takerId, isUndone ? -1 : 1);
  }, taken);
}

function countUnitsLost(lost: WarRecord['unitsLost'], { before, after, events }: WarStep): WarRecord['unitsLost'] {
  if (!events.some(({ type }) => type === 'CasualtyRemoved' || type === 'FreeMissileStrikeResolved')) {
    return lost;
  }
  const survivors = new Set(after.units.map(({ id }) => id));
  return before.units.reduce((counts, unit) => (survivors.has(unit.id) ? counts : addTo(counts, unit.ownerId, 1)), lost);
}

/** Null for a missile strike that stood alone, which is no battle. */
function describeBattle(
  before: GameState,
  after: GameState,
  event: RegionCombatResolvedEvent,
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
  factions: Readonly<Record<string, Faction>>,
  rules: RulesEngine,
): BattleRecord | null {
  if (event.standaloneStrikeOutcome !== undefined) {
    return null;
  }
  const { regionId: locationId, attackerId } = event;
  const combat = before.combats[locationId];
  const survivors = new Set(after.units.map(({ id }) => id));
  const present = before.units.filter((unit) => unit.regionId === locationId && rules.isCombatParticipant(unit, unitCatalog));
  const attackers = present.filter(({ ownerId }) => ownerId === attackerId);
  const defenders = present.filter(({ ownerId }) => rules.isHostileTo(before, ownerId, attackerId, factions));
  const fallen = (units: typeof present): number => units.filter(({ id }) => !survivors.has(id)).length;
  const earlierAttackerLosses = combat?.attackerCasualties.length ?? 0;
  const earlierDefenderLosses = combat?.defenderCasualties.length ?? 0;
  return {
    locationId,
    turnNumber: before.turnNumber,
    attackerId,
    defenderId: defenders[0]?.ownerId ?? before.regions[locationId]?.ownerId ?? NEUTRAL_ARMY_OWNER_ID,
    attackers: attackers.length + earlierAttackerLosses,
    defenders: defenders.length + earlierDefenderLosses,
    attackerLosses: fallen(attackers) + earlierAttackerLosses,
    defenderLosses: fallen(defenders) + earlierDefenderLosses,
    attackerWon: event.attackerWon,
  };
}

function largerBattle(largest: BattleRecord | null, battle: BattleRecord | null): BattleRecord | null {
  const size = (candidate: BattleRecord | null): number => (candidate ? candidate.attackers + candidate.defenders : 0);
  return size(battle) > size(largest) ? battle : largest;
}

function addTo(counts: Readonly<Record<string, number>>, ownerId: string, amount: number): Readonly<Record<string, number>> {
  return { ...counts, [ownerId]: Math.max(0, (counts[ownerId] ?? 0) + amount) };
}

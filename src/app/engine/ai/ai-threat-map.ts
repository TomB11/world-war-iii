import { AiContext } from '../../interfaces/ai-context';
import { UnitInstance } from '../../models/unit-instance.model';
import { attackPower, defencePower, isTransport, pickPassengers, refreshedAt, sailingRange } from './ai-situation.util';
import { capitalOf } from './ai-region-worth.util';

/**
 * What every rival faction could throw at each region on its own next turn:
 * by land, by air, and by sea aboard its transports. Rivals move one after
 * another, so each is judged separately and the worst one counts.
 */
export class AiThreatMap {
  /** region id -> rival id -> units that can get there. */
  private readonly attackersByRegion = new Map<string, Map<string, UnitInstance[]>>();
  /** sea zone id -> rival warships that can get there. */
  private readonly warshipsByZone = new Map<string, UnitInstance[]>();

  constructor(private readonly context: AiContext) {
    const { state, playerId, rules, factions } = context;
    const rivalIds = new Set(
      state.players
        .filter((player) => !player.isEliminated && rules.isHostileTo(state, player.id, playerId, factions))
        .map((player) => player.id),
    );
    const reachCache = new Map<string, readonly string[]>();
    for (const unit of state.units) {
      if (!rivalIds.has(unit.ownerId) || unit.transportedBy !== null) {
        continue;
      }
      if (isTransport(context, unit)) {
        this.addSeaborneThreat(unit);
      }
      if ((context.unitCatalog[unit.unitId]?.attack ?? 0) <= 0) {
        continue;
      }
      const key = `${unit.ownerId}|${unit.unitId}|${unit.regionId}`;
      let targets = reachCache.get(key);
      if (!targets) {
        const refreshed = refreshedAt(context, unit, unit.regionId);
        targets = [...rules.getReachableAttacks(state, refreshed, context.unitCatalog, factions).keys()];
        reachCache.set(key, targets);
      }
      for (const target of targets) {
        this.add(target, unit);
      }
    }
  }

  /** The largest force this rival can bring against any one of the AI's regions, for choosing whom to sabotage. */
  pressureFrom(rivalId: string): number {
    let pressure = 0;
    for (const [regionId, byRival] of this.attackersByRegion) {
      if (this.context.state.regions[regionId]?.ownerId === this.context.playerId) {
        pressure = Math.max(pressure, attackPower(this.context, byRival.get(rivalId) ?? []));
      }
    }
    return pressure;
  }

  isThreatened(regionId: string): boolean {
    return this.attackersByRegion.has(regionId);
  }

  warshipsNear(zoneId: string): readonly UnitInstance[] {
    return this.warshipsByZone.get(zoneId) ?? [];
  }

  /**
   * How safely `garrison` holds the region against the most dangerous rival,
   * 0 (falls for certain) to 1 (safe). Half is the actual chance of holding;
   * half is relative strength, so reinforcing a badly outnumbered region
   * still counts as progress. Units in `ignored` are treated as gone.
   */
  hold(
    regionId: string,
    garrison: readonly { readonly unitId: string }[],
    ignored: ReadonlySet<string> = new Set(),
  ): number {
    const { strategy, odds } = this.context;
    let hold = 1;
    for (const threat of this.attackersByRegion.get(regionId)?.values() ?? []) {
      const attackers = this.likelyForce(threat.filter((unit) => !ignored.has(unit.id)));
      if (attackers.length === 0) {
        continue;
      }
      const lossChance = odds.forecast(attackers, garrison, true).winChance;
      const power = attackPower(this.context, attackers);
      const ratio = power === 0 ? 1 : Math.min(1, defencePower(this.context, garrison) / power);
      hold = Math.min(hold, 0.5 * (1 - lossChance) + 0.5 * ratio);
    }
    const isCapital = regionId === capitalOf(this.context);
    const missingGarrison = isCapital ? strategy.defence.capitalMinimumGarrison - garrison.length : 0;
    return missingGarrison > 0 ? hold / (1 + missingGarrison) : hold;
  }

  /** A rival cannot send its whole army everywhere at once: assume the strongest part of it, with someone able to take ground. */
  private likelyForce(units: readonly UnitInstance[]): readonly UnitInstance[] {
    const { unitCatalog, strategy } = this.context;
    const strongestFirst = [...units].sort(
      (a, b) => (unitCatalog[b.unitId]?.attack ?? 0) - (unitCatalog[a.unitId]?.attack ?? 0),
    );
    const force = strongestFirst.slice(0, Math.ceil(units.length * strategy.defence.threatFocusShare));
    const canCapture = (unit: UnitInstance): boolean => unitCatalog[unit.unitId]?.canCapture !== false;
    if (!force.some(canCapture)) {
      const capturer = strongestFirst.find(canCapture);
      return capturer ? [...force, capturer] : [];
    }
    return force;
  }

  private addSeaborneThreat(transport: UnitInstance): void {
    const { state } = this.context;
    const ship = refreshedAt(this.context, transport, transport.regionId);
    const cargo = state.units.filter((unit) => unit.transportedBy === transport.id);
    const coast = state.seaZones[transport.regionId]?.adjacentRegionIds ?? [];
    const waiting = state.units.filter(
      (unit) => unit.ownerId === transport.ownerId && unit.transportedBy === null && coast.includes(unit.regionId),
    );
    const passengers = [...cargo, ...pickPassengers(this.context, transport, waiting)];
    const landings = new Set(
      [...sailingRange(this.context, ship).keys()].flatMap((zoneId) => state.seaZones[zoneId]?.adjacentRegionIds ?? []),
    );
    for (const regionId of landings) {
      for (const passenger of passengers) {
        this.add(regionId, passenger);
      }
    }
  }

  private add(locationId: string, unit: UnitInstance): void {
    if (this.context.state.seaZones[locationId]) {
      this.warshipsByZone.set(locationId, [...(this.warshipsByZone.get(locationId) ?? []), unit]);
      return;
    }
    const byRival = this.attackersByRegion.get(locationId) ?? new Map<string, UnitInstance[]>();
    const units = byRival.get(unit.ownerId) ?? [];
    if (!units.some((known) => known.id === unit.id)) {
      units.push(unit);
    }
    byRival.set(unit.ownerId, units);
    this.attackersByRegion.set(locationId, byRival);
  }
}

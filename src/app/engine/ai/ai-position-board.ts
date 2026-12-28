import { AiContext } from '../../interfaces/ai-context';
import { UnitInstance } from '../../models/unit-instance.model';
import { AiThreatMap } from './ai-threat-map';
import { regionWorth } from './ai-region-worth.util';
import { attackPower, defencePower, defendersAt, isTransport, isWorthwhileTarget, refreshedAt } from './ai-situation.util';

/**
 * Answers "how useful would this unit be over there?" for buying, placing and
 * moving units alike. A unit is useful where it makes a threatened region
 * safer or a worthwhile target more takeable next turn. Both effects fade
 * once a region is safe or a target is covered, which is what spreads the
 * army out instead of piling it onto one spot. Keeps its own copy of the
 * unit positions, so a whole plan can be tried out before anything moves.
 */
export class AiPositionBoard {
  readonly threats: AiThreatMap;
  private readonly garrisons = new Map<string, UnitInstance[]>();
  private readonly forceByTarget = new Map<string, UnitInstance[]>();
  private readonly targetCache = new Map<string, readonly string[]>();
  private readonly boardingCache = new Map<string, ReadonlyMap<string, number>>();
  private readonly readinessCache = new Map<string, number>();
  private readonly frontDistances: ReadonlyMap<string, number>;

  constructor(private readonly context: AiContext) {
    this.threats = new AiThreatMap(context);
    for (const unit of context.state.units) {
      if (unit.ownerId === context.playerId && unit.transportedBy === null && context.state.regions[unit.regionId]) {
        this.add(unit, unit.regionId);
      }
    }
    this.frontDistances = this.measureFrontDistances();
  }

  add(unit: UnitInstance, regionId: string): void {
    this.garrisons.set(regionId, [...(this.garrisons.get(regionId) ?? []), unit]);
    for (const targetId of this.targetsFrom(unit, regionId)) {
      this.forceByTarget.set(targetId, [...(this.forceByTarget.get(targetId) ?? []), unit]);
    }
  }

  remove(unit: UnitInstance, regionId: string): void {
    const without = (units: readonly UnitInstance[]): UnitInstance[] => units.filter((other) => other.id !== unit.id);
    this.garrisons.set(regionId, without(this.garrisons.get(regionId) ?? []));
    for (const targetId of this.targetsFrom(unit, regionId)) {
      this.forceByTarget.set(targetId, without(this.forceByTarget.get(targetId) ?? []));
    }
  }

  /** The gain, in money, from one more such unit in this region. The unit must not be on the board while asking. */
  gainOf(unit: UnitInstance, regionId: string): number {
    const { positioning } = this.context.strategy;
    const distance = this.frontDistances.get(regionId) ?? positioning.unreachableFrontDistance;
    // A launcher deals no damage itself, so only its distance says whether its missiles will reach anything.
    const distancePenalty = this.context.unitCatalog[unit.unitId]?.canDeclareMissile
      ? this.context.strategy.missile.launcherFrontPull
      : positioning.frontDistancePenalty;
    return this.usefulnessOf(unit, regionId) + this.stagingGain(unit, regionId) - distance * distancePenalty;
  }

  /** Whether the unit does little where it stands, so shipping it elsewhere costs nothing. The unit must be on the board. */
  isIdle(unit: UnitInstance): boolean {
    this.remove(unit, unit.regionId);
    const usefulness = this.usefulnessOf(unit, unit.regionId);
    this.add(unit, unit.regionId);
    return usefulness < this.context.strategy.positioning.idleGain;
  }

  /** Whether any own region or target reachable over land gives this region's units something to do. */
  isConnectedToFront(regionId: string): boolean {
    return this.frontDistances.has(regionId);
  }

  private usefulnessOf(unit: UnitInstance, regionId: string): number {
    const { doctrine, state } = this.context;
    const region = state.regions[regionId];
    if (!region) {
      return 0;
    }
    const garrison = this.garrisons.get(regionId) ?? [];
    const defence =
      (this.threats.hold(regionId, [...garrison, unit]) - this.threats.hold(regionId, garrison)) *
      regionWorth(this.context, region) *
      doctrine.defenceWeight;
    let offence = 0;
    for (const targetId of this.targetsFrom(unit, regionId)) {
      const target = state.regions[targetId];
      if (!target) {
        continue;
      }
      const force = this.forceByTarget.get(targetId) ?? [];
      const improvement = this.readiness(targetId, [...force, unit]) - this.readiness(targetId, force);
      offence = Math.max(offence, improvement * regionWorth(this.context, target));
    }
    return defence + offence * doctrine.offenceWeight * this.context.strategy.positioning.attackReadinessWeight;
  }

  /** How ready this force is to take the target, 0..1: half real odds, half relative strength, so early steps count too. */
  private readiness(targetId: string, force: readonly UnitInstance[]): number {
    const key = `${targetId}|${force.map((unit) => unit.unitId).sort().join(',')}`;
    const cached = this.readinessCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const defenders = defendersAt(this.context, targetId);
    const odds = this.context.odds.forecast(force, defenders, true).winChance;
    const neededPower = defencePower(this.context, defenders) * this.context.strategy.positioning.comfortablePowerRatio;
    const ratio = neededPower === 0 ? odds : Math.min(1, attackPower(this.context, force) / neededPower);
    const readiness = 0.5 * odds + 0.5 * ratio;
    this.readinessCache.set(key, readiness);
    return readiness;
  }

  /** Regions such a unit could attack next turn from here. */
  private targetsFrom(unit: UnitInstance, regionId: string): readonly string[] {
    const { state, rules, unitCatalog, factions } = this.context;
    if ((unitCatalog[unit.unitId]?.attack ?? 0) <= 0) {
      return [];
    }
    const key = `${unit.unitId}|${regionId}`;
    let targets = this.targetCache.get(key);
    if (!targets) {
      const reach = rules.getReachableAttacks(state, refreshedAt(this.context, unit, regionId), unitCatalog, factions);
      targets = [...reach.keys()].filter((targetId) => {
        const target = state.regions[targetId];
        return target !== undefined && isWorthwhileTarget(this.context, target);
      });
      this.targetCache.set(key, targets);
    }
    return targets;
  }

  private stagingGain(unit: UnitInstance, regionId: string): number {
    const { state, playerId, rules, unitCatalog, strategy } = this.context;
    if (this.isConnectedToFront(regionId)) {
      return 0;
    }
    const key = `${unit.unitId}|${regionId}`;
    const boardingZones =
      this.boardingCache.get(key) ??
      rules.getBoardingCosts(state, refreshedAt(this.context, unit, regionId), unitCatalog);
    this.boardingCache.set(key, boardingZones);
    const canBoard = state.units.some(
      (ship) =>
        ship.ownerId === playerId &&
        isTransport(this.context, ship) &&
        boardingZones.has(ship.regionId) &&
        rules.canLoadUnitOntoTransport(state, unit, ship, unitCatalog),
    );
    return canBoard ? strategy.positioning.stagingGain : 0;
  }

  /** Steps over own land from each region to the nearest one that borders a target or is threatened over land. */
  private measureFrontDistances(): ReadonlyMap<string, number> {
    const { state, playerId } = this.context;
    const owned = Object.values(state.regions).filter((region) => region.ownerId === playerId);
    const isFront = (neighbours: readonly string[]): boolean =>
      neighbours.some((id) => {
        const neighbour = state.regions[id];
        return neighbour !== undefined && isWorthwhileTarget(this.context, neighbour);
      });
    const distances = new Map<string, number>();
    const queue: string[] = [];
    for (const region of owned) {
      if (isFront(region.neighbors)) {
        distances.set(region.id, 0);
        queue.push(region.id);
      }
    }
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      const nextDistance = (distances.get(current) ?? 0) + 1;
      for (const neighbourId of state.regions[current]?.neighbors ?? []) {
        if (state.regions[neighbourId]?.ownerId === playerId && !distances.has(neighbourId)) {
          distances.set(neighbourId, nextDistance);
          queue.push(neighbourId);
        }
      }
    }
    return distances;
  }
}

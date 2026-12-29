import { AiContext } from '../../interfaces/ai-context';
import { AiAttackPlan, AiSealift } from '../../models/ai-plan.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { isCaptureUnpopular } from '../commands/shared/capture-penalties';
import { AiThreatMap } from './ai-threat-map';
import { capitalOf, regionWorth } from './ai-region-worth.util';
import { declaredStrikeChances, freeMissiles, launcherTargets, strikeHitChances } from './ai-missile.util';
import { misjudgement } from './ai-noise.util';
import { planSealifts } from './ai-sealift.util';
import { defendersAt, garrisonAt, isTransport, isWorthwhileTarget } from './ai-situation.util';

/**
 * Chooses the single best attack available right now, or null when defending
 * is the better use of the army. Every reachable target is weighed as
 * expected gain (what the place is worth, times the chance of taking it, plus
 * enemy losses) minus expected cost (own losses, public anger over the
 * capture, and how much safer the units would have kept the regions they
 * leave). Missiles in Reserve can soften a target up first, if that is worth
 * spending them. Called again after each attack, since the map has changed.
 */
export class AiAttackPlanner {
  private readonly threats: AiThreatMap;
  private readonly capitalId: string | null;
  private readonly availableUnits: readonly UnitInstance[];
  private readonly contestedIds: ReadonlySet<string>;
  private readonly launchers: ReadonlyMap<UnitInstance, readonly string[]>;
  private readonly missiles: readonly number[];

  constructor(
    private readonly context: AiContext,
    private readonly neutralCapturesThisTurn: number,
  ) {
    this.threats = new AiThreatMap(context);
    this.capitalId = capitalOf(context);
    this.contestedIds = new Set(
      Object.keys(context.state.regions).filter(
        (regionId) => garrisonAt(context, regionId).length > 0 && defendersAt(context, regionId).length > 0,
      ),
    );
    this.launchers = launcherTargets(context);
    this.missiles = freeMissiles(context);
    this.availableUnits = context.state.units.filter((unit) => this.isFreeToAttack(unit));
  }

  bestAttack(excludedTargetIds: ReadonlySet<string>): AiAttackPlan | null {
    let best: AiAttackPlan | null = null;
    for (const [targetId, units] of this.reachableTargets()) {
      if (excludedTargetIds.has(targetId)) {
        continue;
      }
      const plan = this.bestPlanFor(targetId, units);
      if (plan && plan.score >= this.context.strategy.attack.minimumScore && (!best || plan.score > best.score)) {
        best = plan;
      }
    }
    return best;
  }

  private isFreeToAttack(unit: UnitInstance): boolean {
    const { state, rules, unitCatalog, factions } = this.context;
    const definition = unitCatalog[unit.unitId];
    if (
      !definition ||
      unit.ownerId !== this.context.playerId ||
      unit.transportedBy !== null ||
      unit.movesRemaining <= 0 ||
      definition.attack <= 0 ||
      this.contestedIds.has(unit.regionId)
    ) {
      return false;
    }
    // A ship with cargo on board belongs to a landing, not to a sea battle.
    if (isTransport(this.context, unit) && state.units.some((other) => other.transportedBy === unit.id)) {
      return false;
    }
    return rules.canAttackAgain(state, unit, unitCatalog, factions);
  }

  /** Every target some unit could reach by itself, plus every hostile coast a transport could reach. */
  private reachableTargets(): ReadonlyMap<string, readonly UnitInstance[]> {
    const { state, rules, unitCatalog, factions } = this.context;
    const targets = new Map<string, UnitInstance[]>();
    for (const unit of this.availableUnits) {
      for (const targetId of rules.getReachableAttacks(state, unit, unitCatalog, factions).keys()) {
        const region = state.regions[targetId];
        if (!region || isWorthwhileTarget(this.context, region)) {
          targets.set(targetId, [...(targets.get(targetId) ?? []), unit]);
        }
      }
    }
    const hasTransport = state.units.some(
      (unit) => unit.ownerId === this.context.playerId && isTransport(this.context, unit),
    );
    if (hasTransport) {
      const coasts = new Set(Object.values(state.seaZones).flatMap((zone) => zone.adjacentRegionIds));
      for (const regionId of coasts) {
        const region = state.regions[regionId];
        if (region && !targets.has(regionId) && isWorthwhileTarget(this.context, region)) {
          targets.set(regionId, []);
        }
      }
    }
    return targets;
  }

  /** The best plan against one target over every number of missiles that could open the attack. */
  private bestPlanFor(targetId: string, candidates: readonly UnitInstance[]): AiAttackPlan | null {
    const launcherIds = [...this.launchers]
      .filter(([, targetIds]) => targetIds.includes(targetId))
      .map(([launcher]) => launcher.id);
    const limit = Math.min(launcherIds.length, this.missiles.length, defendersAt(this.context, targetId).length);
    let best: AiAttackPlan | null = null;
    for (let count = 0; count <= limit; count += 1) {
      const plan = this.planAttackOn(targetId, candidates, launcherIds.slice(0, count));
      if (plan && (!best || plan.score > best.score)) {
        best = plan;
      }
    }
    return best;
  }

  private planAttackOn(
    targetId: string,
    candidates: readonly UnitInstance[],
    strikeLauncherIds: readonly string[],
  ): AiAttackPlan | null {
    const { state, playerId, odds, strategy, doctrine } = this.context;
    const region = state.regions[targetId];
    const mustCapture = region !== undefined;
    const defenders = defendersAt(this.context, targetId);
    const defenderIds = new Set(defenders.map((unit) => unit.id));
    const alreadyThere = state.units.filter(
      (unit) => unit.regionId === targetId && unit.ownerId === playerId && unit.transportedBy === null,
    );
    const isRecovery = region !== undefined && (region.ownerId === playerId || targetId === this.capitalId);
    const declaredStrikes = declaredStrikeChances(this.context, targetId);
    const strikes = [
      ...declaredStrikes,
      ...strikeHitChances(this.context, targetId, this.missiles.slice(0, strikeLauncherIds.length)),
    ];
    const winChance = (force: readonly UnitInstance[]): number =>
      odds.forecastAfterStrikes([...alreadyThere, ...force], defenders, mustCapture, strikes).winChance;

    // Aircraft cannot take an empty region, not even alongside a landing that can.
    const isUndefended = defenders.length === 0;
    const useful = isUndefended
      ? candidates.filter((unit) => this.context.unitCatalog[unit.unitId]?.canCapture !== false)
      : candidates;
    const force = this.gatherForce(useful, isUndefended, defenderIds, winChance);
    let sealifts: readonly AiSealift[] = [];
    let landing: readonly UnitInstance[] = [];
    if (region && winChance(force) < strategy.attack.comfortableWinChance) {
      sealifts = planSealifts(this.context, targetId, new Set([...strikeLauncherIds, ...force.map((unit) => unit.id)]), (passengers) => {
        const together = winChance([...force, ...passengers]);
        return together < strategy.attack.comfortableWinChance;
      }, (unit) => this.mayLeave(unit, force, defenderIds));
      const landingIds = new Set(sealifts.flatMap((lift) => lift.landingUnitIds));
      landing = state.units.filter((unit) => landingIds.has(unit.id));
    }
    const committed = [...force, ...landing];
    if (committed.length === 0) {
      return null;
    }

    const forecast = odds.forecastAfterStrikes([...alreadyThere, ...committed], defenders, mustCapture, strikes);
    const believedChance = Math.min(1, forecast.winChance * misjudgement(this.context, targetId));
    const requiredChance = isRecovery ? strategy.attack.recoveryMinimumWinChance : doctrine.minimumWinChance;
    if (forecast.winChance === 0 || believedChance < requiredChance) {
      return null;
    }

    const captureAnger =
      region && isCaptureUnpopular(region.ownerId)
        ? this.context.economyConfig.captureSatisfactionPenaltyAttacker *
          (1 + this.neutralCapturesThisTurn * strategy.attack.repeatCapturePenaltyGrowth)
        : 0;
    const isBeingWonOver = region?.ownerId === null && (region.influenceTokens?.[playerId] ?? 0) > 0;
    const worth = region
      ? regionWorth(this.context, region) * (isBeingWonOver ? strategy.attack.claimedNeutralWorthFactor : 1)
      : 0;
    // Units already fighting there would take part anyway; only the improvement counts.
    const chanceWithoutHelp =
      alreadyThere.length > 0
        ? odds.forecastAfterStrikes(alreadyThere, defenders, mustCapture, declaredStrikes).winChance
        : 0;
    const score =
      doctrine.offenceWeight * (believedChance - chanceWithoutHelp) * worth +
      forecast.defenderLoss * strategy.attack.enemyLossWeight -
      forecast.attackerLoss * strategy.attack.ownLossWeight -
      believedChance * captureAnger -
      this.exposure(committed, defenderIds) -
      strikeLauncherIds.length * strategy.missile.useCost;
    return {
      targetId,
      unitIds: force.map((unit) => unit.id),
      sealifts,
      strikeLauncherIds,
      winChance: forecast.winChance,
      score,
    };
  }

  /** The smallest force that makes the attack comfortable, taken first from places that can spare it. */
  private gatherForce(
    candidates: readonly UnitInstance[],
    isUndefended: boolean,
    defenderIds: ReadonlySet<string>,
    winChance: (force: readonly UnitInstance[]) => number,
  ): readonly UnitInstance[] {
    const { unitCatalog, strategy } = this.context;
    const valueOf = (unit: UnitInstance): number => {
      const definition = unitCatalog[unit.unitId];
      return definition ? definition.attack / Math.max(1, definition.cost) : 0;
    };
    const exposureOf = new Map(candidates.map((unit) => [unit.id, this.exposure([unit], defenderIds)]));
    const exposure = (unit: UnitInstance): number => exposureOf.get(unit.id) ?? 0;
    const sorted = [...candidates].sort((a, b) =>
      isUndefended
        ? exposure(a) - exposure(b) || (unitCatalog[a.unitId]?.cost ?? 0) - (unitCatalog[b.unitId]?.cost ?? 0)
        : exposure(a) - exposure(b) || valueOf(b) - valueOf(a),
    );
    let force: readonly UnitInstance[] = [];
    for (const unit of sorted) {
      if (winChance(force) >= strategy.attack.comfortableWinChance) {
        break;
      }
      if (this.mayLeave(unit, force, defenderIds)) {
        force = [...force, unit];
      }
    }
    // Nothing is sent that turned out not to be needed.
    for (const unit of [...force]) {
      const without = force.filter((other) => other.id !== unit.id);
      if (without.length > 0 && winChance(without) >= strategy.attack.comfortableWinChance) {
        force = without;
      }
    }
    return force;
  }

  /** The capital is never stripped below a safe garrison to feed an attack. */
  private mayLeave(unit: UnitInstance, committed: readonly UnitInstance[], defenderIds: ReadonlySet<string>): boolean {
    if (unit.regionId !== this.capitalId) {
      return true;
    }
    const goneIds = new Set(committed.map((other) => other.id));
    const staying = garrisonAt(this.context, unit.regionId).filter((other) => !goneIds.has(other.id));
    const remaining = staying.filter((other) => other.id !== unit.id);
    const holdAfter = this.threats.hold(unit.regionId, remaining, defenderIds);
    return (
      holdAfter >= this.context.strategy.defence.capitalMinimumHold ||
      holdAfter >= this.threats.hold(unit.regionId, staying, defenderIds)
    );
  }

  /** How much safety, in money, the regions these units leave would lose. Defenders about to be fought no longer count as a threat. */
  private exposure(leaving: readonly UnitInstance[], defenderIds: ReadonlySet<string>): number {
    const { state, playerId, doctrine } = this.context;
    const leavingIds = new Set(leaving.map((unit) => unit.id));
    let exposure = 0;
    for (const regionId of new Set(leaving.map((unit) => unit.regionId))) {
      const region = state.regions[regionId];
      if (!region || region.ownerId !== playerId) {
        continue;
      }
      const garrison = garrisonAt(this.context, regionId);
      const remaining = garrison.filter((unit) => !leavingIds.has(unit.id));
      const lostHold =
        this.threats.hold(regionId, garrison, defenderIds) - this.threats.hold(regionId, remaining, defenderIds);
      exposure += Math.max(0, lostHold) * regionWorth(this.context, region);
    }
    return exposure * doctrine.defenceWeight;
  }
}

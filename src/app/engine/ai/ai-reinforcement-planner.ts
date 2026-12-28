import { AiContext } from '../../interfaces/ai-context';
import { AiPlacement, AiPurchasePlan } from '../../models/ai-plan.model';
import { PlayerState } from '../../models/player.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { AiPositionBoard } from './ai-position-board';
import { AiAttackPlanner } from './ai-attack-planner';
import { attackMovesPreview, bestStrike, launcherTargets } from './ai-missile.util';
import { overseasAppeal, strandedUnits } from './ai-fleet-planner';
import { isCapitalLost } from './ai-region-worth.util';
import { misjudgement } from './ai-noise.util';
import { defendersAt } from './ai-situation.util';

interface Option {
  readonly unitId: string;
  readonly destinationId: string;
  readonly factoryRegionId: string;
  readonly gain: number;
}

/**
 * Decides what to buy and where new units go. Both are the same question —
 * "one more of which unit, in which place, helps most?" — asked once with a
 * price tag (buying) and once without (placing what is already in Reserve).
 */
export class AiReinforcementPlanner {
  private readonly board: AiPositionBoard;
  private readonly capacity = new Map<string, number>();
  private readonly ownedCounts = new Map<string, number>();
  private readonly shipZones: { readonly unitId: string; readonly zoneId: string }[] = [];
  private readonly strandedByZone: ReadonlyMap<string, number>;
  private readonly bestOverseasAppeal: number;
  private readonly plannedShips: { readonly unitId: string; readonly zoneId: string }[] = [];
  private readonly plannedMissileIds: string[] = [];
  private readonly missileGains = new Map<string, number>();
  private nextPlannedId = 0;

  constructor(private readonly context: AiContext) {
    const { state, playerId, rules } = context;
    this.board = new AiPositionBoard(context);
    // Factory use is only reset on entering Place New Units; before that the counts are left over from earlier turns.
    const usage = state.phase === 'placeNewUnits' ? state.unitsDeployedThisTurn : {};
    for (const region of Object.values(state.regions)) {
      if (rules.isFriendlyFactoryRegion(state, playerId, region) && !state.sabotagedRegionIds.includes(region.id)) {
        this.capacity.set(region.id, Math.max(0, region.factory - (usage[region.id] ?? 0)));
      }
    }
    for (const unit of state.units) {
      if (unit.ownerId === playerId) {
        this.ownedCounts.set(unit.unitId, (this.ownedCounts.get(unit.unitId) ?? 0) + 1);
        if (context.unitCatalog[unit.unitId]?.category === 'naval') {
          this.shipZones.push({ unitId: unit.unitId, zoneId: unit.regionId });
        }
      }
    }
    const stranded = strandedUnits(context, this.board);
    this.strandedByZone = new Map(
      Object.values(state.seaZones).map((zone) => [
        zone.id,
        stranded.filter((unit) => zone.adjacentRegionIds.includes(unit.regionId)).length,
      ]),
    );
    this.bestOverseasAppeal = Math.max(0, ...Object.keys(state.regions).map((id) => overseasAppeal(context, id)));
  }

  planPurchases(): AiPurchasePlan {
    const { strategy, economyConfig, state, playerId, unitCatalog } = this.context;
    const player = this.context.rules.getPlayer(state, playerId);
    if (!player) {
      return { publicSpending: 0, unitIds: [] };
    }
    let publicSpending = this.necessaryPublicSpending(player);
    const unitIds: string[] = [];
    let money = player.treasury - publicSpending - economyConfig.cyberAttackCost;

    if (!isCapitalLost(this.context)) {
      for (const entry of player.reserve) {
        for (let count = 0; count < entry.quantity; count += 1) {
          this.placeOne([entry.unitId]);
        }
      }
      const { landAndAirUnitIds, transportUnitId, warshipUnitIds, minimumGainPerCost } = strategy.purchase;
      const catalogue = [...landAndAirUnitIds, transportUnitId, ...warshipUnitIds];
      for (;;) {
        const costOf = (unitId: string): number => unitCatalog[unitId]?.cost ?? Infinity;
        const affordable = catalogue.filter((unitId) => costOf(unitId) <= money && !this.isOverShare(unitId));
        const best = this.bestOption(affordable, (option) => option.gain / costOf(option.unitId));
        const unitValue = best ? best.gain / costOf(best.unitId) : 0;
        const missile = this.bestMissile(money);
        if (missile && missile.value >= Math.max(unitValue, minimumGainPerCost)) {
          this.plannedMissileIds.push(missile.unitId);
          unitIds.push(missile.unitId);
          money -= costOf(missile.unitId);
          continue;
        }
        if (!best || unitValue < minimumGainPerCost) {
          break;
        }
        this.commit(best);
        unitIds.push(best.unitId);
        money -= costOf(best.unitId);
      }
    }

    const surplus = money - strategy.purchase.savingsLimit;
    const roomToImprove = strategy.publicSpending.surplusTarget - player.citizenSatisfaction - publicSpending;
    publicSpending += Math.max(0, Math.min(surplus, roomToImprove));
    return { publicSpending: Math.floor(publicSpending), unitIds };
  }

  /** The missile that adds the most to this turn's attacks for its price, or null when no launcher could use another one. */
  private bestMissile(money: number): { readonly unitId: string; readonly value: number } | null {
    let best: { unitId: string; value: number } | null = null;
    for (const definition of Object.values(this.context.unitCatalog)) {
      if (definition.category !== 'missile' || definition.cost > money) {
        continue;
      }
      const value = this.missileGain(definition.id) / definition.cost;
      if (value > (best?.value ?? 0)) {
        best = { unitId: definition.id, value };
      }
    }
    return best;
  }

  /** What one more such missile is worth in the coming Attack Moves: a better ground attack, or a strike of its own. */
  private missileGain(missileId: string): number {
    const { strategy, rules, state, playerId, unitCatalog } = this.context;
    const held = rules.countMissilesInReserve(state, playerId, unitCatalog) + this.plannedMissileIds.length;
    const key = `${missileId}|${this.plannedMissileIds.join(',')}`;
    const known = this.missileGains.get(key);
    if (known !== undefined) {
      return known;
    }
    const before = attackMovesPreview(this.context, this.plannedMissileIds);
    const after = attackMovesPreview(this.context, [...this.plannedMissileIds, missileId]);
    const usableLaunchers = [...launcherTargets(after).values()].filter((targets) => targets.length > 0).length;
    let gain = 0;
    if (held < Math.min(strategy.missile.maximumMissiles, usableLaunchers)) {
      const attackScore = (context: AiContext): number =>
        new AiAttackPlanner(context, 0).bestAttack(new Set())?.score ?? 0;
      gain =
        Math.max(attackScore(after) - attackScore(before), bestStrike(after)?.gain ?? 0) *
        strategy.missile.purchaseWeight *
        this.context.doctrine.offenceWeight *
        misjudgement(this.context, missileId);
    }
    this.missileGains.set(key, gain);
    return gain;
  }

  /** Extra worth of a launcher while the AI has too few of them to use missiles well. */
  private launcherGain(unitId: string): number {
    const { unitCatalog, strategy, doctrine } = this.context;
    if (!unitCatalog[unitId]?.canDeclareMissile) {
      return 0;
    }
    const owned = [...this.ownedCounts]
      .filter(([id]) => unitCatalog[id]?.canDeclareMissile)
      .reduce((total, [, count]) => total + count, 0);
    return owned < strategy.missile.maximumLaunchers ? strategy.missile.launcherGain * doctrine.offenceWeight : 0;
  }

  /** Where every unit in Reserve goes, most useful placement first. Units no factory has room for stay in Reserve. */
  planPlacements(): readonly AiPlacement[] {
    const reserve = this.context.rules.getPlayer(this.context.state, this.context.playerId)?.reserve ?? [];
    const waiting = new Map(reserve.map((entry) => [entry.unitId, entry.quantity]));
    const placements: AiPlacement[] = [];
    for (;;) {
      const unitIds = [...waiting].filter(([, quantity]) => quantity > 0).map(([unitId]) => unitId);
      const best = this.bestOption(unitIds, (option) => option.gain);
      if (!best) {
        return placements;
      }
      this.commit(best);
      waiting.set(best.unitId, (waiting.get(best.unitId) ?? 0) - 1);
      placements.push({ unitId: best.unitId, destinationId: best.destinationId });
    }
  }

  /**
   * Keeps the people out of the rebellion zone after next turn's decay, with
   * some margin for this turn's neutral captures. Getting back out of a rebellion
   * may cost any amount; mere upkeep is limited to a share of the treasury.
   */
  private necessaryPublicSpending(player: PlayerState): number {
    const { economyConfig, strategy } = this.context;
    const rebellionMax = economyConfig.citizenSatisfactionZones['rebellion']?.max ?? 0;
    const calm = rebellionMax + 1;
    const wanted = calm + economyConfig.citizenSatisfactionDecayPerTurn + strategy.publicSpending.captureReserve;
    const escape = Math.max(0, calm - player.citizenSatisfaction);
    const upkeep = Math.min(
      Math.max(0, wanted - player.citizenSatisfaction),
      Math.floor(player.treasury * strategy.publicSpending.maximumTreasuryShare),
    );
    return Math.min(player.treasury, Math.max(escape, upkeep));
  }

  private isOverShare(unitId: string): boolean {
    const limit = this.context.strategy.purchase.maximumShareByUnitId[unitId];
    if (limit === undefined) {
      return false;
    }
    const total = [...this.ownedCounts.values()].reduce((sum, count) => sum + count, 0);
    return ((this.ownedCounts.get(unitId) ?? 0) + 1) / (total + 1) > limit;
  }

  private placeOne(unitIds: readonly string[]): void {
    const best = this.bestOption(unitIds, (option) => option.gain);
    if (best) {
      this.commit(best);
    }
  }

  private bestOption(unitIds: readonly string[], valueOf: (option: Option) => number): Option | null {
    let best: { option: Option; value: number } | null = null;
    for (const unitId of unitIds) {
      for (const option of this.optionsFor(unitId)) {
        const value = valueOf(option);
        if (!best || value > best.value) {
          best = { option, value };
        }
      }
    }
    return best?.option ?? null;
  }

  private optionsFor(unitId: string): readonly Option[] {
    const category = this.context.unitCatalog[unitId]?.category;
    if (!category || category === 'missile') {
      return [];
    }
    if (category !== 'naval') {
      const unit = this.newUnit(unitId, '');
      const launcherGain = this.launcherGain(unitId);
      return [...this.capacity]
        .filter(([, left]) => left > 0)
        .map(([regionId]) => ({
          unitId,
          destinationId: regionId,
          factoryRegionId: regionId,
          gain:
            (this.board.gainOf(unit, regionId) + launcherGain) * misjudgement(this.context, `${unitId}:${regionId}`),
        }));
    }
    const isShipTransport = (this.context.unitCatalog[unitId]?.transportCapacity ?? 0) > 0;
    return Object.values(this.context.state.seaZones).flatMap((zone) => {
      const factoryRegionId = zone.adjacentRegionIds.find((id) => (this.capacity.get(id) ?? 0) > 0);
      if (!factoryRegionId || defendersAt(this.context, zone.id).length > 0) {
        return [];
      }
      const gain = isShipTransport ? this.transportGain(zone.id) : this.warshipGain(unitId, zone.id);
      return [{ unitId, destinationId: zone.id, factoryRegionId, gain }];
    });
  }

  /** A new transport pays off where units are stuck behind water and something overseas is worth taking. */
  private transportGain(zoneId: string): number {
    const { purchase } = this.context.strategy;
    const transports = this.shipZones.filter(
      (ship) => (this.context.unitCatalog[ship.unitId]?.transportLandCapacity ?? 0) > 0,
    );
    const stranded = this.strandedByZone.get(zoneId) ?? 0;
    const capacity = this.context.unitCatalog[purchase.transportUnitId]?.transportCapacity ?? 1;
    const alreadyServed = transports.filter((ship) => ship.zoneId === zoneId).length * capacity;
    const unserved = Math.min(capacity, stranded - alreadyServed);
    if (transports.length >= purchase.maximumTransports || unserved <= 0 || this.bestOverseasAppeal <= 0) {
      return 0;
    }
    return unserved * purchase.transportGainPerStrandedUnit * this.context.doctrine.offenceWeight;
  }

  /** A new warship pays off next to own ships that an enemy fleet can reach and would likely sink. */
  private warshipGain(unitId: string, zoneId: string): number {
    const { state, playerId, odds, unitCatalog, strategy, rules } = this.context;
    const raiders = this.board.threats.warshipsNear(zoneId);
    if (raiders.length === 0) {
      return 0;
    }
    const ships = state.units.filter(
      (unit) =>
        unit.ownerId === playerId && unit.regionId === zoneId && rules.isCombatParticipant(unit, unitCatalog),
    );
    const defenders = [...ships, ...this.plannedShips.filter((ship) => ship.zoneId === zoneId)];
    const before = odds.forecast(raiders, defenders, false).winChance;
    const after = odds.forecast(raiders, [...defenders, { unitId }], false).winChance;
    const cost = ships.reduce((total, ship) => total + (unitCatalog[ship.unitId]?.cost ?? 0), 0);
    return (before - after) * cost * strategy.purchase.warshipGainPerThreatenedShipCost * this.context.doctrine.defenceWeight;
  }

  private commit(option: Option): void {
    this.capacity.set(option.factoryRegionId, (this.capacity.get(option.factoryRegionId) ?? 0) - 1);
    this.ownedCounts.set(option.unitId, (this.ownedCounts.get(option.unitId) ?? 0) + 1);
    if (this.context.unitCatalog[option.unitId]?.category === 'naval') {
      const ship = { unitId: option.unitId, zoneId: option.destinationId };
      this.shipZones.push(ship);
      this.plannedShips.push(ship);
    } else {
      this.board.add(this.newUnit(option.unitId, option.destinationId), option.destinationId);
    }
  }

  private newUnit(unitId: string, regionId: string): UnitInstance {
    this.nextPlannedId += 1;
    return {
      id: `planned-${this.nextPlannedId}`,
      unitId,
      ownerId: this.context.playerId,
      regionId,
      movesRemaining: 0,
      transportedBy: null,
      hasFoughtThisTurn: false,
    };
  }
}

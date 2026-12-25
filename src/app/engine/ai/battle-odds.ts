import { UnitDefinition } from '../../models/unit.model';
import { DICE_SIDES } from '../constants/dice.constants';
import { MAX_CACHED_FORECASTS } from './ai.constants';
import { casualtyOrder } from './ai-casualty-choice.util';

export interface BattleForecast {
  /** Chance that every defender dies while an attacker (one able to hold ground, if required) survives. */
  readonly winChance: number;
  /** Expected cost of the attacker's / defender's destroyed units. */
  readonly attackerLoss: number;
  readonly defenderLoss: number;
}

interface Combatant {
  readonly unitId: string;
}

/**
 * Exact outcome odds for the game's dice battles (RollCombatCommand): each
 * round both sides roll one die per unit at once, then remove casualties,
 * until one side is gone. Casualties fall in a fixed order (casualtyOrder),
 * so a battle is fully described by how many units each side has lost, and
 * the probabilities can be summed directly instead of sampled.
 */
export class BattleOdds {
  private readonly cache = new Map<string, BattleForecast>();

  constructor(private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>) {}

  isFor(unitCatalog: Readonly<Record<string, UnitDefinition>>): boolean {
    return this.unitCatalog === unitCatalog;
  }

  forecast(attackers: readonly Combatant[], defenders: readonly Combatant[], mustCapture: boolean): BattleForecast {
    const canCapture = attackers.some((unit) => this.unitCatalog[unit.unitId]?.canCapture !== false);
    if (attackers.length === 0 || (mustCapture && !canCapture)) {
      return { winChance: 0, attackerLoss: 0, defenderLoss: 0 };
    }
    if (defenders.length === 0) {
      return { winChance: 1, attackerLoss: 0, defenderLoss: 0 };
    }
    const attackOrder = casualtyOrder(attackers, this.unitCatalog, mustCapture).map((unit) => unit.unitId);
    const defenceOrder = casualtyOrder(defenders, this.unitCatalog, false).map((unit) => unit.unitId);
    const key = `${attackOrder.join(',')}|${defenceOrder.join(',')}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }
    const forecast = this.compute(attackOrder, defenceOrder);
    if (this.cache.size >= MAX_CACHED_FORECASTS) {
      for (const oldKey of [...this.cache.keys()].slice(0, MAX_CACHED_FORECASTS / 2)) {
        this.cache.delete(oldKey);
      }
    }
    this.cache.set(key, forecast);
    return forecast;
  }

  /**
   * The same battle opened by missiles, each destroying one defender with its
   * own chance (PROJECT_RULES.md section 15). Without attackers it is a strike
   * that stands alone: defenders may die, nothing is won.
   */
  forecastAfterStrikes(
    attackers: readonly Combatant[],
    defenders: readonly Combatant[],
    mustCapture: boolean,
    strikeHitChances: readonly number[],
  ): BattleForecast {
    if (strikeHitChances.length === 0) {
      return this.forecast(attackers, defenders, mustCapture);
    }
    const order = casualtyOrder(defenders, this.unitCatalog, false);
    const costs = runningCost(order.map((unit) => unit.unitId), this.unitCatalog);
    let winChance = 0;
    let attackerLoss = 0;
    let defenderLoss = 0;
    hitChancesOf(strikeHitChances).forEach((chance, hits) => {
      const destroyed = Math.min(hits, order.length);
      const battle = this.forecast(attackers, order.slice(destroyed), mustCapture);
      winChance += chance * battle.winChance;
      attackerLoss += chance * battle.attackerLoss;
      defenderLoss += chance * (costs[destroyed] + battle.defenderLoss);
    });
    return { winChance, attackerLoss, defenderLoss };
  }

  private compute(attackOrder: readonly string[], defenceOrder: readonly string[]): BattleForecast {
    const attackHits = hitDistributions(attackOrder.map((id) => this.unitCatalog[id]?.attack ?? 0));
    const defenceHits = hitDistributions(defenceOrder.map((id) => this.unitCatalog[id]?.defense ?? 0));
    const attackCosts = runningCost(attackOrder, this.unitCatalog);
    const defenceCosts = runningCost(defenceOrder, this.unitCatalog);
    const attackerCount = attackOrder.length;
    const defenderCount = defenceOrder.length;

    const reach = Array.from({ length: attackerCount + 1 }, () => new Array<number>(defenderCount + 1).fill(0));
    reach[0][0] = 1;
    let winChance = 0;
    let attackerLoss = 0;
    let defenderLoss = 0;

    for (let attackersLost = 0; attackersLost <= attackerCount; attackersLost += 1) {
      for (let defendersLost = 0; defendersLost <= defenderCount; defendersLost += 1) {
        const chance = reach[attackersLost][defendersLost];
        if (chance === 0) {
          continue;
        }
        const strikes = attackHits[attackersLost];
        const returns = defenceHits[defendersLost];
        const nothingHappens = strikes[0] * returns[0];
        const isOver = attackersLost === attackerCount || defendersLost === defenderCount || nothingHappens >= 1;
        if (isOver) {
          attackerLoss += chance * attackCosts[attackersLost];
          defenderLoss += chance * defenceCosts[defendersLost];
          if (defendersLost === defenderCount && attackersLost < attackerCount) {
            winChance += chance;
          }
          continue;
        }
        // Rounds in which nobody hits only repeat the same position.
        const scale = chance / (1 - nothingHappens);
        for (let hitsOnDefender = 0; hitsOnDefender < strikes.length; hitsOnDefender += 1) {
          for (let hitsOnAttacker = 0; hitsOnAttacker < returns.length; hitsOnAttacker += 1) {
            if (hitsOnDefender === 0 && hitsOnAttacker === 0) {
              continue;
            }
            const nextAttackersLost = Math.min(attackerCount, attackersLost + hitsOnAttacker);
            const nextDefendersLost = Math.min(defenderCount, defendersLost + hitsOnDefender);
            reach[nextAttackersLost][nextDefendersLost] += scale * strikes[hitsOnDefender] * returns[hitsOnAttacker];
          }
        }
      }
    }
    return { winChance, attackerLoss, defenderLoss };
  }
}

/** For every number of units already lost, the chance of scoring 0, 1, 2... hits with the units that remain. */
function hitDistributions(values: readonly number[]): readonly (readonly number[])[] {
  const distributions: (readonly number[])[] = [[1]];
  for (let index = values.length - 1; index >= 0; index -= 1) {
    distributions.unshift(withOneMoreRoll(distributions[0], Math.min(1, Math.max(0, values[index] / DICE_SIDES))));
  }
  return distributions;
}

/** The chance of 0, 1, 2... hits from rolls that each hit with their own chance. */
function hitChancesOf(chances: readonly number[]): readonly number[] {
  return chances.reduce<readonly number[]>(withOneMoreRoll, [1]);
}

function withOneMoreRoll(hitsSoFar: readonly number[], hitChance: number): readonly number[] {
  const next = new Array<number>(hitsSoFar.length + 1).fill(0);
  hitsSoFar.forEach((chance, hits) => {
    next[hits] += chance * (1 - hitChance);
    next[hits + 1] += chance * hitChance;
  });
  return next;
}

/** Total cost of the first 0, 1, 2... units in the casualty order. */
function runningCost(
  unitIds: readonly string[],
  unitCatalog: Readonly<Record<string, UnitDefinition>>,
): readonly number[] {
  const totals = [0];
  for (const unitId of unitIds) {
    totals.push(totals[totals.length - 1] + (unitCatalog[unitId]?.cost ?? 0));
  }
  return totals;
}

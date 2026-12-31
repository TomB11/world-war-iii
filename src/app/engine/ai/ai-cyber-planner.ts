import { AiContext } from '../../interfaces/ai-context';
import { AiCyberPlan } from '../../models/ai-plan.model';
import { PlayerState } from '../../models/player.model';
import { Region } from '../../models/region.model';
import { DICE_SIDES } from '../constants/dice.constants';
import { AiThreatMap } from './ai-threat-map';
import { regionWorth } from './ai-region-worth.util';
import { misjudgement } from './ai-noise.util';

interface ValuedPlan {
  readonly plan: AiCyberPlan;
  readonly value: number;
}

function rivalsOf(context: AiContext): readonly PlayerState[] {
  const { state, playerId, rules, factions } = context;
  return state.players.filter(
    (player) => !player.isEliminated && rules.isHostileTo(state, player.id, playerId, factions),
  );
}

/** Money a hack brings in on average, before its price: the hacker's level decides whether it works, the rival's wealth how much there is to take. */
export function expectedLoot(hackLevel: number, rival: PlayerState, lootDice: number): number {
  return averageLoot(rival.treasury, lootDice, 0) * Math.min(1, hackLevel / DICE_SIDES);
}

/** Average sum of the dice still to be rolled on top of `rolled`, never more than the treasury holds. */
function averageLoot(treasury: number, diceLeft: number, rolled: number): number {
  if (diceLeft === 0) {
    return Math.min(rolled, treasury);
  }
  let average = 0;
  for (let roll = 1; roll <= DICE_SIDES; roll += 1) {
    average += averageLoot(treasury, diceLeft - 1, rolled + roll) / DICE_SIDES;
  }
  return average;
}

/** The richest rival: a hack is equally likely to work against each of them. */
export function pickHackTarget(context: AiContext): string | null {
  let richest: PlayerState | null = null;
  for (const rival of rivalsOf(context)) {
    if (!richest || rival.treasury > richest.treasury) {
      richest = rival;
    }
  }
  return richest?.id ?? null;
}

/** The enemy region a free missile hurts most: worth a lot and actually holding units to hit. */
export function pickMissileTarget(context: AiContext): string | null {
  const { state, rules, factions, playerId } = context;
  let best: { id: string; worth: number } | null = null;
  for (const region of Object.values(state.regions)) {
    if (region.ownerId === null || !rules.isHostileTo(state, region.ownerId, playerId, factions)) {
      continue;
    }
    const hasUnits = rules.getUnitsInRegion(state, region.id).length > 0;
    const worth = regionWorth(context, region) * (hasUnits ? 1 : 0.1);
    if (!best || worth > best.worth) {
      best = { id: region.id, worth };
    }
  }
  return best?.id ?? null;
}

/** The Cyber Attack action with the best expected return on its price, or null when none is worth it. */
export function planCyberAction(context: AiContext): AiCyberPlan | null {
  const price = context.economyConfig.cyberAttackCost;
  const options: ValuedPlan[] = [];
  for (const region of Object.values(context.state.regions)) {
    const value = influenceValue(context, region);
    if (value > 0) {
      options.push({
        plan: { action: 'influence', targetRegionId: region.id },
        value: value * context.doctrine.cyberWeight * misjudgement(context, `influence:${region.id}`) - price,
      });
    }
  }
  const hackTargetId = pickHackTarget(context);
  const hackTarget = rivalsOf(context).find((rival) => rival.id === hackTargetId);
  if (hackTarget) {
    const hackLevel = context.rules.getPlayer(context.state, context.playerId)?.hackLevel ?? 0;
    options.push(
      { plan: { action: 'hack', targetPlayerId: hackTarget.id }, value: hackValue(context, hackLevel, hackTarget) },
      { plan: { action: 'upgradeHackLevel' }, value: hackUpgradeValue(context, hackTarget) },
    );
  }
  const sabotage = context.canSabotage ? bestSabotage(context) : null;
  if (sabotage) {
    options.push(sabotage);
  }
  const best = options.reduce<ValuedPlan | null>(
    (current, option) => (option.value > (current?.value ?? 0) ? option : current),
    null,
  );
  return best?.plan ?? null;
}

/** What one hack at this level is worth, its price already paid. */
function hackValue(context: AiContext, hackLevel: number, target: PlayerState): number {
  const { economyConfig, strategy, doctrine } = context;
  const loot = expectedLoot(hackLevel, target, economyConfig.hackLootDice) * (1 + strategy.cyber.stolenMoneyDenialFactor);
  return loot * doctrine.cyberWeight * misjudgement(context, `hack:${target.id}`) - economyConfig.cyberAttackCost;
}

/**
 * What the next Hack Level is worth as a step towards the highest one: the
 * extra profit of the hacks to come, less everything the way there costs,
 * spread over its steps. Units were bought before this phase, so it is only
 * ever paid from what they left over.
 */
function hackUpgradeValue(context: AiContext, target: PlayerState): number {
  const { economyConfig, strategy, rules, state, playerId } = context;
  const player = rules.getPlayer(state, playerId);
  const steps = economyConfig.hackLevelMax - (player?.hackLevel ?? economyConfig.hackLevelMax);
  if (!player || steps <= 0 || player.treasury < economyConfig.hackLevelUpgradeCost) {
    return 0;
  }
  const profitAt = (hackLevel: number): number => Math.max(0, hackValue(context, hackLevel, target));
  const extraProfit = profitAt(economyConfig.hackLevelMax) - profitAt(player.hackLevel);
  return (extraProfit * strategy.cyber.hackUpgradeHorizonTurns) / steps - economyConfig.hackLevelUpgradeCost;
}

/**
 * Expected worth of one Political Influence attempt: the region and the army
 * that would defect, spread over the attempts still needed. Regions already
 * started are therefore finished first. Spoiling a rival about to take the
 * region counts too; a region a teammate is already working on is left to them.
 */
function influenceValue(context: AiContext, region: Region): number {
  const { economyConfig, strategy, state, playerId, rules, factions, unitCatalog } = context;
  if (region.ownerId !== null) {
    return 0;
  }
  const tokens = region.influenceTokens ?? {};
  const ownTokens = tokens[playerId] ?? 0;
  const others = Object.entries(tokens).filter(([id]) => id !== playerId);
  const isRival = (id: string): boolean => rules.isHostileTo(state, id, playerId, factions);
  if (others.some(([id, count]) => !isRival(id) && count > 0 && count >= ownTokens)) {
    return 0;
  }
  const highestOther = Math.max(0, ...others.map(([, count]) => count));
  const tokensNeeded = Math.max(1, economyConfig.politicalInfluenceMajority - (ownTokens - highestOther));
  const successChance = Math.min(1, economyConfig.politicalInfluenceThreshold / DICE_SIDES);

  const garrisonWorth = rules
    .getUnitsInRegion(state, region.id)
    .reduce((total, unit) => total + (unitCatalog[unit.unitId]?.cost ?? 0), 0);
  const isBordering = region.neighbors.some((id) => state.regions[id]?.ownerId === playerId);
  const worth =
    (regionWorth(context, region) + garrisonWorth * strategy.cyber.garrisonWorthFactor) *
    (isBordering ? 1 : strategy.cyber.remoteInfluenceFactor);
  const isRivalAboutToTakeIt = others.some(
    ([id, count]) => isRival(id) && count + 1 - ownTokens >= economyConfig.politicalInfluenceMajority,
  );
  const spoiling = isRivalAboutToTakeIt ? worth * strategy.cyber.rivalBlockFactor * successChance : 0;
  return (worth * successChance) / tokensNeeded + spoiling;
}

/** Sabotage costs nothing: aim it at the best factory of whichever rival puts the AI under most pressure. */
function bestSabotage(context: AiContext): ValuedPlan | null {
  const { state, strategy } = context;
  const threats = new AiThreatMap(context);
  let best: ValuedPlan | null = null;
  for (const rival of rivalsOf(context)) {
    const pressure = threats.pressureFrom(rival.id) * strategy.cyber.sabotageThreatWeight;
    for (const region of Object.values(state.regions)) {
      if (region.ownerId !== rival.id || state.sabotagedRegionIds.includes(region.id)) {
        continue;
      }
      const value = region.factory * strategy.cyber.sabotageFactoryWorth * (1 + pressure);
      if (!best || value > best.value) {
        best = { plan: { action: 'sabotage', targetPlayerId: rival.id, targetRegionId: region.id }, value };
      }
    }
  }
  return best;
}

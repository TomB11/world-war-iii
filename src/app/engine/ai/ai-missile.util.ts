import { AiContext } from '../../interfaces/ai-context';
import { AiStrikePlan } from '../../models/ai-plan.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { INTERCEPT_THRESHOLD } from '../commands/fire-missile.constants';
import { hasInterceptor } from '../commands/shared/missile-resolution';
import { DICE_SIDES } from '../constants/dice.constants';
import { AiThreatMap } from './ai-threat-map';
import { casualtyOrder } from './ai-casualty-choice.util';
import { regionWorth } from './ai-region-worth.util';
import { defendersAt, garrisonAt, isWorthwhileTarget, refreshedAt } from './ai-situation.util';

/** Own launchers that can still declare a strike this turn, with the regions each of them can hit. */
export function launcherTargets(context: AiContext): ReadonlyMap<UnitInstance, readonly string[]> {
  const { state, playerId, rules, unitCatalog, factions } = context;
  const targets = new Map<UnitInstance, readonly string[]>();
  if (freeMissiles(context).length === 0) {
    return targets;
  }
  for (const unit of state.units) {
    if (
      unit.ownerId === playerId &&
      unitCatalog[unit.unitId]?.canDeclareMissile &&
      unit.transportedBy === null &&
      !unit.hasFoughtThisTurn &&
      unit.movesRemaining > 0
    ) {
      const reachable = [...rules.getMissileStrikeTargets(state, unit, unitCatalog, factions).keys()];
      targets.set(
        unit,
        reachable.filter((id) => state.regions[id] !== undefined && isWorthwhileTarget(context, state.regions[id])),
      );
    }
  }
  return targets;
}

/** Attack values of all missiles in Reserve, strongest first — the order pickMissile fires them in. */
function missileValues(context: AiContext): readonly number[] {
  const reserve = context.rules.getPlayer(context.state, context.playerId)?.reserve ?? [];
  return reserve
    .filter((entry) => context.unitCatalog[entry.unitId]?.category === 'missile')
    .flatMap((entry) => Array<number>(entry.quantity).fill(context.unitCatalog[entry.unitId]?.attack ?? 0))
    .sort((a, b) => b - a);
}

/** Attack values of the missiles no declared strike has claimed yet. */
export function freeMissiles(context: AiContext): readonly number[] {
  return missileValues(context).slice(context.rules.countDeclaredStrikes(context.state, context.playerId));
}

/** The missile type to fire next: the strongest in Reserve. */
export function pickMissile(context: AiContext): string | null {
  const attackOf = (unitId: string): number => context.unitCatalog[unitId]?.attack ?? 0;
  const reserve = context.rules.getPlayer(context.state, context.playerId)?.reserve ?? [];
  const missiles = reserve
    .filter((entry) => entry.quantity > 0 && context.unitCatalog[entry.unitId]?.category === 'missile')
    .map((entry) => entry.unitId)
    .sort((a, b) => attackOf(b) - attackOf(a));
  return missiles[0] ?? null;
}

/** Chance that a missile destroys a unit there: its own hit roll, then a possible interception. */
export function strikeHitChances(
  context: AiContext,
  targetId: string,
  missiles: readonly number[],
): readonly number[] {
  const { state, playerId, unitCatalog, rules, factions } = context;
  const getsThrough = hasInterceptor(state, targetId, playerId, unitCatalog, rules, factions)
    ? 1 - INTERCEPT_THRESHOLD / DICE_SIDES
    : 1;
  return missiles.map((attack) => Math.min(1, attack / DICE_SIDES) * getsThrough);
}

/** Hit chances of the strikes already declared on this region, assuming the weakest claimed missiles end up there. */
export function declaredStrikeChances(context: AiContext, targetId: string): readonly number[] {
  const declaredHere = context.state.missileDeclarations[targetId]?.length ?? 0;
  const claimed = missileValues(context).slice(0, context.rules.countDeclaredStrikes(context.state, context.playerId));
  return declaredHere === 0 ? [] : strikeHitChances(context, targetId, claimed.slice(-declaredHere));
}

/**
 * The most useful missile strike available, or null when keeping the missile
 * is better. A strike helps by the enemy unit it destroys, by the pressure
 * this takes off own regions nearby, and by the better odds it gives own
 * units already attacking the same region.
 */
export function bestStrike(context: AiContext): AiStrikePlan | null {
  const [missile] = freeMissiles(context);
  if (missile === undefined) {
    return null;
  }
  const threats = new AiThreatMap(context);
  const gains = new Map<string, number>();
  let best: AiStrikePlan | null = null;
  for (const [launcher, targetIds] of launcherTargets(context)) {
    for (const targetId of targetIds) {
      const gain = gains.get(targetId) ?? strikeGain(context, threats, targetId, missile);
      gains.set(targetId, gain);
      if (gain >= context.strategy.missile.minimumStrikeGain && (!best || gain > best.gain)) {
        best = { launcherId: launcher.id, targetId, gain };
      }
    }
  }
  return best;
}

function strikeGain(context: AiContext, threats: AiThreatMap, targetId: string, missile: number): number {
  const { state, playerId, strategy, doctrine, odds, unitCatalog } = context;
  const region = state.regions[targetId];
  // Neutral units would join whoever wins the region over peacefully; bombing them alone gains nothing.
  const attackers = garrisonAt(context, targetId);
  if (!region || (region.ownerId === null && attackers.length === 0)) {
    return 0;
  }
  const defenders = casualtyOrder(defendersAt(context, targetId), unitCatalog, false);
  const declared = declaredStrikeChances(context, targetId);
  const added = strikeHitChances(context, targetId, [missile]);
  const before = odds.forecastAfterStrikes(attackers, defenders, true, declared);
  const after = odds.forecastAfterStrikes(attackers, defenders, true, [...declared, ...added]);
  const destroyed = after.defenderLoss - before.defenderLoss;
  const saved = before.attackerLoss - after.attackerLoss;
  const conquest = (after.winChance - before.winChance) * regionWorth(context, region) * doctrine.offenceWeight;

  const ignored = new Set(defenders.slice(0, declared.length).map((unit) => unit.id));
  const victim = defenders[declared.length];
  const relief = victim ? added[0] * pressureFrom(context, threats, ignored, victim) : 0;
  return destroyed * strategy.attack.enemyLossWeight + saved * strategy.attack.ownLossWeight + conquest + relief;
}

/** How much safer, in money, own regions become once `victim` is gone. */
function pressureFrom(
  context: AiContext,
  threats: AiThreatMap,
  alreadyGone: ReadonlySet<string>,
  victim: UnitInstance,
): number {
  const without = new Set([...alreadyGone, victim.id]);
  let relief = 0;
  for (const region of Object.values(context.state.regions)) {
    if (region.ownerId === context.playerId && threats.isThreatened(region.id)) {
      const garrison = garrisonAt(context, region.id);
      const safer = threats.hold(region.id, garrison, without) - threats.hold(region.id, garrison, alreadyGone);
      relief = Math.max(relief, safer * regionWorth(context, region));
    }
  }
  return relief * context.doctrine.defenceWeight;
}

/** The context as Attack Moves will find it, with these missiles added to the Reserve: own units rested, ready to attack. */
export function attackMovesPreview(context: AiContext, extraMissileIds: readonly string[]): AiContext {
  const { state, playerId } = context;
  return {
    ...context,
    state: {
      ...state,
      units: state.units.map((unit) =>
        unit.ownerId === playerId
          ? { ...refreshedAt(context, unit, unit.regionId), transportedBy: unit.transportedBy }
          : unit,
      ),
      players: state.players.map((player) =>
        player.id === playerId
          ? { ...player, reserve: [...player.reserve, ...extraMissileIds.map((unitId) => ({ unitId, quantity: 1 }))] }
          : player,
      ),
    },
  };
}

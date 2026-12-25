import { AiContext } from '../../interfaces/ai-context';
import { Region } from '../../models/region.model';

export function capitalOf(context: AiContext): string | null {
  const player = context.rules.getPlayer(context.state, context.playerId);
  return player ? (context.factions[player.factionId]?.capitalRegionId ?? null) : null;
}

export function isCapitalLost(context: AiContext): boolean {
  const capital = context.state.regions[capitalOf(context) ?? ''];
  return capital !== undefined && capital.ownerId !== context.playerId;
}

/** What holding this region is worth to the AI, in money: income to come, factory, victory star, capital. */
export function regionWorth(context: AiContext, region: Region): number {
  const tuning = context.strategy.regionWorth;
  let worth = region.value * tuning.incomeHorizonTurns + region.factory * tuning.factory;
  if (region.isVictoryStar) {
    worth += tuning.star * (isNearVictory(context) ? tuning.starEndgameMultiplier : 1);
  }
  if (region.id === capitalOf(context)) {
    worth += tuning.ownCapital;
  } else if (Object.values(context.factions).some((faction) => faction.capitalRegionId === region.id)) {
    worth += tuning.enemyCapital;
  }
  return worth;
}

function isNearVictory(context: AiContext): boolean {
  const { state, playerId, rules, factions, economyConfig } = context;
  const margin = context.strategy.regionWorth.starEndgameMargin;
  const ownStars = rules.getVictoryStarCount(state, playerId);
  const teamStars = state.players
    .filter((player) => !rules.isHostileTo(state, player.id, playerId, factions))
    .reduce((total, player) => total + rules.getVictoryStarCount(state, player.id), 0);
  return (
    (!state.teamVictoryOnly && ownStars >= economyConfig.soloVictoryStarCount - margin) ||
    teamStars >= economyConfig.teamVictoryStarCount - margin
  );
}

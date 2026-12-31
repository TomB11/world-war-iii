import { Faction } from '../models/faction.model';
import { FactionStanding } from '../models/faction-standing.model';
import { GameState } from '../models/game-state.model';

/** Every faction's score and its place overall and within its alliance, best first (PROJECT_RULES.txt section 2). */
export function finalStandings(state: GameState, factions: Readonly<Record<string, Faction>>): readonly FactionStanding[] {
  const scored = state.players.map(({ id, factionId, treasury }) => {
    const held = Object.values(state.regions).filter(({ ownerId }) => ownerId === id);
    const starRegions = held.filter(({ isVictoryStar }) => isVictoryStar).length;
    return {
      playerId: id,
      teamId: factions[factionId]?.teamId,
      starRegions,
      otherRegions: held.length - starRegions,
      treasury,
      score: held.length + treasury,
    };
  });
  const rankAmong = (rivals: typeof scored, score: number): number => 1 + rivals.filter((rival) => rival.score > score).length;
  return scored
    .map(({ teamId, ...standing }) => ({
      ...standing,
      overallRank: rankAmong(scored, standing.score),
      allianceRank: rankAmong(scored.filter((rival) => rival.teamId === teamId), standing.score),
    }))
    .sort((a, b) => a.overallRank - b.overallRank);
}

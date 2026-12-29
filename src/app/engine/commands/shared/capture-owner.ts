import { Faction } from '../../../models/faction.model';
import { GameState } from '../../../models/game-state.model';
import { Region } from '../../../models/region.model';
import { RulesEngine } from '../../rules-engine';

/**
 * Who holds a region once `captorId` has taken it by force: a teammate gets
 * back a region it owned when the war began, anything else goes to the captor
 * (PROJECT_RULES.md section 8).
 */
export function ownerAfterCapture(
  state: GameState,
  region: Region,
  captorId: string,
  factions: Readonly<Record<string, Faction>>,
  rules: RulesEngine,
): string {
  const home = rules.getPlayer(state, region.homeOwnerId ?? captorId);
  const isReturned = home !== null && !home.isEliminated && !rules.isHostileTo(state, home.id, captorId, factions);
  return isReturned ? home.id : captorId;
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { FACTION_ACCENTS } from '../../../screens/game-screen/faction-accents.constants';
import { AiTurnService } from '../../../services/ai-turn.service';
import { AiPlaybackStore } from '../../../state/ai-playback/ai-playback.store';
import { GameCoreStore } from '../../../state/core/game-core.store';

/**
 * Caption and controls over the map while the AI factions take their turns
 * on it. Covers the whole screen, so nothing can be clicked on their behalf.
 */
@Component({
  selector: 'wwiii-ai-playback',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ai-playback.component.html',
  styleUrl: './ai-playback.component.scss',
  host: { '(document:keydown.escape)': 'aiTurnService.skipAll()' },
})
export class AiPlaybackComponent {
  protected readonly playback = inject(AiPlaybackStore);
  protected readonly aiTurnService = inject(AiTurnService);
  private readonly gameCoreStore = inject(GameCoreStore);

  protected readonly faction = computed(() => {
    const player = this.gameCoreStore.state()?.players.find(({ id }) => id === this.playback.playerId());
    return player
      ? { name: player.displayName, flag: getOwnerFlagPath(player.id), accent: FACTION_ACCENTS[player.factionId] ?? null }
      : null;
  });
}

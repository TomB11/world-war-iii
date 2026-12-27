import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RulesEngine } from '../../../engine/rules-engine';
import { BitcoinIconComponent } from '../../shared/bitcoin-icon/bitcoin-icon.component';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { GameCoreStore } from '../../../state/core/game-core.store';

interface TreasuryEntry {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly treasury: number;
  readonly starCount: number;
  readonly flagPath: string;
  readonly isEliminated: boolean;
}

/** Top-bar strip with the treasury and white-star (victory) regions of every faction but the one playing, whose own are in TurnPanelComponent. */
@Component({
  selector: 'wwiii-treasury-overview',
  standalone: true,
  imports: [BitcoinIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './treasury-overview.component.html',
  styleUrl: './treasury-overview.component.scss',
})
export class TreasuryOverviewComponent {
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly rules = new RulesEngine();

  protected readonly entries = computed<readonly TreasuryEntry[]>(() => {
    const state = this.gameCoreStore.state();
    if (!state) {
      return [];
    }
    const factions = this.gameCoreStore.factions();
    return state.players.filter((player) => player.id !== state.activePlayerId).map((player) => ({
      id: player.id,
      name: factions[player.factionId]?.name ?? player.displayName,
      color: factions[player.factionId]?.color ?? 'var(--wwiii-accent)',
      treasury: player.treasury,
      starCount: this.rules.getVictoryStarCount(state, player.id),
      flagPath: getOwnerFlagPath(player.factionId),
      isEliminated: player.isEliminated,
    }));
  });
}

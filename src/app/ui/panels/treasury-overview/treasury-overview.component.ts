import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RulesEngine } from '../../../engine/rules-engine';
import { BitcoinIconComponent } from '../../shared/bitcoin-icon/bitcoin-icon.component';
import { GameCoreStore } from '../../../state/core/game-core.store';

interface TreasuryEntry {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly treasury: number;
  readonly starCount: number;
  readonly isActive: boolean;
  readonly isEliminated: boolean;
}

/** Header strip showing every faction's current treasury and how many white-star (victory) regions it owns; the active faction is highlighted. */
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
    return state.players.map((player) => ({
      id: player.id,
      name: factions[player.factionId]?.name ?? player.displayName,
      color: factions[player.factionId]?.color ?? 'var(--wwiii-accent)',
      treasury: player.treasury,
      starCount: this.rules.getVictoryStarCount(state, player.id),
      isActive: player.id === state.activePlayerId,
      isEliminated: player.isEliminated,
    }));
  });
}

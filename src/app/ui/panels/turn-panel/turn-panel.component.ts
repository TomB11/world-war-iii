import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { BitcoinIconComponent } from '../../shared/bitcoin-icon/bitcoin-icon.component';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { AiStore } from '../../../state/ai/ai.store';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { CAPITAL_IMAGE_IDS, TURN_START_CARD_MS } from './turn-panel.constants';

/**
 * Who is playing, with their money and victory stars, at the start of the top
 * bar. The flag opens the headquarters card, which also shows by itself for a
 * moment at the start of every human turn.
 */
@Component({
  selector: 'wwiii-turn-panel',
  standalone: true,
  imports: [BitcoinIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './turn-panel.component.html',
  styleUrl: './turn-panel.component.scss',
})
export class TurnPanelComponent {
  protected readonly gameCoreStore = inject(GameCoreStore);

  private readonly aiStore = inject(AiStore);

  protected readonly cardOpen = signal(false);
  protected readonly turnNumber = computed(() => this.gameCoreStore.state()?.turnNumber ?? 0);
  protected readonly flagPath = computed(() => getOwnerFlagPath(this.gameCoreStore.activePlayer()?.factionId ?? null));

  /** Changes once per human turn; null while an AI plays. */
  private readonly humanTurnKey = computed(() => {
    const player = this.gameCoreStore.activePlayer();
    return player && !this.aiStore.isActivePlayerAiControlled() ? `${this.turnNumber()}:${player.id}` : null;
  });

  constructor() {
    effect((onCleanup) => {
      if (this.humanTurnKey() === null) {
        this.cardOpen.set(false);
        return;
      }
      this.cardOpen.set(true);
      this.closeTimer = setTimeout(() => this.cardOpen.set(false), TURN_START_CARD_MS);
      onCleanup(() => clearTimeout(this.closeTimer));
    });
  }

  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  protected toggleCard(): void {
    clearTimeout(this.closeTimer);
    this.cardOpen.update((open) => !open);
  }

  protected readonly capitalImagePath = computed(() => {
    const factionId = this.gameCoreStore.activePlayer()?.factionId;
    if (!factionId) {
      return null;
    }
    const imageId = CAPITAL_IMAGE_IDS[factionId] ?? factionId;
    return `assets/capitals/${imageId}.jpg`;
  });

  protected readonly reserveCount = computed(() => {
    const player = this.gameCoreStore.activePlayer();
    if (!player) {
      return 0;
    }
    return player.reserve.reduce((total, entry) => total + entry.quantity, 0);
  });

  protected readonly ownedRegionCount = computed(() => {
    const player = this.gameCoreStore.activePlayer();
    if (!player) {
      return 0;
    }
    return Object.values(this.gameCoreStore.regions()).filter((region) => region.ownerId === player.id).length;
  });

  protected readonly ownedVictoryStarCount = computed(() => {
    const player = this.gameCoreStore.activePlayer();
    if (!player) {
      return 0;
    }
    return Object.values(this.gameCoreStore.regions()).filter(
      (region) => region.ownerId === player.id && region.isVictoryStar,
    ).length;
  });
}

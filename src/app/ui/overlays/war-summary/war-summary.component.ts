import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SYNTHETIC_OWNER_NAMES } from '../../../core/constants/synthetic-owner-ids.constants';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { VictoryStore } from '../../../state/victory/victory.store';

/** The war in numbers: each faction's regions and losses, and the largest battle. */
@Component({
  selector: 'wwiii-war-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './war-summary.component.html',
  styleUrl: './war-summary.component.scss',
})
export class WarSummaryComponent {
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly victoryStore = inject(VictoryStore);

  protected readonly turnNumber = computed(() => this.gameCoreStore.state()?.turnNumber ?? 0);

  /** Victors first, then by how much land each faction holds. */
  protected readonly rows = computed(() => {
    const state = this.gameCoreStore.state();
    if (!state) {
      return [];
    }
    const { regionsTaken, unitsLost } = state.warRecord;
    const winnerIds = this.victoryStore.winnerIds();
    return state.players
      .map(({ id }) => ({
        id,
        name: this.ownerName(id),
        flagPath: getOwnerFlagPath(id),
        isWinner: winnerIds.includes(id),
        regionsHeld: Object.values(state.regions).filter(({ ownerId }) => ownerId === id).length,
        regionsTaken: regionsTaken[id] ?? 0,
        unitsLost: unitsLost[id] ?? 0,
      }))
      .sort((a, b) => Number(b.isWinner) - Number(a.isWinner) || b.regionsHeld - a.regionsHeld);
  });

  protected readonly largestBattle = computed(() => {
    const battle = this.gameCoreStore.state()?.warRecord.largestBattle;
    if (!battle) {
      return null;
    }
    const seaZone = this.gameCoreStore.seaZones()[battle.locationId];
    return {
      ...battle,
      place: this.gameCoreStore.regions()[battle.locationId]?.name ?? (seaZone ? `sea zone ${seaZone.label}` : battle.locationId),
      attackerName: this.ownerName(battle.attackerId),
      defenderName: this.ownerName(battle.defenderId),
    };
  });

  private ownerName(ownerId: string): string {
    const player = this.gameCoreStore.state()?.players.find(({ id }) => id === ownerId);
    return this.gameCoreStore.factions()[player?.factionId ?? '']?.name ?? SYNTHETIC_OWNER_NAMES[ownerId] ?? ownerId;
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SYNTHETIC_OWNER_NAMES } from '../../../core/constants/synthetic-owner-ids.constants';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { finalStandings } from '../../../engine/final-standings';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { VictoryStore } from '../../../state/victory/victory.store';

/** The war in numbers: each faction's final place, regions, money and losses, and the largest battle. */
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

  /** Best overall score first. */
  protected readonly rows = computed(() => {
    const state = this.gameCoreStore.state();
    if (!state) {
      return [];
    }
    const { regionsTaken, unitsLost } = state.warRecord;
    const winnerIds = this.victoryStore.winnerIds();
    return finalStandings(state, this.gameCoreStore.factions()).map((standing) => ({
      ...standing,
      name: this.ownerName(standing.playerId),
      flagPath: getOwnerFlagPath(standing.playerId),
      isWinner: winnerIds.includes(standing.playerId),
      regionsTaken: regionsTaken[standing.playerId] ?? 0,
      unitsLost: unitsLost[standing.playerId] ?? 0,
    }));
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

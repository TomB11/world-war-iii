import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { RulesEngine } from '../../../engine/rules-engine';
import { ALLIANCE_OPTIONS } from '../../../screens/choose-side/alliance-sides.constants';
import { FACTION_ACCENTS } from '../../../screens/game-screen/faction-accents.constants';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MapUiStore } from '../../../state/map/map-ui.store';

/**
 * How close everyone is to winning, always in sight above the map. Opened, it
 * explains both ways to win while the map shows all victory stars.
 */
@Component({
  selector: 'wwiii-victory-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './victory-progress.component.html',
  styleUrl: './victory-progress.component.scss',
  host: { '(document:keydown.escape)': 'mapUiStore.setVictoryStarsShown(false)' },
})
export class VictoryProgressComponent {
  private readonly gameCoreStore = inject(GameCoreStore);
  protected readonly mapUiStore = inject(MapUiStore);
  private readonly rules = new RulesEngine();

  protected readonly soloGoal = computed(() => this.gameCoreStore.economyConfig()?.soloVictoryStarCount ?? 0);
  protected readonly allianceGoal = computed(() => this.gameCoreStore.economyConfig()?.teamVictoryStarCount ?? 0);
  /** The player went on after a solo win, so only an alliance can still win. */
  protected readonly isAllianceOnly = computed(() => this.gameCoreStore.state()?.teamVictoryOnly ?? false);

  private readonly starRegions = computed(() => Object.values(this.gameCoreStore.regions()).filter(({ isVictoryStar }) => isVictoryStar));
  protected readonly starTotal = computed(() => this.starRegions().length);

  protected readonly factions = computed(() => {
    const state = this.gameCoreStore.state();
    return (state?.players ?? []).map((player) => ({
      id: player.id,
      name: this.gameCoreStore.factions()[player.factionId]?.name ?? player.displayName,
      teamId: this.gameCoreStore.factions()[player.factionId]?.teamId,
      flagPath: getOwnerFlagPath(player.factionId),
      color: FACTION_ACCENTS[player.factionId] ?? 'var(--wwiii-accent)',
      stars: state ? this.rules.getVictoryStarCount(state, player.id) : 0,
      isActive: player.id === state?.activePlayerId,
    }));
  });

  protected readonly alliances = computed(() =>
    ALLIANCE_OPTIONS.map(({ teamId, name }) => {
      const members = this.factions().filter((faction) => faction.teamId === teamId);
      return {
        teamId,
        name,
        members,
        stars: members.reduce((total, { stars }) => total + stars, 0),
        isActive: members.some(({ isActive }) => isActive),
      };
    }),
  );

  protected readonly active = computed(() => this.factions().find(({ isActive }) => isActive) ?? null);

  /** Stars outside the active player's alliance, the ones worth attacking. */
  protected readonly targets = computed(() => {
    const allies = this.alliances().find(({ isActive }) => isActive)?.members.map(({ id }) => id) ?? [];
    return this.starRegions()
      .filter(({ ownerId }) => ownerId === null || !allies.includes(ownerId))
      .map(({ id, name, ownerId }) => ({ id, name, flagPath: getOwnerFlagPath(ownerId), isNeutral: ownerId === null }))
      .sort((a, b) => Number(b.isNeutral) - Number(a.isNeutral) || a.name.localeCompare(b.name));
  });

  protected toggle(): void {
    this.mapUiStore.setVictoryStarsShown(!this.mapUiStore.victoryStarsShown());
  }

  protected showRegion(regionId: string): void {
    this.mapUiStore.setVictoryStarsShown(false);
    this.mapUiStore.showLocation(regionId);
  }
}

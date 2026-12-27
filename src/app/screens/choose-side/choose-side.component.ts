import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { getOwnerFlagPath } from '../../core/utils/owner-flag.util';
import { SoloSetupStore } from '../../state/solo-setup/solo-setup.store';
import { SetupScreenComponent } from '../../ui/shared/setup-screen/setup-screen.component';
import { FACTION_ACCENTS } from '../game-screen/faction-accents.constants';
import { ALLIANCE_OPTIONS, AllianceOption } from './alliance-sides.constants';

/**
 * Second screen of pre-game setup (app.routes.ts path 'choose-side', reached
 * from GameModeComponent for Solo Command Mode only): the player picks the
 * commanders they will play. All of them come from one alliance (teamId in
 * data/factions.json), so picking one from the other alliance starts the
 * selection over there. Every faction left out is played by the AI.
 * "Continue" proceeds to /solo-setup (AI Doctrine/Difficulty).
 */
@Component({
  selector: 'wwiii-choose-side',
  standalone: true,
  imports: [SetupScreenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './choose-side.component.html',
  styleUrl: './choose-side.component.scss',
})
export class ChooseSideComponent {
  private readonly router = inject(Router);
  private readonly soloSetup = inject(SoloSetupStore);

  protected readonly alliances = ALLIANCE_OPTIONS;
  protected readonly flagPathOf = getOwnerFlagPath;
  protected readonly accents = FACTION_ACCENTS;
  protected readonly selectedAlliance = signal<AllianceOption | null>(null);
  protected readonly selectedFactionIds = signal<readonly string[]>([]);

  protected readonly summary = computed(() => {
    const ids = this.selectedFactionIds();
    const names = (this.selectedAlliance()?.factions ?? []).filter(({ id }) => ids.includes(id)).map(({ name }) => name);
    if (names.length === 0) {
      return 'Pick one or more commanders from the same alliance.';
    }
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    return `You command ${list}. The AI plays everyone else.`;
  });

  protected selectWholeAlliance(alliance: AllianceOption): void {
    this.selectedAlliance.set(alliance);
    this.selectedFactionIds.set(alliance.factions.map(({ id }) => id));
  }

  protected toggleFaction(alliance: AllianceOption, factionId: string): void {
    if (alliance !== this.selectedAlliance()) {
      this.selectedAlliance.set(alliance);
      this.selectedFactionIds.set([factionId]);
      return;
    }
    this.selectedFactionIds.update((ids) =>
      ids.includes(factionId) ? ids.filter((id) => id !== factionId) : [...ids, factionId],
    );
  }

  protected isFactionSelected(factionId: string): boolean {
    return this.selectedFactionIds().includes(factionId);
  }

  protected back(): void {
    void this.router.navigateByUrl('/game-mode');
  }

  protected continue(): void {
    const alliance = this.selectedAlliance();
    const factionIds = this.selectedFactionIds();
    if (!alliance || factionIds.length === 0) {
      return;
    }
    this.soloSetup.setHumanFactionSelection(alliance.teamId, factionIds);
    void this.router.navigateByUrl('/solo-setup');
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SoloSetupStore } from '../../state/solo-setup/solo-setup.store';
import { ALLIANCE_OPTIONS, AllianceSide } from './alliance-sides.constants';

/**
 * Second screen of pre-game setup (app.routes.ts path 'choose-side', reached
 * from GameModeComponent for Solo Command Mode only): a single background image split into two
 * transparent click zones — left picks the Western Allies (EUTO/USA/SEATO,
 * teamId 'team-west' in data/factions.json), right picks the Eurasian Pact
 * (Russia/China/Arabia League, 'team-east'). This is the human's alliance
 * for Solo Command Mode. The player then chooses which of that alliance's
 * factions they will command; all remaining factions, including the opposing
 * alliance, are AI-controlled. "Continue" proceeds to /solo-setup (AI
 * Doctrine/Difficulty).
 */
@Component({
  selector: 'wwiii-choose-side',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './choose-side.component.html',
  styleUrl: './choose-side.component.scss',
})
export class ChooseSideComponent {
  private readonly router = inject(Router);
  private readonly soloSetup = inject(SoloSetupStore);

  protected readonly backgroundImage = 'assets/menu/choose.jpg';
  protected readonly selectedSide = signal<AllianceSide | null>(null);
  protected readonly selectedFactionIds = signal<readonly string[]>([]);
  protected readonly selectedAlliance = computed(() =>
    ALLIANCE_OPTIONS.find((alliance) => alliance.side === this.selectedSide()) ?? null,
  );

  protected selectSide(side: AllianceSide): void {
    this.selectedSide.set(side);
    const alliance = ALLIANCE_OPTIONS.find((option) => option.side === side);
    this.selectedFactionIds.set(alliance?.factions.map((faction) => faction.id) ?? []);
  }

  protected toggleFaction(factionId: string): void {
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

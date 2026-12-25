import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SoloSetupStore } from '../../state/solo-setup/solo-setup.store';

/**
 * First half of pre-game setup (app.routes.ts path 'game-mode', reached
 * from MainMenuComponent's "Start Game"): pick between full local hotseat
 * (every faction human-controlled, no AI) and Solo Command Mode (the
 * player picks one alliance's factions, the AI plays the rest). Hotseat has
 * nothing left to configure, so it goes straight to the game; solo continues
 * to ChooseSideComponent and then SoloSetupComponent.
 */
@Component({
  selector: 'wwiii-game-mode',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game-mode.component.html',
  styleUrl: './game-mode.component.scss',
})
export class GameModeComponent {
  private readonly router = inject(Router);
  private readonly soloSetup = inject(SoloSetupStore);

  protected startHotseat(): void {
    // Drops a selection left over from an earlier solo game, which would otherwise hand factions to the AI.
    this.soloSetup.setSelection(null);
    void this.router.navigateByUrl('/game');
  }

  protected configureSoloGame(): void {
    void this.router.navigateByUrl('/choose-side');
  }

  protected back(): void {
    void this.router.navigateByUrl('/');
  }
}

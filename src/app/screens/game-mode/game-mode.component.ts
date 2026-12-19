import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { GameMode, SoloSetupStore } from '../../state/solo-setup/solo-setup.store';

/**
 * First half of pre-game setup (app.routes.ts path 'game-mode', reached
 * from MainMenuComponent's "Start Game"): pick between full local hotseat
 * (every faction human-controlled, no AI) and Solo Command Mode (the
 * player picks one alliance's factions, the AI plays the rest). This
 * decides whether ChooseSideComponent's "Continue" skips straight to the
 * game or proceeds to SoloSetupComponent for AI Doctrine/Difficulty.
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

  protected selectMode(mode: GameMode): void {
    this.soloSetup.setMode(mode);
    void this.router.navigateByUrl('/choose-side');
  }

  protected back(): void {
    void this.router.navigateByUrl('/');
  }
}

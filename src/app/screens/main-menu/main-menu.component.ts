import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MenuNotice } from '../../interfaces/menu-notice';
import { GameState } from '../../models/game-state.model';
import { SaveGameService } from '../../services/save-game.service';
import { PageViewerComponent } from '../../ui/overlays/page-viewer/page-viewer.component';
import { BackgroundCarouselComponent } from '../../ui/shared/background-carousel/background-carousel.component';
import { SoundToggleComponent } from '../../ui/shared/sound-toggle/sound-toggle.component';
import { BACKGROUND_IMAGES, MANUAL_PAGES, PROLOGUE_PAGES, SECONDS_PER_BACKGROUND } from './main-menu.constants';

/**
 * The app's first screen (app.routes.ts path ''): the logo and the menu
 * straight on a slowly changing battle scene. "Continue" leads when there
 * is a saved game, otherwise "New game" does. This screen never touches the
 * running game: a save is handed to GameScreenComponent through
 * SaveGameService, and "New game" only opens /game-mode.
 */
@Component({
  selector: 'wwiii-main-menu',
  standalone: true,
  imports: [BackgroundCarouselComponent, PageViewerComponent, SoundToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './main-menu.component.html',
  styleUrl: './main-menu.component.scss',
  host: { '(document:keydown.escape)': 'notice.set(null)' },
})
export class MainMenuComponent {
  private readonly router = inject(Router);
  private readonly saveGameService = inject(SaveGameService);

  protected readonly backgroundImages = BACKGROUND_IMAGES;
  protected readonly secondsPerImage = SECONDS_PER_BACKGROUND;
  protected readonly manualPages = MANUAL_PAGES;
  protected readonly prologuePages = PROLOGUE_PAGES;

  protected readonly openViewer = signal<'manual' | 'prologue' | null>(null);
  protected readonly notice = signal<MenuNotice | null>(null);

  /** Read once: this component is created anew every time the player returns to the menu. */
  protected readonly savedGame = signal(this.saveGameService.loadFromLocalStorage());
  protected readonly savedGameLabel = computed(() => {
    const saved = this.savedGame();
    const player = saved?.players.find((candidate) => candidate.id === saved.activePlayerId);
    return saved ? `Turn ${saved.turnNumber}${player ? `, ${player.displayName}` : ''}` : '';
  });

  protected startGame(): void {
    void this.router.navigateByUrl('/game-mode');
  }

  protected continueGame(saved: GameState): void {
    this.saveGameService.setPendingLoad(saved);
    void this.router.navigateByUrl('/game');
  }

  protected async onSaveFileSelected(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    try {
      this.continueGame(await this.saveGameService.importFromFile(file));
    } catch (error) {
      this.notice.set({
        title: 'Loading failed',
        text: error instanceof Error ? error.message : 'Failed to load save file.',
      });
    }
  }

  /**
   * window.close() is a no-op in most browsers unless the tab was opened by
   * script, and there is no callback for it. Still being here after a beat
   * means it silently failed, so we say so instead.
   */
  protected exit(): void {
    window.close();
    setTimeout(
      () =>
        this.notice.set({
          title: 'Quit',
          text: "Your browser didn't allow the tab to close automatically. You can close it yourself.",
        }),
      200,
    );
  }
}

import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { GameState } from '../../../models/game-state.model';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { GameSessionService } from '../../../services/game-session.service';
import { SaveGameService } from '../../../services/save-game.service';

/**
 * The game menu at the end of the top bar: Save/Export/Import (PROJECT_RULES.txt section 40:
 * "Entire game state must be saved"). Save is a localStorage quick-save
 * consumed by MainMenuComponent's "Continue"; Export/Import round-trip the
 * same GameState through a downloaded JSON file for backups or moving a
 * save between machines. Menu leaves for the main menu, asking first when
 * there is progress that Save has not stored yet.
 */
@Component({
  selector: 'wwiii-save-load-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'closeOnOutsidePress($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
  templateUrl: './save-load-panel.component.html',
  styleUrl: './save-load-panel.component.scss',
})
export class SaveLoadPanelComponent {
  protected readonly gameCoreStore = inject(GameCoreStore);
  private readonly gameSession = inject(GameSessionService);
  private readonly saveGameService = inject(SaveGameService);
  private readonly router = inject(Router);
  /** The state Save last stored; GameState is immutable, so any later progress is a different object. */
  private lastSavedState: GameState | null = null;

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly open = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly messageIsError = signal(false);
  private messageTimer: ReturnType<typeof setTimeout> | undefined;

  protected closeOnOutsidePress(event: Event): void {
    if (this.open() && event.target instanceof Node && !this.host.contains(event.target)) {
      this.open.set(false);
    }
  }

  protected save(): void {
    if (this.gameCoreStore.saveGame()) {
      this.lastSavedState = this.gameCoreStore.state();
      this.showMessage('Game saved.', false);
    } else {
      this.showMessage('The browser could not store the save. Use Export to file instead.', true);
    }
  }

  protected exportSave(): void {
    this.gameCoreStore.exportSave();
  }

  protected returnToMenu(): void {
    const hasUnsavedProgress = this.gameCoreStore.state() !== this.lastSavedState;
    if (hasUnsavedProgress && !confirm('Return to the main menu? Progress since your last save will be lost.')) {
      return;
    }
    void this.router.navigateByUrl('/');
  }

  protected triggerImport(): void {
    this.fileInput().nativeElement.click();
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) {
      return;
    }
    if (!confirm('Loading a save replaces your current progress. Continue?')) {
      return;
    }
    try {
      const savedState = await this.saveGameService.importFromFile(file);
      if (await this.gameSession.start(savedState)) {
        this.showMessage('Save loaded.', false);
      } else {
        this.showMessage(this.gameCoreStore.loadError() ?? 'Failed to load save file.', true);
      }
    } catch (error) {
      this.showMessage(error instanceof Error ? error.message : 'Failed to load save file.', true);
    }
  }

  private showMessage(text: string, isError: boolean): void {
    this.message.set(text);
    this.messageIsError.set(isError);
    clearTimeout(this.messageTimer);
    // An error stays until the next action, so there is time to read it.
    if (!isError) {
      this.messageTimer = setTimeout(() => this.message.set(null), 3000);
    }
  }
}

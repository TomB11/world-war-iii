import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AudioService } from '../../../services/audio.service';

/**
 * Switches the background music on/off (AudioService.muted). Shown as a round
 * icon button in the game header, or with `labelled` as a full-width text
 * button in the main menu.
 */
@Component({
  selector: 'wwiii-music-toggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './music-toggle.component.html',
  styleUrl: './music-toggle.component.scss',
})
export class MusicToggleComponent {
  private readonly audioService = inject(AudioService);

  readonly labelled = input(false);

  protected readonly muted = this.audioService.muted;
  protected readonly actionLabel = computed(() => (this.muted() ? 'Turn music on' : 'Turn music off'));

  protected toggle(): void {
    this.audioService.toggleMuted();
  }
}

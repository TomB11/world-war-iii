import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AudioService } from '../../../services/audio.service';
import { UnitSoundService } from '../../../services/unit-sound.service';

/**
 * Switches the background music or the unit sounds on/off. Shown as a round
 * icon button in the game header, or with `labelled` as a full-width text
 * button in the main menu.
 */
@Component({
  selector: 'wwiii-sound-toggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sound-toggle.component.html',
  styleUrl: './sound-toggle.component.scss',
})
export class SoundToggleComponent {
  private readonly audioService = inject(AudioService);
  private readonly unitSoundService = inject(UnitSoundService);

  readonly channel = input<'music' | 'units'>('music');
  readonly labelled = input(false);

  private readonly source = computed(() => (this.channel() === 'music' ? this.audioService : this.unitSoundService));
  private readonly channelName = computed(() => (this.channel() === 'music' ? 'music' : 'unit sounds'));

  protected readonly muted = computed(() => this.source().muted());
  protected readonly actionLabel = computed(() => `Turn ${this.channelName()} ${this.muted() ? 'on' : 'off'}`);

  protected toggle(): void {
    this.source().toggleMuted();
  }
}

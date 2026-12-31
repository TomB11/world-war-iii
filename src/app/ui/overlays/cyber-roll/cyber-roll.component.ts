import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { CyberRoll } from '../../../interfaces/cyber-roll';
import { AiPlaybackStore } from '../../../state/ai-playback/ai-playback.store';
import { CyberAttackStore } from '../../../state/cyber/cyber-attack.store';
import { CYBER_DIE_RESULT_MS, CYBER_DIE_TUMBLE_MS } from '../../../state/cyber/cyber-roll.constants';
import { DieCubeComponent } from '../../shared/die-cube/die-cube.component';

/**
 * Throws the die of a Hack or Political Influence in the middle of the
 * screen, the player's own and those of the AI factions being watched, then
 * says what was needed and what came of it. Never blocks a click.
 */
@Component({
  selector: 'wwiii-cyber-roll',
  standalone: true,
  imports: [DieCubeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cyber-roll.component.html',
  styleUrl: './cyber-roll.component.scss',
})
export class CyberRollComponent {
  protected readonly cyberAttackStore = inject(CyberAttackStore);
  private readonly playback = inject(AiPlaybackStore);
  private readonly finishedRollId = signal<number | null>(null);

  private readonly watchedRoll = computed<CyberRoll | null>(() => {
    const roll = this.cyberAttackStore.cyberRoll();
    return roll && !(this.playback.isPlaying() && this.playback.isSkipped(roll.playerId)) ? roll : null;
  });

  /** At most one; a list, so that every roll gets a fresh die to throw. */
  protected readonly rolls = computed(() => {
    const roll = this.watchedRoll();
    return roll && roll.id !== this.finishedRollId() ? [roll] : [];
  });

  /** An AI's die keeps the pace of the playback. */
  private readonly speed = computed(() => (this.playback.isPlaying() ? this.playback.speed() : 1));
  protected readonly tumbleMs = computed(() => CYBER_DIE_TUMBLE_MS / this.speed());

  constructor() {
    effect((onCleanup) => {
      const roll = this.watchedRoll();
      if (!roll) {
        return;
      }
      const tumbleMs = this.tumbleMs();
      const settle = setTimeout(() => this.cyberAttackStore.settleCyberDie(), tumbleMs);
      const finish = setTimeout(() => this.finishedRollId.set(roll.id), tumbleMs + CYBER_DIE_RESULT_MS / this.speed());
      onCleanup(() => {
        clearTimeout(settle);
        clearTimeout(finish);
      });
    });
  }
}

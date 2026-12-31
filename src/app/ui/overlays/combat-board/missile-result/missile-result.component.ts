import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { MissileResult } from '../../../../models/region-combat.model';
import { UnitDefinition } from '../../../../models/unit.model';
import { prefersReducedMotion } from '../../../../core/utils/reduced-motion.util';
import { DieCubeComponent } from '../../../shared/die-cube/die-cube.component';
import { TUMBLE_DURATION_MS } from '../combat-board.constants';

/** The outcome of one missile with the dice behind it: the hit die against the missile's own Attack value, then the interception die if one was rolled. */
@Component({
  selector: 'wwiii-missile-result',
  standalone: true,
  imports: [DieCubeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './missile-result.component.html',
  styleUrl: './missile-result.component.scss',
})
export class MissileResultComponent {
  readonly result = input.required<MissileResult>();
  readonly missile = input<UnitDefinition | null>(null);

  protected readonly missileName = computed(() => this.missile()?.name ?? this.result().missileId);
  protected readonly needed = computed(() => this.missile()?.attack ?? 0);
  protected readonly tumbleMs = TUMBLE_DURATION_MS;
  /** The outcome stays hidden until the dice have landed. */
  protected readonly tumbling = signal(true);

  constructor() {
    effect((onCleanup) => {
      const isRolled = this.result().attackRoll || this.result().interceptRoll;
      if (!isRolled || prefersReducedMotion()) {
        this.tumbling.set(false);
        return;
      }
      this.tumbling.set(true);
      const landing = setTimeout(() => this.tumbling.set(false), TUMBLE_DURATION_MS);
      onCleanup(() => clearTimeout(landing));
    });
  }
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MissileResult } from '../../../../models/region-combat.model';
import { UnitDefinition } from '../../../../models/unit.model';

/** The outcome of one missile with the dice behind it: the hit die against the missile's own Attack value, then the interception die if one was rolled. */
@Component({
  selector: 'wwiii-missile-result',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './missile-result.component.html',
  styleUrl: './missile-result.component.scss',
})
export class MissileResultComponent {
  readonly result = input.required<MissileResult>();
  readonly missile = input<UnitDefinition | null>(null);

  protected readonly missileName = computed(() => this.missile()?.name ?? this.result().missileId);
  protected readonly needed = computed(() => this.missile()?.attack ?? 0);
}

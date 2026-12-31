import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DIE_SIDES, DIE_TURNS } from './die-cube.constants';

/** A six-sided die that tumbles once and comes to rest on `value`. Decorative: say the number in text next to it. */
@Component({
  selector: 'wwiii-die-cube',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './die-cube.component.html',
  styleUrl: './die-cube.component.scss',
  host: { 'aria-hidden': 'true' },
})
export class DieCubeComponent {
  readonly value = input.required<number>();
  readonly tumbleMs = input.required<number>();

  protected readonly sides = DIE_SIDES;
  protected readonly turn = computed(() => DIE_TURNS[this.value()] ?? DIE_TURNS[1]);
}

import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { CombatDieRoll } from '../../../../models/region-combat.model';
import { prefersReducedMotion } from '../../../../core/utils/reduced-motion.util';
import { TUMBLE_DURATION_MS } from '../combat-board.constants';
import { DieCubeComponent } from '../../../shared/die-cube/die-cube.component';
import { UnitIconComponent } from '../../../shared/unit-icon/unit-icon.component';

/**
 * One unit's icon + the die it rolled on the combat board — one of
 * three shapes: a clickable "pick this one as a casualty" button
 * (still-alive units), an inert casualty slot (dead units, shown smaller and
 * grayscale via CSS), or an armed-missile placeholder (pulsing glow, no
 * die, awaiting FireMissileCommand). Shared by both attacker/defender
 * columns' live/casualty rows and the armed-missile slot — previously five
 * near-identical blocks in CombatBoardComponent's template.
 */
@Component({
  selector: 'wwiii-combat-unit-slot',
  standalone: true,
  imports: [DieCubeComponent, UnitIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './combat-unit-slot.component.html',
  styleUrl: './combat-unit-slot.component.scss',
})
export class CombatUnitSlotComponent {
  readonly unitId = input.required<string>();
  readonly unitName = input.required<string>();
  readonly ownerId = input<string | null>(null);
  readonly color = input<string>('#888888');
  readonly size = input<number>(34);
  readonly rollInfo = input<CombatDieRoll | null>(null);
  /** Still alive (clickable button) vs a casualty/armed-missile (inert display). */
  readonly interactive = input<boolean>(false);
  /** Only meaningful while `interactive` — whether this side is currently allowed to pick a casualty. */
  readonly clickable = input<boolean>(false);
  /** Only meaningful while not `interactive` — an armed missile awaiting its roll, instead of an ordinary casualty. */
  readonly armed = input<boolean>(false);

  readonly unitClick = output<void>();

  /** Briefly true right after a fresh roll lands, driving a one-shot "pop" on the die (CombatDieRoll is a new object every round, even when a unit rolls the same number twice, so reference inequality alone marks a new roll — see constructor). */
  protected readonly rollJustLanded = signal(false);
  /** True while the die is still tumbling, before it settles on its result. */
  protected readonly rolling = signal(false);
  /** At most one; a list, so that every roll gets a fresh die to throw. */
  protected readonly rolls = computed(() => {
    const roll = this.rollInfo();
    return roll ? [roll] : [];
  });
  protected readonly tumbleMs = TUMBLE_DURATION_MS;
  protected readonly title = computed(() => {
    const roll = this.rollInfo();
    return roll && !this.rolling() ? `${this.unitName()}: rolled ${roll.roll}, ${roll.hit ? 'hit' : 'miss'}` : this.unitName();
  });
  /** One-shot hit/miss effect on the whole slot, set the moment the die lands and cleared after it plays. */
  protected readonly outcomeFx = signal<'hit' | 'miss' | null>(null);
  private lastRollInfo: CombatDieRoll | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearTimers());
    effect(() => {
      const roll = this.rollInfo();
      if (roll && roll !== this.lastRollInfo) {
        this.playRoll(roll);
      }
      this.lastRollInfo = roll;
    });
  }

  /** Purely cosmetic: the result is already known, the die only takes its time to show it. */
  private playRoll(roll: CombatDieRoll): void {
    this.clearTimers();
    const land = (): void => {
      this.clearTimers();
      this.rolling.set(false);
      this.rollJustLanded.set(true);
      this.outcomeFx.set(roll.hit ? 'hit' : 'miss');
      this.timers.push(setTimeout(() => this.rollJustLanded.set(false), 420));
      this.timers.push(setTimeout(() => this.outcomeFx.set(null), 900));
    };
    if (prefersReducedMotion()) {
      land();
      return;
    }
    this.rolling.set(true);
    this.rollJustLanded.set(false);
    this.outcomeFx.set(null);
    this.timers.push(setTimeout(land, TUMBLE_DURATION_MS));
  }

  private clearTimers(): void {
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers = [];
  }
}

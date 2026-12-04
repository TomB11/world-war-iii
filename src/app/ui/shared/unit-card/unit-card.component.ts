import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { UnitIconComponent } from '../unit-icon/unit-icon.component';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { GameCoreStore } from '../../../state/core/game-core.store';

/**
 * One "unit + quantity" card — icon in a framed slot, name × count label
 * below, optionally draggable. Shared by every place that lists a group of
 * same-type units for a region/sea-zone (RegionInfoPanelComponent's plain
 * unit list, contested-battle defenders/attackers, and sea-zone unit list —
 * previously four copies of the same markup block).
 *
 * Purely presentational: whether a drag is actually legal (active player's
 * own movable unit, correct phase, etc.) is the caller's business logic —
 * this only reports the raw pointerdown via `dragStart` and reflects
 * `draggable` as a CSS hook.
 */
@Component({
  selector: 'wwiii-unit-card',
  standalone: true,
  imports: [UnitIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './unit-card.component.html',
  styleUrl: './unit-card.component.scss',
})
export class UnitCardComponent {
  private readonly gameCoreStore = inject(GameCoreStore);

  readonly unitId = input.required<string>();
  readonly unitName = input.required<string>();
  readonly ownerId = input.required<string | null>();
  readonly ownerName = input.required<string>();
  readonly color = input.required<string>();
  readonly quantity = input.required<number>();
  readonly draggable = input<boolean>(false);
  readonly iconSize = input<number>(84);

  /** Owner's flag (same asset the map uses for owned regions); null for an unowned unit. */
  protected readonly flagPath = computed(() => {
    const ownerId = this.ownerId();
    return ownerId ? getOwnerFlagPath(ownerId) : null;
  });

  protected readonly unitDefinition = computed(() => this.gameCoreStore.units()[this.unitId()] ?? null);
  protected readonly unitType = computed(() => {
    const category = this.unitDefinition()?.category;
    return category ? `${category.charAt(0).toUpperCase()}${category.slice(1)}` : 'Unknown';
  });
  protected readonly attackLabel = computed(() => {
    const attack = this.unitDefinition()?.attack ?? 0;
    return attack > 0 ? `≤ ${attack} on d6` : 'Cannot attack';
  });
  protected readonly tooltipTitle = computed(
    () => {
      const unit = this.unitDefinition();
      if (!unit) {
        return `${this.unitName()} × ${this.quantity()}`;
      }
      const ability = unit.specialAbility ? `\nSpecial: ${unit.specialAbility}` : '';
      return [
        `${this.unitName()} × ${this.quantity()}`,
        `Type: ${this.unitType()}`,
        `Movement: ${unit.movement}`,
        `Attack: ${this.attackLabel()}`,
        `Defense: ${unit.defense > 0 ? `≤ ${unit.defense} on d6` : 'No defense roll'}`,
        `Cost: ${unit.cost}${ability}`,
      ].join('\n');
    },
  );

  readonly dragStart = output<PointerEvent>();
}

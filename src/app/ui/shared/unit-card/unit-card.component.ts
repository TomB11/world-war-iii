import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { BitcoinIconComponent } from '../bitcoin-icon/bitcoin-icon.component';
import { UnitIconComponent } from '../unit-icon/unit-icon.component';
import { TooltipPosition } from '../../../interfaces/tooltip-position';
import { clamp } from '../../../core/utils/math.util';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { UnitSoundService } from '../../../services/unit-sound.service';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { TOOLTIP_GAP_PX, TOOLTIP_VIEWPORT_MARGIN_PX } from './unit-card.constants';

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
  imports: [BitcoinIconComponent, UnitIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './unit-card.component.html',
  styleUrl: './unit-card.component.scss',
})
export class UnitCardComponent {
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly unitSoundService = inject(UnitSoundService);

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

  private readonly tooltip = viewChild<ElementRef<HTMLElement>>('tooltip');
  protected readonly tooltipPosition = signal<TooltipPosition | null>(null);

  /**
   * Positions the tooltip against the browser window rather than the card, so
   * a scrolling panel around the card can't cut it off: above the card when it
   * fits there, otherwise below, and always fully on screen.
   */
  protected showTooltip(card: HTMLElement): void {
    const tooltip = this.tooltip()?.nativeElement;
    if (!tooltip) {
      return;
    }
    const cardRect = card.getBoundingClientRect();
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    const margin = TOOLTIP_VIEWPORT_MARGIN_PX;
    const cardCenter = cardRect.left + cardRect.width / 2;
    const left = clamp(cardCenter - width / 2, margin, Math.max(margin, window.innerWidth - width - margin));
    const topAbove = cardRect.top - TOOLTIP_GAP_PX - height;
    const below = topAbove < margin;
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    this.tooltipPosition.set({
      left,
      top: below ? Math.min(cardRect.bottom + TOOLTIP_GAP_PX, maxTop) : topAbove,
      arrowLeft: cardCenter - left,
      below,
    });
  }

  /** The unit is heard as soon as it is grabbed, so for a click and for a drag alike. */
  protected onPointerDown(event: PointerEvent): void {
    this.unitSoundService.play(this.unitId());
    this.dragStart.emit(event);
  }

  protected hideTooltip(): void {
    this.tooltipPosition.set(null);
  }
}

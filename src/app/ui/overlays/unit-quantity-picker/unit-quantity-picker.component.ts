import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MovementStore } from '../../../state/movement/movement.store';

@Component({
  selector: 'wwiii-unit-quantity-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './unit-quantity-picker.component.html',
  styleUrl: './unit-quantity-picker.component.scss',
})
export class UnitQuantityPickerComponent {
  protected readonly movementStore = inject(MovementStore);
  private readonly gameCoreStore = inject(GameCoreStore);
  protected readonly quantity = signal(1);

  protected readonly maxQuantity = computed(
    () => this.movementStore.pendingUnitDrop()?.unitInstanceIds.length ?? 1,
  );
  protected readonly actionLabel = computed(() =>
    this.movementStore.pendingUnitDrop()?.action === 'attack' ? 'Attack with' : 'Move',
  );
  protected readonly confirmLabel = computed(() =>
    this.movementStore.pendingUnitDrop()?.action === 'attack' ? `Attack with ${this.quantity()}` : `Move ${this.quantity()}`,
  );
  protected readonly unitLabel = computed(() => {
    const firstId = this.movementStore.pendingUnitDrop()?.unitInstanceIds[0];
    const unit = firstId ? this.gameCoreStore.state()?.units.find((candidate) => candidate.id === firstId) : null;
    return unit ? this.gameCoreStore.units()[unit.unitId]?.name ?? unit.unitId : 'units';
  });
  protected readonly destinationLabel = computed(() => {
    const destinationId = this.movementStore.pendingUnitDrop()?.destinationId;
    if (!destinationId) {
      return '';
    }
    const region = this.gameCoreStore.regions()[destinationId];
    if (region) {
      return region.name;
    }
    const seaZone = this.gameCoreStore.seaZones()[destinationId];
    return seaZone ? `Sea Zone ${seaZone.label}` : destinationId;
  });

  constructor() {
    effect(() => {
      this.quantity.set(this.maxQuantity());
    });
  }

  protected setQuantity(value: number): void {
    const normalized = Math.min(Math.max(Math.trunc(value), 1), this.maxQuantity());
    this.quantity.set(normalized);
  }

  protected confirm(): void {
    this.movementStore.confirmPendingUnitDrop(this.quantity());
  }

  protected cancel(): void {
    this.movementStore.cancelPendingUnitDrop();
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MapUiStore } from '../../../state/map/map-ui.store';

/** Says which unit was picked up with a tap and what to do next, with a way to put it back. */
@Component({
  selector: 'wwiii-carried-unit-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './carried-unit-bar.component.html',
  styleUrl: './carried-unit-bar.component.scss',
})
export class CarriedUnitBarComponent {
  protected readonly mapUiStore = inject(MapUiStore);
  private readonly gameCoreStore = inject(GameCoreStore);

  protected readonly label = computed(() => {
    const unit = this.mapUiStore.carriedUnit();
    if (!unit) {
      return null;
    }
    const name = this.gameCoreStore.units()[unit.unitId]?.name ?? unit.unitId;
    const count = unit.unitInstanceIds.length;
    return count > 1 ? `${name} × ${count}` : name;
  });
}

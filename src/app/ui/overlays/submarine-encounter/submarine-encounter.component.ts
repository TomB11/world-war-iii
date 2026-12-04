import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MovementStore } from '../../../state/movement/movement.store';

@Component({
  selector: 'wwiii-submarine-encounter',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './submarine-encounter.component.html',
  styleUrl: './submarine-encounter.component.scss',
})
export class SubmarineEncounterComponent {
  protected readonly movementStore = inject(MovementStore);
  private readonly gameCoreStore = inject(GameCoreStore);

  protected readonly seaZoneLabel = computed(() => {
    const id = this.movementStore.submarineEncounter()?.targetSeaZoneId;
    return id ? this.gameCoreStore.seaZones()[id]?.label ?? id : '';
  });

  protected passThrough(): void {
    this.movementStore.passThroughSubmarineEncounter();
  }

  protected attack(): void {
    this.movementStore.attackSubmarineEncounter();
  }
}

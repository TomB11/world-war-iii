import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { VictoryStore } from '../../../state/victory/victory.store';

/** Film-like bars and the victor's name over the map while its camera flies across the won cities (WorldMapComponent). */
@Component({
  selector: 'wwiii-victory-tour',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './victory-tour.component.html',
  styleUrl: './victory-tour.component.scss',
  host: { '(document:keydown.escape)': 'skip()' },
})
export class VictoryTourComponent {
  protected readonly victoryStore = inject(VictoryStore);

  protected skip(): void {
    if (this.victoryStore.isTouring()) {
      this.victoryStore.finishTour();
    }
  }
}

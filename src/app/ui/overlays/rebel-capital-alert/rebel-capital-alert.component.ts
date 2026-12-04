import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameCoreStore } from '../../../state/core/game-core.store';

@Component({
  selector: 'wwiii-rebel-capital-alert',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rebel-capital-alert.component.html',
  styleUrl: './rebel-capital-alert.component.scss',
})
export class RebelCapitalAlertComponent {
  protected readonly gameCoreStore = inject(GameCoreStore);

  protected acknowledge(): void {
    this.gameCoreStore.dismissCapitalLostNotice();
  }
}

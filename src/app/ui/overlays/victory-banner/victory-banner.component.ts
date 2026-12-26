import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { VictoryStore } from '../../../state/victory/victory.store';
import { WarSummaryComponent } from '../war-summary/war-summary.component';
import { GameCoreStore } from '../../../state/core/game-core.store';

/** The victor and a summary of the war, shown after the camera tour once PROJECT_RULES.md section 2's win condition is met. */
@Component({
  selector: 'wwiii-victory-banner',
  standalone: true,
  imports: [WarSummaryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './victory-banner.component.html',
  styleUrl: './victory-banner.component.scss',
})
export class VictoryBannerComponent {
  protected readonly gameCoreStore = inject(GameCoreStore);
  protected readonly victoryStore = inject(VictoryStore);
  private readonly router = inject(Router);

  protected returnToMenu(): void {
    void this.router.navigateByUrl('/');
  }
}

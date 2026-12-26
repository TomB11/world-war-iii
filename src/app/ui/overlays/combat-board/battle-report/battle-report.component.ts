import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** The end of a battle, laid over the battlefield. The missile dice of a strike that decided it can be projected inside. */
@Component({
  selector: 'wwiii-battle-report',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './battle-report.component.html',
  styleUrl: './battle-report.component.scss',
})
export class BattleReportComponent {
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
  readonly won = input<boolean>(false);
  readonly flagPath = input<string | null>(null);

  readonly dismissed = output<void>();
}

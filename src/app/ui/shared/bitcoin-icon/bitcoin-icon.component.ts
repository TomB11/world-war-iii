import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The game's currency symbol, sized to the text it sits in. Purely decorative: the number beside it carries the meaning. */
@Component({
  selector: 'wwiii-bitcoin-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bitcoin-icon.component.html',
  styleUrl: './bitcoin-icon.component.scss',
})
export class BitcoinIconComponent {}

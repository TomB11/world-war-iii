import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AudioService } from '../services/audio.service';

@Component({
  selector: 'wwiii-root',
  standalone: true,
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  /** Injected only to instantiate it at app startup — AudioService runs entirely off its own router/CombatStore subscriptions, see its class doc. */
  private readonly audioService = inject(AudioService);
}

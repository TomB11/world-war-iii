import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Frame of the screens between the main menu and the game: a dimmed scene,
 * a back button, the heading and, under the content, a bar for the main
 * action (project it with the `setupAction` attribute).
 */
@Component({
  selector: 'wwiii-setup-screen',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './setup-screen.component.html',
  styleUrl: './setup-screen.component.scss',
})
export class SetupScreenComponent {
  readonly heading = input.required<string>();
  readonly background = input.required<string>();
  readonly back = output<void>();
}

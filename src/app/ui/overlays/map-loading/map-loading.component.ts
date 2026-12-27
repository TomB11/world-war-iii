import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Covers the game screen until the map can be shown complete, then fades away. */
@Component({
  selector: 'wwiii-map-loading',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './map-loading.component.html',
  styleUrl: './map-loading.component.scss',
  host: { '[class.is-done]': 'done()', '[attr.aria-hidden]': 'done() || null' },
})
export class MapLoadingComponent {
  /** 0 to 1. */
  readonly progress = input.required<number>();
  readonly done = input.required<boolean>();

  protected readonly percent = computed(() => Math.round(this.progress() * 100));
}

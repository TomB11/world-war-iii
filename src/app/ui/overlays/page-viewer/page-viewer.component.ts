import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PageLens } from '../../../interfaces/page-lens';
import { PAGE_LENS_SIZE, PAGE_LENS_ZOOM } from './page-viewer.constants';

/**
 * Full-screen reader for pre-rendered pages (the manual, the prologue): one
 * page at a time, a magnifier under the pointer and an enlarged view.
 * Arrow keys turn pages, Escape goes one step back.
 */
@Component({
  selector: 'wwiii-page-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './page-viewer.component.html',
  styleUrl: './page-viewer.component.scss',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class PageViewerComponent implements AfterViewInit, OnDestroy {
  readonly heading = input.required<string>();
  readonly pages = input.required<readonly string[]>();
  readonly closed = output<void>();

  protected readonly index = signal(0);
  protected readonly enlarged = signal(false);
  protected readonly lens = signal<PageLens | null>(null);
  protected readonly page = computed(() => this.pages()[this.index()]);
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isLast = computed(() => this.index() === this.pages().length - 1);

  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly document = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.ownerDocument;
  private readonly openedFrom = this.document.activeElement;

  ngAfterViewInit(): void {
    this.dialog().nativeElement.focus();
  }

  ngOnDestroy(): void {
    if (this.openedFrom instanceof HTMLElement) {
      this.openedFrom.focus();
    }
  }

  protected turn(step: number): void {
    this.lens.set(null);
    this.index.update((i) => Math.min(Math.max(i + step, 0), this.pages().length - 1));
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') {
      this.turn(1);
    } else if (event.key === 'ArrowLeft') {
      this.turn(-1);
    } else if (event.key === 'Escape') {
      if (this.enlarged()) {
        this.enlarged.set(false);
      } else {
        this.closed.emit();
      }
    }
  }

  protected moveLens(event: MouseEvent, image: HTMLElement): void {
    const rect = image.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      this.lens.set(null);
      return;
    }
    this.lens.set({
      left: x - PAGE_LENS_SIZE / 2,
      top: y - PAGE_LENS_SIZE / 2,
      size: PAGE_LENS_SIZE,
      bgWidth: rect.width * PAGE_LENS_ZOOM,
      bgHeight: rect.height * PAGE_LENS_ZOOM,
      bgX: PAGE_LENS_SIZE / 2 - x * PAGE_LENS_ZOOM,
      bgY: PAGE_LENS_SIZE / 2 - y * PAGE_LENS_ZOOM,
    });
  }
}

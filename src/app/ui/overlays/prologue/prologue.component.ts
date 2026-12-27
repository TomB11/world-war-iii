import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { PROLOGUE_ALLIANCES, PROLOGUE_CHAPTERS, PROLOGUE_ORDERS } from './prologue.constants';

/**
 * The story behind the war, one chapter per screen. Arrow keys turn the
 * chapters, Escape closes; the last chapter leads straight into a new game.
 */
@Component({
  selector: 'wwiii-prologue',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './prologue.component.html',
  styleUrl: './prologue.component.scss',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class PrologueComponent implements AfterViewInit, OnDestroy {
  readonly closed = output<void>();
  readonly warStarted = output<void>();

  protected readonly chapters = PROLOGUE_CHAPTERS;
  protected readonly alliances = PROLOGUE_ALLIANCES;
  protected readonly orders = PROLOGUE_ORDERS;
  protected readonly flagPathOf = getOwnerFlagPath;

  protected readonly index = signal(0);
  protected readonly chapter = computed(() => this.chapters[this.index()]);
  protected readonly nextImage = computed(() => this.chapters[this.index() + 1]?.image ?? null);
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isLast = computed(() => this.index() === this.chapters.length - 1);

  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly openedFrom =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.ownerDocument.activeElement;

  ngAfterViewInit(): void {
    this.dialog().nativeElement.focus();
  }

  ngOnDestroy(): void {
    if (this.openedFrom instanceof HTMLElement) {
      this.openedFrom.focus();
    }
  }

  protected goTo(index: number): void {
    this.index.set(Math.min(Math.max(index, 0), this.chapters.length - 1));
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') {
      this.goTo(this.index() + 1);
    } else if (event.key === 'ArrowLeft') {
      this.goTo(this.index() - 1);
    } else if (event.key === 'Escape') {
      this.closed.emit();
    }
  }
}

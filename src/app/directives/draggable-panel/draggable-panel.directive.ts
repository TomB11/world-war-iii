import { AfterViewInit, Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';
import { clamp } from '../../core/utils/math.util';
import { readStoredPanelPosition, storePanelPosition } from '../../core/utils/stored-panel-position.util';
import { PanelPosition } from '../../interfaces/panel-position';
import { ARROW_KEY_STEPS, DRAG_HANDLE_SELECTOR } from './draggable-panel.constants';

/**
 * Lets the player move a panel by its `data-drag-handle` element (pointer, or
 * arrow keys while the handle has focus) anywhere within its nearest
 * positioned ancestor. The panel stays where its own layout puts it until it
 * is first moved; a double click on the handle sends it back there. The place
 * is remembered under the storage key given as the directive's value.
 */
@Directive({
  selector: '[wwiiiDraggablePanel]',
  standalone: true,
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'endDrag($event)',
    '(pointercancel)': 'endDrag($event)',
    '(keydown)': 'onKeydown($event)',
    '(dblclick)': 'onDoubleClick($event)',
  },
})
export class DraggablePanelDirective implements AfterViewInit, OnDestroy {
  readonly storageKey = input.required<string>({ alias: 'wwiiiDraggablePanel' });

  private readonly panel = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Where the player put the panel, which may be out of reach while the area is too small for it. */
  private wanted: PanelPosition | null = null;
  private drag: { readonly pointerId: number; readonly offsetX: number; readonly offsetY: number } | null = null;
  private resizeObserver: ResizeObserver | null = null;

  ngAfterViewInit(): void {
    this.wanted = readStoredPanelPosition(this.storageKey());
    this.place();
    // Rows come and go and the window changes size; the panel must stay within reach.
    this.resizeObserver = new ResizeObserver(() => this.place());
    this.resizeObserver.observe(this.panel);
    if (this.panel.offsetParent) {
      this.resizeObserver.observe(this.panel.offsetParent);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  protected onPointerDown(event: PointerEvent): void {
    const handle = this.handleOf(event);
    if (event.button !== 0 || this.drag || !handle) {
      return;
    }
    const current = this.currentPosition();
    this.drag = {
      pointerId: event.pointerId,
      offsetX: event.clientX - current.left,
      offsetY: event.clientY - current.top,
    };
    // Not on the panel: whoever holds the pointer also gets its clicks, and a double click must reach the handle.
    handle.setPointerCapture(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.drag?.pointerId === event.pointerId) {
      this.moveTo({ left: event.clientX - this.drag.offsetX, top: event.clientY - this.drag.offsetY });
    }
  }

  protected endDrag(event: PointerEvent): void {
    if (this.drag?.pointerId === event.pointerId) {
      this.drag = null;
      this.remember();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    const step = ARROW_KEY_STEPS[event.key];
    if (!step || !this.handleOf(event)) {
      return;
    }
    event.preventDefault();
    const current = this.currentPosition();
    this.moveTo({ left: current.left + step[0], top: current.top + step[1] });
    this.remember();
  }

  protected onDoubleClick(event: MouseEvent): void {
    if (this.handleOf(event)) {
      this.wanted = null;
      this.place();
      this.remember();
    }
  }

  /** The handle an event happened on, or null. Buttons inside the handle keep their own clicks and keys. */
  private handleOf({ target }: Event): Element | null {
    return target instanceof Element && target.closest('button') === null ? target.closest(DRAG_HANDLE_SELECTOR) : null;
  }

  private currentPosition(): PanelPosition {
    return { left: this.panel.offsetLeft, top: this.panel.offsetTop };
  }

  private moveTo(position: PanelPosition): void {
    this.wanted = this.withinReach(position);
    this.place();
  }

  private remember(): void {
    storePanelPosition(this.storageKey(), this.wanted);
  }

  private place(): void {
    const { style } = this.panel;
    if (!this.wanted) {
      style.position = style.left = style.top = '';
      return;
    }
    style.position = 'absolute';
    const { left, top } = this.withinReach(this.wanted);
    style.left = `${left}px`;
    style.top = `${top}px`;
  }

  private withinReach(position: PanelPosition): PanelPosition {
    const area = this.panel.offsetParent;
    if (!area) {
      return position;
    }
    return {
      left: clamp(position.left, 0, Math.max(0, area.clientWidth - this.panel.offsetWidth)),
      top: clamp(position.top, 0, Math.max(0, area.clientHeight - this.panel.offsetHeight)),
    };
  }
}

import { Directive, ElementRef, inject, input } from '@angular/core';
import { clamp } from '../core/utils/math.util';

/**
 * Makes the host element (a title bar) drag the floating window passed to it.
 * The window must be absolutely positioned; it is kept fully inside its
 * offset parent. Buttons inside the title bar stay clickable.
 */
@Directive({
  selector: '[wwiiiWindowDragHandle]',
  standalone: true,
  host: {
    '(pointerdown)': 'startDrag($event)',
    '(pointermove)': 'drag($event)',
    '(pointerup)': 'endDrag()',
    '(pointercancel)': 'endDrag()',
  },
})
export class WindowDragHandleDirective {
  private readonly handle = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly windowElement = input.required<HTMLElement>({ alias: 'wwiiiWindowDragHandle' });

  /** Pointer position relative to the window's top-left corner, or null when not dragging. */
  private grabOffset: { readonly x: number; readonly y: number } | null = null;

  protected startDrag(event: PointerEvent): void {
    const pressedButton = event.target instanceof Element && event.target.closest('button') !== null;
    if (event.button !== 0 || pressedButton) {
      return;
    }
    const target = this.windowElement();
    this.grabOffset = { x: event.clientX - target.offsetLeft, y: event.clientY - target.offsetTop };
    this.handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  protected drag(event: PointerEvent): void {
    const target = this.windowElement();
    const bounds = target.offsetParent;
    if (!this.grabOffset || !bounds) {
      return;
    }
    const maxLeft = Math.max(0, bounds.clientWidth - target.offsetWidth);
    const maxTop = Math.max(0, bounds.clientHeight - target.offsetHeight);
    target.style.right = 'auto';
    target.style.left = `${clamp(event.clientX - this.grabOffset.x, 0, maxLeft)}px`;
    target.style.top = `${clamp(event.clientY - this.grabOffset.y, 0, maxTop)}px`;
  }

  protected endDrag(): void {
    this.grabOffset = null;
  }
}

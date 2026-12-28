import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DraggablePanelDirective } from './draggable-panel.directive';

const STORAGE_KEY = 'draggable-panel-spec';

@Component({
  standalone: true,
  imports: [DraggablePanelDirective],
  template: `
    <div style="position: relative; width: 500px; height: 400px">
      <div class="panel" wwiiiDraggablePanel="${STORAGE_KEY}" style="width: 100px; height: 80px">
        <header data-drag-handle>Title <button type="button">Fold</button></header>
        <p>Body</p>
      </div>
    </div>
  `,
})
class HostComponent {}

describe('DraggablePanelDirective', () => {
  let fixture: ComponentFixture<HostComponent>;

  const element = (selector: string): HTMLElement => {
    const found = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector);
    if (!found) {
      throw new Error(`No ${selector}`);
    }
    return found;
  };
  const create = (): void => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    // Synthetic pointers cannot be captured.
    spyOn(element('header'), 'setPointerCapture');
  };
  const place = (): readonly number[] => [element('.panel').offsetLeft, element('.panel').offsetTop];
  const drag = (selector: string, dx: number, dy: number): void => {
    const send = (type: string, clientX: number, clientY: number): void => {
      element(selector).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientX, clientY }));
    };
    send('pointerdown', 10, 10);
    send('pointermove', 10 + dx, 10 + dy);
    send('pointerup', 10 + dx, 10 + dy);
  };

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    create();
  });

  afterEach(() => localStorage.removeItem(STORAGE_KEY));

  it('moves by its handle and is found there again', () => {
    drag('header', 120, 60);
    expect(place()).toEqual([120, 60]);

    fixture.destroy();
    create();
    expect(place()).toEqual([120, 60]);
  });

  it('captures the pointer on the handle, so that double clicks still reach it', () => {
    drag('header', 0, 0);
    expect(element('header').setPointerCapture).toHaveBeenCalledOnceWith(1);
  });

  it('stays within its area', () => {
    drag('header', 9000, 9000);
    expect(place()).toEqual([400, 320]);
  });

  it('does not move by its body or by a button in the handle', () => {
    drag('p', 50, 50);
    drag('button', 50, 50);
    expect(place()).toEqual([0, 0]);
  });

  it('moves with the arrow keys and returns on a double click', () => {
    element('header').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(place()).toEqual([24, 0]);

    element('header').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(place()).toEqual([0, 0]);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('ignores a broken stored position', () => {
    localStorage.setItem(STORAGE_KEY, '{"left":"x"}');
    fixture.destroy();
    create();
    expect(place()).toEqual([0, 0]);
  });
});

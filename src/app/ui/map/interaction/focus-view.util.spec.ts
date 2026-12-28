import { refitView, viewShowing, wholeMapView } from './focus-view.util';
import { mapViewportFor } from './map-viewport.util';

describe('focus view', () => {
  const upright = mapViewportFor(400, 640, 1200, 620);
  const onItsSide = mapViewportFor(840, 300, 1200, 620);
  const middleOf = (view: { scale: number; panX: number; panY: number }, viewport: typeof upright) => ({
    x: (viewport.width / 2 - view.panX) / view.scale,
    y: (viewport.height / 2 - view.panY) / view.scale,
  });

  it('keeps looking at the same place when the phone is turned', () => {
    const view = { scale: 2, panX: -1000, panY: -300 };
    const turned = refitView(view, upright, onItsSide);
    expect(turned.scale).toBe(2);
    expect(middleOf(turned, onItsSide).x).toBeCloseTo(middleOf(view, upright).x);
    expect(middleOf(turned, onItsSide).y).toBeCloseTo(middleOf(view, upright).y);
  });

  it('shows the whole map in the middle of the screen', () => {
    const view = wholeMapView(upright);
    expect(1200 * view.scale).toBeCloseTo(upright.width);
    expect(middleOf(view, upright).y).toBeCloseTo(310);
  });

  it('zooms out just enough to show every target, and stays put when it already does', () => {
    const view = { scale: 3, panX: -1500, panY: -600 };
    const near = [{ x: 560, y: 300 }];
    expect(viewShowing(near, view, upright, 40, 1)).toBe(view);

    const shown = viewShowing([...near, { x: 700, y: 330 }], view, upright, 40, 1);
    expect(shown.scale).toBeLessThan(3);
    for (const x of [560, 700]) {
      expect(x * shown.scale + shown.panX).toBeGreaterThanOrEqual(39.9);
      expect(x * shown.scale + shown.panX).toBeLessThanOrEqual(upright.width - 39.9);
    }
  });

  it('shows both parts of Canada across the edge of the map without zooming out', () => {
    const wide = mapViewportFor(1200, 620, 1200, 620);
    const shown = viewShowing([{ x: 1171, y: 200 }, { x: 95, y: 200 }], { scale: 2, panX: -1200, panY: 0 }, wide, 40, 1);
    expect(shown.scale).toBe(2);
    expect(middleOf(shown, wide).x).toBeCloseTo(1233);
  });

  it('stays with the unit when its targets are too far apart to fit', () => {
    const shown = viewShowing([{ x: 600, y: 300 }, { x: 1150, y: 300 }], { scale: 3, panX: -1500, panY: -600 }, upright, 40, 1);
    expect(shown.scale).toBe(1);
    expect(middleOf(shown, upright).x).toBeCloseTo(600);
  });
});

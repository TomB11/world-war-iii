import { clampViewTransform } from './clamp-view-transform.util';
import { mapViewportFor } from './map-viewport.util';

describe('clampViewTransform', () => {
  const wholeMap = mapViewportFor(1200, 620, 1200, 620);

  it('moves the map endlessly sideways, but not up or down, at scale 1', () => {
    expect(
      clampViewTransform({ scale: 1, panX: 80, panY: -40 }, wholeMap),
    ).toEqual({ scale: 1, panX: -1120, panY: 0 });
  });

  it('goes on with the other side past the left edge and stops at the bottom while zoomed', () => {
    expect(
      clampViewTransform({ scale: 2, panX: 300, panY: -900 }, wholeMap),
    ).toEqual({ scale: 2, panX: -2100, panY: -620 });
  });

  it('preserves a legal pan within the map bounds', () => {
    expect(
      clampViewTransform({ scale: 2, panX: -450, panY: -310 }, wholeMap),
    ).toEqual({ scale: 2, panX: -450, panY: -310 });
  });

  it('centers a map lower than the screen and still pans it sideways', () => {
    const phone = mapViewportFor(400, 640, 1200, 620);
    const view = clampViewTransform({ scale: 0.5, panX: -700, panY: 50 }, phone);
    expect(view.panX).toBeCloseTo(-100);
    expect(view.panY).toBeCloseTo((phone.height - 310) / 2);
  });
});

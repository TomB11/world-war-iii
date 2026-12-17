import { clampViewTransform } from './clamp-view-transform.util';

describe('clampViewTransform', () => {
  it('locks the map in place at scale 1', () => {
    expect(
      clampViewTransform({ scale: 1, panX: 80, panY: -40 }, 1200, 620),
    ).toEqual({ scale: 1, panX: 0, panY: 0 });
  });

  it('prevents panning past any map edge while zoomed', () => {
    expect(
      clampViewTransform({ scale: 2, panX: 300, panY: -900 }, 1200, 620),
    ).toEqual({ scale: 2, panX: 0, panY: -620 });
  });

  it('preserves a legal pan within the map bounds', () => {
    expect(
      clampViewTransform({ scale: 2, panX: -450, panY: -310 }, 1200, 620),
    ).toEqual({ scale: 2, panX: -450, panY: -310 });
  });
});

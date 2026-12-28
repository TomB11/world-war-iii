import { mapViewportFor } from './map-viewport.util';

describe('mapViewportFor', () => {
  it('fits the whole map into a screen shaped roughly like it', () => {
    const viewport = mapViewportFor(1584, 685, 1200, 620);
    expect([viewport.width, viewport.height, viewport.minScale]).toEqual([1200, 620, 1]);
  });

  it('never squeezes the map on a phone, upright or on its side', () => {
    for (const [width, height] of [[390, 640], [844, 290], [667, 270]] as const) {
      const viewport = mapViewportFor(width, height, 1200, 620);
      expect(viewport.unitX).toBe(viewport.unitY);
      expect(viewport.unitX).toBeGreaterThanOrEqual(1);
      expect(viewport.width * viewport.unitX).toBeCloseTo(width);
      expect(viewport.height * viewport.unitY).toBeCloseTo(height);
      // Zoomed all the way out, the whole map is there.
      expect(1200 * viewport.minScale).toBeLessThanOrEqual(viewport.width + 0.001);
      expect(620 * viewport.minScale).toBeLessThanOrEqual(viewport.height + 0.001);
    }
  });
});

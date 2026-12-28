import { acrossSeam, copyPans, nearestView, pointInCopies } from './map-wrap.util';
import { mapViewportFor } from './map-viewport.util';

describe('endless map', () => {
  it('fills the screen with copies of the map wherever it was moved', () => {
    expect(copyPans({ scale: 1, panX: 0, panY: 0 }, 1200, 1200)).toEqual([0]);
    expect(copyPans({ scale: 1, panX: -300, panY: 0 }, 1200, 1200)).toEqual([-300, 900]);
    expect(copyPans({ scale: 0.5, panX: 100, panY: 0 }, 1200, 1200)).toEqual([-500, 100, 700]);
    expect(copyPans({ scale: 1, panX: 0, panY: 0 }, 1200, 1200, 50)).toEqual([-1200, 0, 1200]);
  });

  it('links West Canada and East Canada over the edge, not over the whole world', () => {
    expect(acrossSeam({ x: 1170 }, { x: 95 }, 1200)).toEqual({ x: 1295 });
    expect(acrossSeam({ x: 95 }, { x: 1170 }, 1200)).toEqual({ x: -30 });
    expect(acrossSeam({ x: 420 }, { x: 1021 }, 1200)).toEqual({ x: 1021 });
  });

  it('looks for what sticks out of the next copy only near the edge', () => {
    expect(pointInCopies({ x: 0.5, y: 0.2 }).length).toBe(1);
    expect(pointInCopies({ x: 0.99, y: 0.2 })[1]?.x).toBeCloseTo(-0.01);
    expect(pointInCopies({ x: 0.01, y: 0.2 })[1]?.x).toBeCloseTo(1.01);
  });

  it('flies the short way around', () => {
    const viewport = mapViewportFor(1200, 620, 1200, 620);
    const inTheWest = { scale: 2, panX: 0, panY: 0 };
    const inTheEast = { scale: 2, panX: -2300, panY: 0 };
    expect(nearestView(inTheWest, inTheEast, viewport).panX).toBe(-2400);
    expect(nearestView(inTheEast, inTheWest, viewport).panX).toBe(100);
  });
});

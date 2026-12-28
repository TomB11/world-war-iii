import { VICTORY_TOUR } from './victory-tour.constants';
import { mapViewportFor } from './map-viewport.util';
import { pickTourStops, tourViewAt } from './victory-tour.util';

describe('victory tour', () => {
  const viewport = mapViewportFor(1200, 620, 1200, 620);
  const start = { scale: 2, panX: -600, panY: -310 };
  const legMs = VICTORY_TOUR.flightMs + VICTORY_TOUR.stayMs;

  it('starts in the capital, spreads out and always goes on to the nearest city', () => {
    const capital = { x: 500, y: 300 };
    const besideCapital = { x: 505, y: 300 };
    const near = { x: 700, y: 300 };
    const far = { x: 1100, y: 300 };
    expect(pickTourStops([capital, besideCapital, far, near], 3)).toEqual([capital, near, far]);
  });

  it('never invents stops', () => {
    expect(pickTourStops([], 4)).toEqual([]);
    expect(pickTourStops([{ x: 1, y: 2 }], 4)).toEqual([{ x: 1, y: 2 }]);
  });

  it('begins where the camera was, stays over the city, and ends with the whole map', () => {
    const stops = [{ x: 600, y: 310 }];
    expect(tourViewAt(start, stops, 0, viewport)).toEqual(start);
    expect(tourViewAt(start, stops, VICTORY_TOUR.flightMs, viewport)).toEqual({ scale: 3, panX: -1200, panY: -620 });
    const last = tourViewAt(start, stops, legMs * 2 - 1, viewport);
    expect(last?.scale).toBe(1);
    expect(tourViewAt(start, stops, legMs * 2, viewport)).toBeNull();
  });
});

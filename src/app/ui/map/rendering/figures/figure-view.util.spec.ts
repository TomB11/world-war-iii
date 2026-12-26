import { CAMERA_TILT } from './figure.constants';
import { foreshortening, nearestView } from './figure-view.util';

describe('figure views', () => {
  it('picks the closest view and leaves only a small turn', () => {
    const { view, turn } = nearestView(Math.PI / 2 + 0.05, 32);
    expect(view).toBe(8);
    expect(turn).toBeCloseTo(0.05);
  });

  it('wraps headings around in both directions', () => {
    expect(nearestView(-Math.PI / 2, 8).view).toBe(6);
    expect(nearestView(Math.PI * 2 - 0.01, 8).view).toBe(0);
    expect(nearestView(Math.PI * 5, 8).view).toBe(4);
  });

  it('shortens what points up or down the screen, not what lies across it', () => {
    expect(foreshortening(0)).toBeCloseTo(1);
    expect(foreshortening(Math.PI / 2)).toBeCloseTo(CAMERA_TILT);
  });
});

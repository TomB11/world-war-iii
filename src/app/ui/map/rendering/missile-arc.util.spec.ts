import { missileArcPoint } from './missile-arc.util';

describe('missileArcPoint', () => {
  it('starts at the launcher and ends on the target', () => {
    const from = { x: 10, y: 50 };
    const to = { x: 110, y: 80 };
    expect(missileArcPoint(from, to, 0)).toEqual(from);
    expect(missileArcPoint(from, to, 1)).toEqual(to);
  });

  it('bows upwards whichever way the missile flies', () => {
    const left = { x: 0, y: 100 };
    const right = { x: 100, y: 100 };
    expect(missileArcPoint(left, right, 0.5)).toEqual({ x: 50, y: 65 });
    expect(missileArcPoint(right, left, 0.5)).toEqual({ x: 50, y: 65 });
  });

  it('separates several missiles flying the same route', () => {
    const left = { x: 0, y: 100 };
    const right = { x: 100, y: 100 };
    expect(missileArcPoint(left, right, 0.5, 1).y).toBeLessThan(missileArcPoint(left, right, 0.5, 0).y);
  });

  it('still bows out sideways on a vertical path', () => {
    expect(missileArcPoint({ x: 0, y: 0 }, { x: 0, y: 100 }, 0.5).x).not.toBe(0);
  });
});

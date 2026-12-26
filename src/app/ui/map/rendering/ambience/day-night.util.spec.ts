import { DAY_LENGTH_MS, LONGITUDE_SCALE } from './day-night.constants';
import { darknessAt, geoPointAt } from './day-night.util';

describe('day and night', () => {
  const beijing = geoPointAt({ x: 835, y: 254 });
  const newYork = geoPointAt({ x: 68, y: 280 });
  const berlin = geoPointAt({ x: 393, y: 180 });
  const hoursLater = (hours: number): number => (hours / 24) * DAY_LENGTH_MS;

  it('opens with day in China and night in Europe and America', () => {
    expect(darknessAt(beijing, 0)).toBe(0);
    expect(darknessAt(berlin, hoursLater(-2))).toBeGreaterThan(0.9);
    expect(darknessAt(newYork, 0)).toBe(1);
  });

  it('turns that around half a day later', () => {
    expect(darknessAt(beijing, hoursLater(12))).toBe(1);
    expect(darknessAt(newYork, hoursLater(12))).toBe(0);
  });

  it('brings night to China before Europe', () => {
    expect(darknessAt(beijing, hoursLater(8))).toBeGreaterThan(0.9);
    expect(darknessAt(berlin, hoursLater(8))).toBe(0);
  });

  it('continues without a jump from the right edge of the map to the left', () => {
    const first = LONGITUDE_SCALE[0]?.[1] ?? 0;
    const last = LONGITUDE_SCALE[LONGITUDE_SCALE.length - 1]?.[1] ?? 0;
    expect(last - first).toBe(360);
  });

  it('gives the side pictures the time of the place they show', () => {
    expect(geoPointAt({ x: 1040, y: 560 }).longitude).toBe(35);
    expect(geoPointAt({ x: 1150, y: 560 }).longitude).toBe(127);
  });
});

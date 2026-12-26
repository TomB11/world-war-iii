import { SHIP_LANES } from './ambience.constants';
import { buildLane, pointOnLane } from './lane.util';

describe('ship lanes', () => {
  it('moves evenly along a straight lane and stops at its ends', () => {
    const lane = buildLane([[0, 0], [100, 0]]);
    expect(lane.length).toBeCloseTo(100);
    expect(pointOnLane(lane, 25).x).toBeCloseTo(25);
    expect(pointOnLane(lane, -5).x).toBe(0);
    expect(pointOnLane(lane, 500).x).toBe(100);
  });

  it('passes through every waypoint', () => {
    for (const waypoints of SHIP_LANES) {
      const { points } = buildLane(waypoints);
      for (const [x, y] of waypoints) {
        expect(points.some((point) => Math.hypot(point.x - x, point.y - y) < 0.01)).toBeTrue();
      }
    }
  });
});

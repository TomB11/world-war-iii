import { RegionPoint } from '../../../models/region.model';
import { MISSILE_ARC_LANE_STEP, MISSILE_ARC_LIFT_RATIO } from './missile-trajectory.constants';

/** The control point of a missile's curved path: off the middle of the straight line, on its upper side. Each further `lane` bows out more. */
export function missileArcControl(from: RegionPoint, to: RegionPoint, lane = 0): RegionPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const side = dx >= 0 ? 1 : -1;
  // A quadratic curve only reaches halfway to its control point, hence the doubling.
  const lift = (MISSILE_ARC_LIFT_RATIO + lane * MISSILE_ARC_LANE_STEP) * 2 * side;
  return { x: (from.x + to.x) / 2 + dy * lift, y: (from.y + to.y) / 2 - dx * lift };
}

/** The point `progress` (0 launcher .. 1 target) of the way along the curve. */
export function missileArcPoint(from: RegionPoint, to: RegionPoint, progress: number, lane = 0): RegionPoint {
  const control = missileArcControl(from, to, lane);
  const rest = 1 - progress;
  return {
    x: rest * rest * from.x + 2 * rest * progress * control.x + progress * progress * to.x,
    y: rest * rest * from.y + 2 * rest * progress * control.y + progress * progress * to.y,
  };
}

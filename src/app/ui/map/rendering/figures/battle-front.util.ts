import { MapPoint, MapRect } from '../../../../interfaces/map-types';
import { BATTLE_FRONT } from './firefight.constants';

/** Where the two sides of a battle face each other on an attack arrow, in map units. */
export interface BattleFront {
  /** As far as the attackers get. */
  readonly attackers: MapPoint;
  /** The middle of the defenders' line. */
  readonly defenders: MapPoint;
}

/** Puts the front right before the target's flag, so the fighting does not cover it. */
export function battleFront(from: MapPoint, to: MapPoint, target: MapRect, scale: number): BattleFront {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance === 0) {
    return { attackers: to, defenders: to };
  }
  const direction = { x: (from.x - to.x) / distance, y: (from.y - to.y) / distance };
  const line = distanceToEdge(to, direction, target) + BATTLE_FRONT.defenders / scale;
  const gap = BATTLE_FRONT.noMansLand / scale;
  const farthest = distance * (1 - BATTLE_FRONT.minApproach);
  const attackers = Math.min(line + gap, farthest);
  const at = (length: number): MapPoint => ({ x: to.x + direction.x * length, y: to.y + direction.y * length });
  return { attackers: at(attackers), defenders: at(Math.max(0, attackers - gap)) };
}

/** From a point inside the box straight to its edge. */
function distanceToEdge(point: MapPoint, direction: MapPoint, box: MapRect): number {
  const alongX = ((direction.x > 0 ? box.x + box.width : box.x) - point.x) / direction.x;
  const alongY = ((direction.y > 0 ? box.y + box.height : box.y) - point.y) / direction.y;
  return Math.max(0, Math.min(direction.x === 0 ? Infinity : alongX, direction.y === 0 ? Infinity : alongY));
}

import { MapPoint } from '../../../../interfaces/map-types';
import { FIRE_SPOTS } from './ambience.constants';

/**
 * Picks where the fires of a battle burn: around its flag or marker, on land
 * for a land battle and on water for a naval one. A place with no such spot
 * nearby (a tiny island) burns right next to its flag instead.
 */
export function pickFireSpots(
  center: MapPoint,
  atSea: boolean,
  count: number,
  isWater: (point: MapPoint) => boolean,
): readonly MapPoint[] {
  const around = FIRE_SPOTS.map((spot) => ({ x: center.x + spot.x, y: center.y + spot.y }));
  const matching = around.filter((point) => isWater(point) === atSea);
  return matching.length > 0 ? matching.slice(0, count) : around.slice(0, 1);
}

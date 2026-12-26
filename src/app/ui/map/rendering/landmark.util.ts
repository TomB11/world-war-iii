import { MapPoint } from '../../../interfaces/map-types';
import { Region } from '../../../models/region.model';
import { CITY_OFFSET_Y } from './ambience/land-life.constants';
import { MapBuilding } from './map-building-catalog';

/** The middle of the city a landmark stands in, at the landmark's feet, in map units. */
export function cityCenter({ position }: Region, { offsetX, offsetY }: MapBuilding, mapWidth: number, mapHeight: number): MapPoint {
  return { x: position.x * mapWidth + offsetX, y: position.y * mapHeight + offsetY + CITY_OFFSET_Y };
}

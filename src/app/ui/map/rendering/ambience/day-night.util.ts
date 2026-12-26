import { clamp } from '../../../../core/utils/math.util';
import { MapPoint } from '../../../../interfaces/map-types';
import {
  DAY_LENGTH_MS,
  DUSK,
  LATITUDE_SCALE,
  LONGITUDE_SCALE,
  MAP_INSETS,
  NOON_START_LONGITUDE,
  SUN_LATITUDE,
} from './day-night.constants';

const RADIANS = Math.PI / 180;

export interface GeoPoint {
  readonly longitude: number;
  readonly latitude: number;
}

/** Where on Earth a point of the map lies. */
export function geoPointAt(point: MapPoint): GeoPoint {
  const inset = MAP_INSETS.find(
    ({ rect }) =>
      point.x >= rect.x && point.x < rect.x + rect.width && point.y >= rect.y && point.y < rect.y + rect.height,
  );
  return inset ?? { longitude: readScale(LONGITUDE_SCALE, point.x), latitude: readScale(LATITUDE_SCALE, point.y) };
}

/** The longitude where it is noon; it moves west, as the sun does. */
export function noonLongitude(now: number): number {
  return NOON_START_LONGITUDE - ((now / DAY_LENGTH_MS) % 1) * 360;
}

/** 0 in daylight, 1 at night, in between at dusk and dawn. */
export function darknessAt(place: GeoPoint, now: number): number {
  const latitude = place.latitude * RADIANS;
  const sun = SUN_LATITUDE * RADIANS;
  const hour = (place.longitude - noonLongitude(now)) * RADIANS;
  const height = Math.sin(latitude) * Math.sin(sun) + Math.cos(latitude) * Math.cos(sun) * Math.cos(hour);
  const progress = clamp((DUSK.begins - height) / (DUSK.begins - DUSK.ends), 0, 1);
  return progress * progress * (3 - 2 * progress);
}

function readScale(scale: readonly (readonly [number, number])[], position: number): number {
  let [fromPosition, fromValue] = scale[0] ?? [0, 0];
  for (const [toPosition, toValue] of scale) {
    if (position <= toPosition) {
      const share = toPosition === fromPosition ? 0 : (position - fromPosition) / (toPosition - fromPosition);
      return fromValue + (toValue - fromValue) * clamp(share, 0, 1);
    }
    [fromPosition, fromValue] = [toPosition, toValue];
  }
  return fromValue;
}

import { MapViewport } from '../../../interfaces/map-types';
import { MAX_STRETCH, MIN_STRETCHED_UNIT_PX, MIN_UNIT_PX } from './map-viewport.constants';

/**
 * How the map fits an area of the given size in CSS pixels. A screen shaped
 * roughly like the map shows all of it. A phone would squeeze it beyond
 * recognition, so there the map keeps its proportions and only a part of it
 * shows, until the player zooms out.
 */
export function mapViewportFor(cssWidth: number, cssHeight: number, mapWidth: number, mapHeight: number): MapViewport {
  const unitX = cssWidth / mapWidth;
  const unitY = cssHeight / mapHeight;
  const smaller = Math.min(unitX, unitY);
  const larger = Math.max(unitX, unitY);
  if (smaller >= MIN_STRETCHED_UNIT_PX && larger / smaller <= MAX_STRETCH) {
    return { width: mapWidth, height: mapHeight, mapWidth, mapHeight, unitX, unitY, minScale: 1 };
  }
  const unit = Math.max(larger, MIN_UNIT_PX);
  return {
    width: cssWidth / unit,
    height: cssHeight / unit,
    mapWidth,
    mapHeight,
    unitX: unit,
    unitY: unit,
    minScale: smaller / unit,
  };
}

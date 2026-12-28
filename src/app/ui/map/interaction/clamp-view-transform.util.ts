import { MapViewport, ViewTransform } from '../../../interfaces/map-types';
import { clamp } from '../../../core/utils/math.util';
import { wrap } from './map-wrap.util';

/**
 * Sideways the map is endless, so only its first copy is brought back to the
 * screen's left edge. Up and down it keeps covering the viewport, or stays in
 * the middle when it is too small for that.
 */
export function clampViewTransform(view: ViewTransform, viewport: MapViewport): ViewTransform {
  const { scale } = view;
  const mapWidth = viewport.mapWidth * scale;
  return {
    scale,
    // From one map width left of the edge up to the edge itself.
    panX: 0 - wrap(-view.panX, mapWidth),
    panY: clampPan(view.panY, viewport.height - viewport.mapHeight * scale),
  };
}

/** `room` is what the map leaves free in the viewport; negative when it reaches beyond it. */
function clampPan(pan: number, room: number): number {
  return room > 0 ? room / 2 : clamp(pan, room, 0);
}

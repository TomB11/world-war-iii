import { ViewTransform } from '../../../interfaces/map-types';
import { clamp } from '../../../core/utils/math.util';

/** Keeps the transformed map fully covering the viewport so no canvas background can be exposed. */
export function clampViewTransform(
  view: ViewTransform,
  viewportWidth: number,
  viewportHeight: number,
): ViewTransform {
  return {
    scale: view.scale,
    panX: clamp(view.panX, viewportWidth * (1 - view.scale), 0),
    panY: clamp(view.panY, viewportHeight * (1 - view.scale), 0),
  };
}

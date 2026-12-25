import { MapPoint, ViewTransform } from '../../../interfaces/map-types';
import { clampViewTransform } from './clamp-view-transform.util';

/** The view that puts `point` (map-unit space) in the middle of the viewport, or as close as the map edge allows. */
export function focusViewOn(point: MapPoint, scale: number, viewportWidth: number, viewportHeight: number): ViewTransform {
  return clampViewTransform(
    { scale, panX: viewportWidth / 2 - point.x * scale, panY: viewportHeight / 2 - point.y * scale },
    viewportWidth,
    viewportHeight,
  );
}

/** The eased in-between view at `progress` (0..1) of a camera flight. */
export function interpolateView(from: ViewTransform, to: ViewTransform, progress: number): ViewTransform {
  const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  const mix = (a: number, b: number): number => a + (b - a) * eased;
  return { scale: mix(from.scale, to.scale), panX: mix(from.panX, to.panX), panY: mix(from.panY, to.panY) };
}

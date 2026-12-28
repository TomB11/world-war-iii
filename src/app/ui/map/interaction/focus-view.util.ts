import { MapPoint, MapViewport, ViewTransform } from '../../../interfaces/map-types';
import { clampViewTransform } from './clamp-view-transform.util';
import { nearestCopy } from './map-wrap.util';

/** The view that puts `point` (map-unit space) at `spot` of the viewport (0..1, its middle by default), or as close as the map edge allows. */
export function focusViewOn(point: MapPoint, scale: number, viewport: MapViewport, spot: MapPoint = { x: 0.5, y: 0.5 }): ViewTransform {
  return clampViewTransform(
    { scale, panX: viewport.width * spot.x - point.x * scale, panY: viewport.height * spot.y - point.y * scale },
    viewport,
  );
}

export function wholeMapView(viewport: MapViewport): ViewTransform {
  return focusViewOn({ x: viewport.mapWidth / 2, y: viewport.mapHeight / 2 }, viewport.minScale, viewport);
}

/** The same place of the map in the middle of a viewport that changed its size. */
export function refitView(view: ViewTransform, before: MapViewport, after: MapViewport): ViewTransform {
  const middle = { x: (before.width / 2 - view.panX) / view.scale, y: (before.height / 2 - view.panY) / view.scale };
  return focusViewOn(middle, Math.max(view.scale, after.minScale), after);
}

/**
 * A view with all `places` (the first one matters most) at least `margin` map
 * units from the edge. It never zooms in, nor out below `smallestScale`: when
 * they do not fit even then, the first point goes to the middle.
 */
export function viewShowing(
  places: readonly MapPoint[],
  view: ViewTransform,
  viewport: MapViewport,
  margin: number,
  smallestScale: number,
): ViewTransform {
  const [start] = places;
  if (!start) {
    return view;
  }
  // The copy of the first one that is closest to the middle of the screen, and the others where they are closest to it.
  const { mapWidth } = viewport;
  const first = { ...start, x: nearestCopy(start.x, (viewport.width / 2 - view.panX) / view.scale, mapWidth) };
  const points = places.map((place) => ({ ...place, x: nearestCopy(place.x, first.x, mapWidth) }));
  const isInside = ({ x, y }: MapPoint): boolean => {
    const left = x * view.scale + view.panX;
    const top = y * view.scale + view.panY;
    return left >= margin && left <= viewport.width - margin && top >= margin && top <= viewport.height - margin;
  };
  if (points.every(isInside)) {
    return view;
  }
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fitting = Math.min(
    (viewport.width - 2 * margin) / Math.max(1, right - left),
    (viewport.height - 2 * margin) / Math.max(1, bottom - top),
  );
  const scale = Math.min(view.scale, Math.max(fitting, smallestScale));
  const center = fitting >= smallestScale ? { x: (left + right) / 2, y: (top + bottom) / 2 } : first;
  return focusViewOn(center, scale, viewport);
}

/** The eased in-between view at `progress` (0..1) of a camera flight. */
export function interpolateView(from: ViewTransform, to: ViewTransform, progress: number): ViewTransform {
  const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  const mix = (a: number, b: number): number => a + (b - a) * eased;
  return { scale: mix(from.scale, to.scale), panX: mix(from.panX, to.panX), panY: mix(from.panY, to.panY) };
}

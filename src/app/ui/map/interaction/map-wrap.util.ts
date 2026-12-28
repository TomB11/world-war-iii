import { MapViewport, ViewTransform } from '../../../interfaces/map-types';
import { RegionPoint } from '../../../models/region.model';
import { SEAM_REACH, SEAM_SHORTCUT } from './map-wrap.constants';

/** The map repeats endlessly to the left and right; everything that follows from that is worked out here. */

/** `value` moved by whole periods into 0..period. */
export function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/** The repetition of `x` that lies nearest to `around`. */
export function nearestCopy(x: number, around: number, period: number): number {
  return x + Math.round((around - x) / period) * period;
}

/** Where a line from `from` to `to` ends: beyond the edge of the map when it is shorter that way. */
export function acrossSeam<Point extends { readonly x: number }>(from: Point, to: Point, period: number): Point {
  const shift = Math.abs(to.x - from.x) > period * SEAM_SHORTCUT ? Math.sign(from.x - to.x) * period : 0;
  return shift === 0 ? to : { ...to, x: to.x + shift };
}

/** A place on the map as seen from each copy that can reach it: near the cut, things of the copy next door stick out. */
export function pointInCopies(point: RegionPoint): readonly RegionPoint[] {
  if (point.x < SEAM_REACH) {
    return [point, { ...point, x: point.x + 1 }];
  }
  return point.x > 1 - SEAM_REACH ? [point, { ...point, x: point.x - 1 }] : [point];
}

/** `view`, moved by whole maps to look at the same as before from as close to `from` as possible. */
export function nearestView(view: ViewTransform, from: ViewTransform, viewport: MapViewport): ViewTransform {
  const middleOf = ({ panX, scale }: ViewTransform): number => (viewport.width / 2 - panX) / scale;
  const middle = middleOf(view);
  const shift = nearestCopy(middle, middleOf(from), viewport.mapWidth) - middle;
  return shift === 0 ? view : { ...view, panX: view.panX - shift * view.scale };
}

/** The pans of all copies of the map that come within `margin` of the screen, from left to right. */
export function copyPans({ panX, scale }: ViewTransform, viewWidth: number, mapWidth: number, margin = 0): readonly number[] {
  const width = mapWidth * scale;
  const first = Math.floor((-margin - panX) / width);
  const last = Math.ceil((viewWidth + margin - panX) / width) - 1;
  return Array.from({ length: last - first + 1 }, (_, index) => panX + (first + index) * width);
}

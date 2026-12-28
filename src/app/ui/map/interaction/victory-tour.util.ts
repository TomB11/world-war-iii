import { clamp } from '../../../core/utils/math.util';
import { MapPoint, MapViewport, ViewTransform } from '../../../interfaces/map-types';
import { focusViewOn } from './focus-view.util';
import { wrap } from './map-wrap.util';
import { VICTORY_TOUR } from './victory-tour.constants';

/** Up to `count` cities spread far apart, starting with the first one given and always going on to the nearest. */
export function pickTourStops(cities: readonly MapPoint[], count: number): readonly MapPoint[] {
  const [first, ...others] = cities;
  if (!first) {
    return [];
  }
  const chosen = [first];
  while (chosen.length < Math.min(count, cities.length)) {
    const gap = (city: MapPoint): number => Math.min(...chosen.map((other) => distance(city, other)));
    chosen.push(others.reduce((best, city) => (gap(city) > gap(best) ? city : best)));
  }
  const route = [first];
  let waiting = chosen.slice(1);
  let last = first;
  while (waiting.length > 0) {
    const from = last;
    const next = waiting.reduce((best, city) => (distance(city, from) < distance(best, from) ? city : best));
    route.push(next);
    waiting = waiting.filter((city) => city !== next);
    last = next;
  }
  return route;
}

/** The camera `elapsed` ms into the tour, which ends with the whole map in view; null once it is over. */
export function tourViewAt(
  start: ViewTransform,
  stops: readonly MapPoint[],
  elapsed: number,
  viewport: MapViewport,
): ViewTransform | null {
  const middle = { x: viewport.width / 2, y: viewport.height / 2 };
  const shots = [
    { center: { x: wrap((middle.x - start.panX) / start.scale, viewport.mapWidth), y: (middle.y - start.panY) / start.scale }, scale: start.scale },
    ...stops.map((center) => ({ center, scale: VICTORY_TOUR.scale })),
    { center: { x: viewport.mapWidth / 2, y: viewport.mapHeight / 2 }, scale: viewport.minScale },
  ];
  const legMs = VICTORY_TOUR.flightMs + VICTORY_TOUR.stayMs;
  const leg = Math.floor(elapsed / legMs);
  const from = shots[leg];
  const to = shots[leg + 1];
  if (!from || !to) {
    return null;
  }
  const progress = clamp((elapsed - leg * legMs) / VICTORY_TOUR.flightMs, 0, 1);
  const eased = progress * progress * (3 - 2 * progress);
  const mix = (a: number, b: number): number => a + (b - a) * eased;
  const dip = 1 - VICTORY_TOUR.dip * Math.sin(progress * Math.PI);
  const scale = Math.max(viewport.minScale, mix(from.scale, to.scale) * dip);
  return focusViewOn({ x: mix(from.center.x, to.center.x), y: mix(from.center.y, to.center.y) }, scale, viewport);
}

function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

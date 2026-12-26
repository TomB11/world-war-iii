import { MapPoint } from '../../../../interfaces/map-types';

/** The route of a ship or a convoy as closely spaced points, with how far along the lane each of them is. */
export interface Lane {
  readonly points: readonly MapPoint[];
  readonly distances: readonly number[];
  readonly length: number;
}

const STEPS_PER_LEG = 14;

/** Rounds the corners of a lane (Catmull-Rom) and measures it. */
export function buildLane(waypoints: readonly (readonly [number, number])[]): Lane {
  const points: MapPoint[] = [];
  waypoints.slice(0, -1).forEach((from, index) => {
    const to = waypoints[index + 1] ?? from;
    const before = waypoints[index - 1] ?? from;
    const after = waypoints[index + 2] ?? to;
    for (let step = 0; step < STEPS_PER_LEG; step += 1) {
      const t = step / STEPS_PER_LEG;
      points.push({
        x: curve(before[0], from[0], to[0], after[0], t),
        y: curve(before[1], from[1], to[1], after[1], t),
      });
    }
  });
  const last = waypoints[waypoints.length - 1];
  if (last) {
    points.push({ x: last[0], y: last[1] });
  }
  let length = 0;
  const distances = points.map((point, index) => {
    const previous = points[index - 1] ?? point;
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    return length;
  });
  return { points, distances, length };
}

/** The point this far along the lane; stays at the ends beyond them. */
export function pointOnLane(lane: Lane, distance: number): MapPoint {
  const next = lane.distances.findIndex((reached) => reached >= distance);
  const to = lane.points[next === -1 ? lane.points.length - 1 : next] ?? { x: 0, y: 0 };
  const from = lane.points[next - 1];
  if (!from) {
    return to;
  }
  const start = lane.distances[next - 1] ?? 0;
  const span = (lane.distances[next] ?? start) - start;
  const share = span > 0 ? (distance - start) / span : 0;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

function curve(before: number, from: number, to: number, after: number, t: number): number {
  return (
    0.5 *
    (2 * from +
      (to - before) * t +
      (2 * before - 5 * from + 4 * to - after) * t * t +
      (3 * from - before - 3 * to + after) * t * t * t)
  );
}

import { MapPoint } from '../../../../interfaces/map-types';
import { FigurePose } from '../../../../interfaces/unit-figure';

/** A closed route with how far along it each point is. */
export interface PatrolTrack {
  readonly points: readonly MapPoint[];
  readonly distances: readonly number[];
  readonly length: number;
}

/** Cells of a region, row by row; `inside` tells which belong to it. */
export interface CellGrid {
  readonly columns: number;
  readonly rows: number;
  readonly inside: readonly boolean[];
}

/** The eight neighbors of a cell, clockwise from the right. */
const AROUND: readonly (readonly [number, number])[] = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];
const DIAGONAL = Math.SQRT2;
const SMOOTHING_PASSES = 6;

/** How far every cell is from the nearest cell outside, in cells; everything beyond the grid counts as outside. */
export function depthsOf({ columns, rows, inside }: CellGrid): readonly number[] {
  const depths = inside.map((isInside) => (isInside ? Infinity : 0));
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= columns || y >= rows ? 0 : (depths[y * columns + x] ?? 0);
  const relax = (x: number, y: number, back: number): void => {
    const index = y * columns + x;
    depths[index] = Math.min(
      depths[index] ?? 0,
      at(x + back, y) + 1,
      at(x, y + back) + 1,
      at(x + back, y + back) + DIAGONAL,
      at(x - back, y + back) + DIAGONAL,
    );
  };
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      relax(x, y, -1);
    }
  }
  for (let y = rows - 1; y >= 0; y -= 1) {
    for (let x = columns - 1; x >= 0; x -= 1) {
      relax(x, y, 1);
    }
  }
  return depths;
}

/** The connected piece of land the flag stands on or, when that one is tiny, the largest one. */
export function mainPiece(grid: CellGrid, flag: MapPoint): CellGrid {
  const { columns, inside } = grid;
  const seen = new Set<number>();
  const pieces: { cells: Set<number>; reach: number }[] = [];
  inside.forEach((isInside, start) => {
    if (!isInside || seen.has(start)) {
      return;
    }
    const cells = new Set([start]);
    let reach = Infinity;
    // A Set also yields what is added while it is walked through.
    for (const cell of cells) {
      seen.add(cell);
      const x = cell % columns;
      const y = Math.floor(cell / columns);
      reach = Math.min(reach, Math.hypot(x - flag.x, y - flag.y));
      for (const [dx, dy] of AROUND) {
        const next = (y + dy) * columns + x + dx;
        if (x + dx >= 0 && x + dx < columns && inside[next]) {
          cells.add(next);
        }
      }
    }
    pieces.push({ cells, reach });
  });
  const largest = Math.max(0, ...pieces.map(({ cells }) => cells.size));
  const best = pieces.filter(({ cells }) => cells.size >= largest * 0.3).sort((a, b) => a.reach - b.reach)[0];
  return { ...grid, inside: inside.map((_, cell) => best?.cells.has(cell) ?? false) };
}

/** Walks once around the outside edge of the first piece found, keeping to its cells. */
export function traceEdge({ columns, rows, inside }: CellGrid): readonly MapPoint[] {
  const isInside = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < columns && y < rows && (inside[y * columns + x] ?? false);
  const first = inside.indexOf(true);
  if (first === -1) {
    return [];
  }
  const start = { x: first % columns, y: Math.floor(first / columns) };
  const points: MapPoint[] = [start];
  let { x, y } = start;
  let facing = 0;
  let firstStep = -1;
  for (let guard = 0; guard < columns * rows * 4; guard += 1) {
    // Hugs the edge: looks left first, then further and further to the right.
    const step = [5, 6, 7, 0, 1, 2, 3, 4]
      .map((turn) => (facing + turn) % 8)
      .find((direction) => {
        const [dx, dy] = AROUND[direction] ?? [0, 0];
        return isInside(x + dx, y + dy);
      });
    if (step === undefined || (x === start.x && y === start.y && step === firstStep)) {
      break;
    }
    firstStep = firstStep === -1 ? step : firstStep;
    const [dx, dy] = AROUND[step] ?? [0, 0];
    x += dx;
    y += dy;
    facing = step;
    points.push({ x, y });
  }
  return points.length > 1 ? points.slice(0, -1) : points;
}

/** Rounds the corners of a closed route and measures it. */
export function buildTrack(route: readonly MapPoint[]): PatrolTrack {
  let points = route;
  for (let pass = 0; pass < SMOOTHING_PASSES; pass += 1) {
    points = points.map((point, index) => {
      const before = points[(index + points.length - 1) % points.length] ?? point;
      const after = points[(index + 1) % points.length] ?? point;
      return { x: (before.x + point.x * 2 + after.x) / 4, y: (before.y + point.y * 2 + after.y) / 4 };
    });
  }
  const start = points[0];
  const closed = start ? [...points, start] : [];
  let length = 0;
  const distances = closed.map((point, index) => {
    const previous = closed[index - 1] ?? point;
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    return length;
  });
  return { points: closed, distances, length };
}

export function ellipseTrack(center: MapPoint, radiusX: number, radiusY: number): PatrolTrack {
  const steps = 36;
  return buildTrack(
    Array.from({ length: steps }, (_, step) => {
      const angle = (step / steps) * Math.PI * 2;
      return { x: center.x + Math.cos(angle) * radiusX, y: center.y + Math.sin(angle) * radiusY };
    }),
  );
}

/** Where someone this far along the track is; the track goes round and round, backwards too. */
export function poseOnTrack(track: PatrolTrack, distance: number, backwards = false): FigurePose {
  const along = wrap(backwards ? -distance : distance, track.length);
  const here = pointAt(track, along);
  // Looking a little ahead turns the figure gently through corners.
  const ahead = pointAt(track, wrap(along + 0.8, track.length));
  const behind = pointAt(track, wrap(along - 0.8, track.length));
  const sign = backwards ? -1 : 1;
  return { ...here, heading: Math.atan2((ahead.y - behind.y) * sign, (ahead.x - behind.x) * sign) };
}

function wrap(distance: number, length: number): number {
  return length > 0 ? ((distance % length) + length) % length : 0;
}

function pointAt({ points, distances }: PatrolTrack, distance: number): MapPoint {
  let low = 0;
  let high = points.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((distances[middle] ?? 0) < distance) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  const to = points[low] ?? { x: 0, y: 0 };
  const from = points[low - 1] ?? to;
  const start = distances[low - 1] ?? 0;
  const span = (distances[low] ?? start) - start;
  const share = span > 0 ? (distance - start) / span : 0;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

import { MapPoint } from '../../../../interfaces/map-types';
import { clamp } from '../../../../core/utils/math.util';
import { RegionShape } from '../ambience/region-shapes';
import { FLIGHT_RADIUS, PATROL_CELL, PATROL_DEPTHS, SHIP_CIRCLES } from './figure.constants';
import { CellGrid, PatrolTrack, buildTrack, depthsOf, ellipseTrack, mainPiece, traceEdge } from './patrol-track.util';

/** The routes units take while they stay at one location. */
export interface PatrolArea {
  /** Marching tracks on land, or shipping circles at sea. */
  readonly surface: readonly PatrolTrack[];
  readonly air: PatrolTrack;
}

/** Tracks that keep to the region's own land; `unitsPerPixel` is the size of the shape picture's pixels on the map. */
export function regionPatrolArea(shape: RegionShape, unitsPerPixel: MapPoint, flag: MapPoint): PatrolArea | null {
  const left = shape.x * unitsPerPixel.x;
  const top = shape.y * unitsPerPixel.y;
  const width = shape.width * unitsPerPixel.x;
  const height = shape.height * unitsPerPixel.y;
  const grid = readCells(shape.mask, Math.ceil(width / PATROL_CELL), Math.ceil(height / PATROL_CELL));
  if (!grid) {
    return null;
  }
  const toMap = ({ x, y }: MapPoint): MapPoint => ({
    x: left + ((x + 0.5) / grid.columns) * width,
    y: top + ((y + 0.5) / grid.rows) * height,
  });
  const flagCell = { x: ((flag.x - left) / width) * grid.columns, y: ((flag.y - top) / height) * grid.rows };
  const land = mainPiece(grid, flagCell);
  const depths = depthsOf(land);
  const deepest = depths.reduce((most, depth) => Math.max(most, depth), 0);
  if (deepest === 0) {
    return null;
  }
  const surface = PATROL_DEPTHS.map((share) => {
    const inner = mainPiece({ ...land, inside: depths.map((depth) => depth >= Math.max(1, deepest * share)) }, flagCell);
    return buildTrack(traceEdge(inner).map(toMap));
  });
  const cells = land.inside.flatMap((isInside, cell) =>
    isInside ? [toMap({ x: cell % grid.columns, y: Math.floor(cell / grid.columns) })] : [],
  );
  const xs = cells.map(({ x }) => x);
  const ys = cells.map(({ y }) => y);
  const middle = { x: average(xs), y: average(ys) };
  // The spread of the land; for an even area this circle takes up about half of it.
  const reach = (values: readonly number[], center: number): number =>
    clamp(Math.sqrt(average(values.map((value) => (value - center) ** 2))) * 1.35, FLIGHT_RADIUS.min, FLIGHT_RADIUS.max);
  return { surface, air: ellipseTrack(middle, reach(xs, middle.x), reach(ys, middle.y) * 0.8) };
}

/** Circles around the sea zone's marker that never touch land; null while it is not known where the sea is. */
export function seaPatrolArea(center: MapPoint, isWater: (point: MapPoint) => boolean | null): PatrolArea | null {
  if (isWater(center) === null) {
    return null;
  }
  const circles = SHIP_CIRCLES.map((radius) => ellipseTrack(center, radius, radius * 0.7)).filter((track) =>
    track.points.every((point) => isWater(point) === true),
  );
  return { surface: circles.slice(0, PATROL_DEPTHS.length), air: ellipseTrack(center, 22, 14) };
}

function readCells(mask: HTMLCanvasElement, columns: number, rows: number): CellGrid | null {
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return null;
  }
  context.drawImage(mask, 0, 0, columns, rows);
  const { data } = context.getImageData(0, 0, columns, rows);
  return { columns, rows, inside: Array.from({ length: columns * rows }, (_, cell) => (data[cell * 4 + 3] ?? 0) > 127) };
}

function average(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

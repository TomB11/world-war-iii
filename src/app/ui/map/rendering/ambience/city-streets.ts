import { MapPoint } from '../../../../interfaces/map-types';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { CITY_COLORS, CITY_RADIUS, CITY_SPRITE, CITY_WINDOWS, STREET_STEPS } from './land-life.constants';

type PointTest = (point: MapPoint) => boolean;

interface Street {
  readonly points: readonly MapPoint[];
  readonly width: number;
  readonly alpha: number;
}

/** The layout of one city, in shares of its radius around its middle. */
interface CityPlan {
  readonly isInside: PointTest;
  readonly outline: readonly MapPoint[];
  readonly streets: readonly Street[];
}

/**
 * A city seen from above at night, painted once: a grid of streets with a few
 * bright avenues, lit windows crowding the middle, and a soft light along the
 * city's edge. Whatever would reach into the sea is left out, which draws the
 * waterfront.
 */
export function drawCityStreets(center: MapPoint, seed: number, isLand: PointTest): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const { width, height, pixelsPerUnit } = CITY_SPRITE;
  canvas.width = width * pixelsPerUnit;
  canvas.height = height * pixelsPerUnit;
  const context = canvas.getContext('2d');
  if (!context) {
    return canvas;
  }
  context.scale(pixelsPerUnit, pixelsPerUnit);
  context.translate(width / 2, height / 2);
  context.globalCompositeOperation = 'lighter';
  context.lineCap = 'round';
  context.lineJoin = 'round';

  const onMap = (point: MapPoint): MapPoint => ({ x: point.x * CITY_RADIUS.x, y: point.y * CITY_RADIUS.y });
  const isDry: PointTest = (point) => isLand({ x: center.x + onMap(point).x, y: center.y + onMap(point).y });
  const plan = planCity(seed);
  const stroke = (street: Street, color: string, isAllowed: PointTest): void => {
    context.strokeStyle = color;
    context.globalAlpha = street.alpha;
    context.lineWidth = street.width;
    context.stroke(pathWhere(street.points, isAllowed, onMap));
  };

  for (const { width: lineWidth, alpha } of [{ width: 2.6, alpha: 0.1 }, { width: 1.1, alpha: 0.22 }, { width: 0.28, alpha: 0.6 }]) {
    stroke({ points: plan.outline, width: lineWidth, alpha }, CITY_COLORS.glow, isDry);
  }
  for (const street of plan.streets) {
    const isAllowed: PointTest = (point) => plan.isInside(point) && isDry(point);
    stroke({ ...street, width: street.width * 5, alpha: street.alpha * 0.16 }, CITY_COLORS.glow, isAllowed);
    stroke(street, CITY_COLORS.street, isAllowed);
  }
  for (let index = 0; index < CITY_WINDOWS; index += 1) {
    const angle = randomUnit(seed + index * 4 + 200) * Math.PI * 2;
    const reach = randomUnit(seed + index * 4 + 201) ** 0.8;
    const point = { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    if (plan.isInside(point) && isDry(point)) {
      const { x, y } = onMap(point);
      const size = 0.2 + 0.28 * randomUnit(seed + index * 4 + 202);
      context.globalAlpha = 0.45 + 0.55 * (1 - reach);
      context.fillStyle = CITY_COLORS.lights[index % CITY_COLORS.lights.length] ?? CITY_COLORS.street;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }
  return canvas;
}

function planCity(seed: number): CityPlan {
  /** The city's edge in this direction, uneven so no two cities look alike. */
  const edge = (angle: number): number =>
    0.8 +
    0.1 * Math.sin(angle * 2 + randomUnit(seed) * 6) +
    0.07 * Math.sin(angle * 3 + randomUnit(seed + 1) * 6) +
    0.03 * Math.sin(angle * 7 + randomUnit(seed + 2) * 6);
  const turn = randomUnit(seed + 3) * Math.PI;
  const rows = 5;
  const streets = [turn, turn + Math.PI / 2].flatMap((direction, side) =>
    Array.from({ length: rows * 2 + 1 }, (_, index): Street => {
      const lineSeed = seed + 20 + side * 40 + index;
      const offset = (index - rows + (randomUnit(lineSeed) - 0.5) * 0.6) / (rows + 1);
      const isAvenue = index === rows || index === 2 + side * 5;
      // Lesser streets do not all cross the whole city.
      const from = isAvenue ? -1 : -1 + randomUnit(lineSeed + 100) * 0.7;
      const to = isAvenue ? 1 : 1 - randomUnit(lineSeed + 130) * 0.7;
      const bend = (randomUnit(lineSeed + 160) - 0.5) * 0.16;
      return {
        points: Array.from({ length: STREET_STEPS + 1 }, (_, step) => {
          const along = from + ((to - from) * step) / STREET_STEPS;
          const across = offset + bend * Math.sin(along * 3);
          return {
            x: Math.cos(direction) * along - Math.sin(direction) * across,
            y: Math.sin(direction) * along + Math.cos(direction) * across,
          };
        }),
        width: isAvenue ? 0.24 : 0.13,
        alpha: isAvenue ? 0.8 : 0.34,
      };
    }),
  );
  return {
    isInside: (point) => Math.hypot(point.x, point.y) <= edge(Math.atan2(point.y, point.x)),
    outline: Array.from({ length: 121 }, (_, index) => {
      const angle = (index / 120) * Math.PI * 2;
      return { x: Math.cos(angle) * edge(angle), y: Math.sin(angle) * edge(angle) };
    }),
    streets,
  };
}

/** The parts of a line where its points pass the test. */
function pathWhere(points: readonly MapPoint[], isAllowed: PointTest, onMap: (point: MapPoint) => MapPoint): Path2D {
  const path = new Path2D();
  let drawing = false;
  for (const point of points) {
    const { x, y } = onMap(point);
    if (!isAllowed(point)) {
      drawing = false;
    } else if (drawing) {
      path.lineTo(x, y);
    } else {
      path.moveTo(x, y);
      drawing = true;
    }
  }
  return path;
}

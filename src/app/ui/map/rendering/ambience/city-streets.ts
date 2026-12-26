import { MapPoint } from '../../../../interfaces/map-types';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { CITY_COLORS, CITY_DAY, CITY_RADIUS, CITY_SPRITE, CITY_WINDOWS, STREET_STEPS } from './land-life.constants';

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
  const { canvas, context } = createCityCanvas();
  if (!context) {
    return canvas;
  }
  context.globalCompositeOperation = 'lighter';

  const isDry: PointTest = (point) => isLand({ x: center.x + onMap(point).x, y: center.y + onMap(point).y });
  const plan = planCity(seed);
  const stroke = (street: Street, color: string, isAllowed: PointTest): void => {
    context.strokeStyle = color;
    context.globalAlpha = street.alpha;
    context.lineWidth = street.width;
    context.stroke(pathWhere(street.points, isAllowed));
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

/** The same city in daylight: built-up ground, pale streets, and houses along them that grow taller towards the middle. */
export function drawCityByDay(center: MapPoint, seed: number, isLand: PointTest): HTMLCanvasElement {
  const { canvas, context } = createCityCanvas();
  if (!context) {
    return canvas;
  }
  const isDry: PointTest = (point) => isLand({ x: center.x + onMap(point).x, y: center.y + onMap(point).y });
  const plan = planCity(seed);
  const isAllowed: PointTest = (point) => plan.isInside(point) && isDry(point);
  context.fillStyle = CITY_DAY.ground;
  context.globalAlpha = CITY_DAY.groundAlpha;
  fillWhere(context, isAllowed);
  context.strokeStyle = CITY_DAY.street;
  for (const street of plan.streets) {
    context.globalAlpha = street.alpha;
    context.lineWidth = street.width * CITY_DAY.streetWidth;
    context.stroke(pathWhere(street.points, isAllowed));
  }
  context.globalAlpha = 1;
  for (const house of placeHouses(plan, seed, isAllowed)) {
    drawHouse(context, house);
  }
  return canvas;
}

interface House extends MapPoint {
  readonly size: number;
  readonly height: number;
  readonly look: number;
}

/** Houses on both sides of every street, none on top of another; the ones in front come last. */
function placeHouses(plan: CityPlan, seed: number, isAllowed: PointTest): readonly House[] {
  const houses: House[] = [];
  plan.streets.forEach((street, line) => {
    street.points.forEach((point, step) => {
      const next = street.points[step + 1];
      if (!next) {
        return;
      }
      const from = onMap(point);
      const to = onMap(next);
      const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      for (const side of [-1, 1]) {
        const houseSeed = seed + line * 211 + step * 2 + side;
        const away = (side * CITY_DAY.houseGap * (0.85 + 0.3 * randomUnit(houseSeed))) / length;
        const x = from.x - (to.y - from.y) * away;
        const y = from.y + (to.x - from.x) * away;
        const spot = { x: x / CITY_RADIUS.x, y: y / CITY_RADIUS.y };
        if (!isAllowed(spot) || houses.some((other) => Math.hypot(other.x - x, (other.y - y) * 1.25) < CITY_DAY.houseGap)) {
          continue;
        }
        const size = CITY_DAY.house.from + (CITY_DAY.house.to - CITY_DAY.house.from) * randomUnit(houseSeed + 900);
        const isTower = randomUnit(houseSeed + 1300) < 0.5 - Math.hypot(spot.x, spot.y) * 0.8;
        const height = 0.45 + (isTower ? CITY_DAY.towers * (0.35 + 0.65 * randomUnit(houseSeed + 1700)) : 0.25 * randomUnit(houseSeed + 1700));
        houses.push({ x, y, size, height, look: Math.floor(randomUnit(houseSeed + 2100) * 16) });
      }
    });
  });
  return houses.sort((a, b) => a.y - b.y);
}

/** Seen from the front and above: the wall, the roof over it, and a shadow to the right. */
function drawHouse(context: CanvasRenderingContext2D, { x, y, size, height, look }: House): void {
  const left = x - size / 2;
  const depth = size * 0.55;
  context.fillStyle = CITY_DAY.shadow;
  context.beginPath();
  context.moveTo(left + size, y);
  context.lineTo(left + size + height * 0.7, y - depth * 0.6);
  context.lineTo(left + size + height * 0.7, y - depth * 1.3);
  context.lineTo(left + size, y - depth);
  context.fill();
  context.fillStyle = CITY_DAY.walls[look % CITY_DAY.walls.length] ?? CITY_DAY.ground;
  context.fillRect(left, y - height, size, height);
  context.fillStyle = CITY_DAY.roofs[(look >> 2) % CITY_DAY.roofs.length] ?? CITY_DAY.ground;
  context.fillRect(left, y - height - depth, size, depth);
  context.fillStyle = CITY_DAY.windows;
  for (let floor = 0.2; floor < height - 0.15; floor += 0.38) {
    context.fillRect(left + size * 0.18, y - floor - 0.16, size * 0.22, 0.16);
    context.fillRect(left + size * 0.6, y - floor - 0.16, size * 0.22, 0.16);
  }
}

function createCityCanvas(): { readonly canvas: HTMLCanvasElement; readonly context: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  const { width, height, pixelsPerUnit } = CITY_SPRITE;
  canvas.width = width * pixelsPerUnit;
  canvas.height = height * pixelsPerUnit;
  const context = canvas.getContext('2d');
  context?.scale(pixelsPerUnit, pixelsPerUnit);
  context?.translate(width / 2, height / 2);
  if (context) {
    context.lineCap = 'round';
    context.lineJoin = 'round';
  }
  return { canvas, context };
}

function onMap(point: MapPoint): MapPoint {
  return { x: point.x * CITY_RADIUS.x, y: point.y * CITY_RADIUS.y };
}

/** Fills the parts of the city whose points pass the test. */
function fillWhere(context: CanvasRenderingContext2D, isAllowed: PointTest): void {
  const cell = 0.4;
  const { x: reachX, y: reachY } = CITY_RADIUS;
  context.beginPath();
  for (let y = -reachY; y < reachY; y += cell) {
    for (let x = -reachX; x < reachX; x += cell) {
      if (isAllowed({ x: x / reachX, y: y / reachY })) {
        context.rect(x, y, cell, cell);
      }
    }
  }
  context.fill();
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
function pathWhere(points: readonly MapPoint[], isAllowed: PointTest): Path2D {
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

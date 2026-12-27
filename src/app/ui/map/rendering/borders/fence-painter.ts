import { MapPoint } from '../../../../interfaces/map-types';
import { BORDER_COLORS, WIRE } from './border.constants';

/** Barbed wire on posts with a coil of it at their feet, along a strip of bare ground. */
export function paintFence(context: CanvasRenderingContext2D, points: readonly MapPoint[]): void {
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  strokeLine(context, points, 0, WIRE.groundWidth, BORDER_COLORS.trench);
  strokeLine(context, points, 0, WIRE.groundWidth * 0.6, BORDER_COLORS.ground);

  const coil = coilAlong(points);
  strokeLine(context, coil, 0, 0.75, BORDER_COLORS.outline);
  strokeLine(context, coil, 0, 0.32, BORDER_COLORS.coil);

  const posts = everyStep(points, WIRE.postGap);
  for (const [width, color] of [
    [1.5, BORDER_COLORS.outline],
    [0.8, BORDER_COLORS.post],
  ] as const) {
    context.beginPath();
    for (const { x, y } of posts) {
      context.moveTo(x, y + 0.6);
      context.lineTo(x, y - WIRE.postHeight);
    }
    context.lineWidth = width;
    context.strokeStyle = color;
    context.stroke();
  }

  const barbs = everyStep(points, WIRE.barbGap);
  for (const height of WIRE.strands) {
    strokeLine(context, points, height, 0.7, BORDER_COLORS.outline);
    strokeLine(context, points, height, 0.32, BORDER_COLORS.wire);
    context.beginPath();
    for (const { x, y } of barbs) {
      context.moveTo(x - 0.45, y - height - 0.55);
      context.lineTo(x + 0.45, y - height + 0.55);
      context.moveTo(x + 0.45, y - height - 0.55);
      context.lineTo(x - 0.45, y - height + 0.55);
    }
    context.stroke();
  }
  context.restore();
}

function strokeLine(context: CanvasRenderingContext2D, points: readonly MapPoint[], height: number, width: number, color: string): void {
  context.beginPath();
  for (const { x, y } of points) {
    context.lineTo(x, y - height);
  }
  context.lineWidth = width;
  context.strokeStyle = color;
  context.stroke();
}

function coilAlong(points: readonly MapPoint[]): readonly MapPoint[] {
  return everyStep(points, WIRE.coilStep).map(({ x, y }, index) => {
    const angle = ((index * WIRE.coilStep) / WIRE.coilLoop) * Math.PI * 2;
    return { x: x + Math.cos(angle) * WIRE.coilRadius * 0.7, y: y - WIRE.coilRadius * 0.6 + Math.sin(angle) * WIRE.coilRadius };
  });
}

/** Points this far apart along the line, the first at its start. */
function everyStep(points: readonly MapPoint[], step: number): readonly MapPoint[] {
  const found: MapPoint[] = [];
  let untilNext = 0;
  points.forEach((to, index) => {
    const from = points[index - 1] ?? to;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    while (untilNext <= length && length > 0) {
      const share = untilNext / length;
      found.push({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
      untilNext += step;
    }
    untilNext -= length;
  });
  return found;
}

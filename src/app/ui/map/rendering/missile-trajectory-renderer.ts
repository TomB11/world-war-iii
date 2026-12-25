import { RegionPoint } from '../../../models/region.model';
import { missileArcControl, missileArcPoint } from './missile-arc.util';
import { MISSILE_COLOR, MISSILE_OUTLINE_COLOR, MISSILE_PREVIEW_LOOP_MS } from './missile-trajectory.constants';

/**
 * A declared missile strike (PROJECT_RULES.md section 15): a high arc from the
 * launcher to its target, so it never reads as the straight arrow of a ground
 * attack. Dashes flow and a warhead keeps flying towards a crosshair on the
 * target. Points are in world pixels.
 */
export function drawMissileTrajectory(
  context: CanvasRenderingContext2D,
  from: RegionPoint,
  to: RegionPoint,
  scale: number,
  now: number,
  lane = 0,
): void {
  const control = missileArcControl(from, to, lane);
  const strokeArc = (width: number, color: string): void => {
    context.lineWidth = width / scale;
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.quadraticCurveTo(control.x, control.y, to.x, to.y);
    context.stroke();
  };

  context.save();
  context.lineCap = 'round';
  context.lineJoin = 'round';
  strokeArc(7, MISSILE_OUTLINE_COLOR);
  const dash = 10 / scale;
  const gap = 8 / scale;
  context.setLineDash([dash, gap]);
  context.lineDashOffset = -((now / 18) % (dash + gap));
  strokeArc(3.5, MISSILE_COLOR);
  context.setLineDash([]);

  context.beginPath();
  context.arc(from.x, from.y, 6 / scale, 0, Math.PI * 2);
  context.fillStyle = MISSILE_COLOR;
  context.fill();
  context.lineWidth = 2 / scale;
  context.strokeStyle = '#ffffff';
  context.stroke();

  drawCrosshair(context, to, scale, now);
  // The curve's end tangent runs from its control point to the target.
  drawArrowhead(context, to, Math.atan2(to.y - control.y, to.x - control.x), 20 / scale, scale);

  const progress = (now % MISSILE_PREVIEW_LOOP_MS) / MISSILE_PREVIEW_LOOP_MS;
  const nose = missileArcPoint(from, to, progress, lane);
  const behind = missileArcPoint(from, to, progress - 0.01, lane);
  drawArrowhead(context, nose, Math.atan2(nose.y - behind.y, nose.x - behind.x), 15 / scale, scale, '#ffffff');
  context.restore();
}

function drawCrosshair(context: CanvasRenderingContext2D, at: RegionPoint, scale: number, now: number): void {
  const radius = (17 + 2 * Math.sin(now / 220)) / scale;
  const trace = (): void => {
    context.beginPath();
    context.arc(at.x, at.y, radius, 0, Math.PI * 2);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      context.moveTo(at.x + x * radius * 0.7, at.y + y * radius * 0.7);
      context.lineTo(at.x + x * radius * 1.35, at.y + y * radius * 1.35);
    }
    context.stroke();
  };
  context.lineWidth = 5 / scale;
  context.strokeStyle = MISSILE_OUTLINE_COLOR;
  trace();
  context.lineWidth = 2.5 / scale;
  context.strokeStyle = MISSILE_COLOR;
  trace();
}

function drawArrowhead(
  context: CanvasRenderingContext2D,
  tip: RegionPoint,
  angle: number,
  length: number,
  scale: number,
  color: string = MISSILE_COLOR,
): void {
  context.beginPath();
  context.moveTo(tip.x, tip.y);
  context.lineTo(tip.x - length * Math.cos(angle - Math.PI / 7), tip.y - length * Math.sin(angle - Math.PI / 7));
  context.lineTo(tip.x - length * 0.65 * Math.cos(angle), tip.y - length * 0.65 * Math.sin(angle));
  context.lineTo(tip.x - length * Math.cos(angle + Math.PI / 7), tip.y - length * Math.sin(angle + Math.PI / 7));
  context.closePath();
  context.fillStyle = color;
  context.fill();
  context.lineWidth = 1.5 / scale;
  context.strokeStyle = MISSILE_OUTLINE_COLOR;
  context.stroke();
}

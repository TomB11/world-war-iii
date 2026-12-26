import { randomUnit } from '../../../../core/utils/random-unit.util';
import { clamp } from '../../../../core/utils/math.util';
import {
  SHIP_ALPHA,
  SHIP_COLORS,
  SHIP_FADE_DISTANCE,
  SHIP_LANES,
  SHIP_LENGTH,
  SHIP_SPACING,
  SHIP_SPEED,
  SHIP_WAKE_LENGTH,
} from './ambience.constants';
import { Lane, buildLane, pointOnLane } from './lane.util';

const WAKE_STEPS = 10;

/** Small ships crossing the oceans with a wake behind them. Scenery only: paler and smaller than any unit icon. */
export class ShipRenderer {
  private readonly lanes = SHIP_LANES.map(buildLane);

  draw(context: CanvasRenderingContext2D, now: number): void {
    context.save();
    this.lanes.forEach((lane, laneIndex) => {
      const speed = SHIP_SPEED * (0.8 + 0.4 * randomUnit(laneIndex + 1));
      const count = Math.max(1, Math.round(lane.length / SHIP_SPACING));
      for (let index = 0; index < count; index += 1) {
        const start = (index / count + randomUnit(laneIndex + 40)) * lane.length;
        this.drawShip(context, lane, (start + (now / 1000) * speed) % lane.length);
      }
    });
    context.restore();
  }

  private drawShip(context: CanvasRenderingContext2D, lane: Lane, distance: number): void {
    const visible = clamp(Math.min(distance, lane.length - distance) / SHIP_FADE_DISTANCE, 0, 1) * SHIP_ALPHA;
    const bow = pointOnLane(lane, distance + SHIP_LENGTH / 2);
    const stern = pointOnLane(lane, distance - SHIP_LENGTH / 2);
    this.drawWake(context, lane, distance - SHIP_LENGTH * 0.35, visible);

    context.save();
    context.globalAlpha = visible;
    context.translate((bow.x + stern.x) / 2, (bow.y + stern.y) / 2);
    context.rotate(Math.atan2(bow.y - stern.y, bow.x - stern.x));
    this.drawHull(context);
    context.restore();
  }

  /** Two foam lines spreading from the ship and churned water between them, all following the lane behind it. */
  private drawWake(context: CanvasRenderingContext2D, lane: Lane, from: number, visible: number): void {
    context.strokeStyle = SHIP_COLORS.wake;
    for (let step = 0; step < WAKE_STEPS; step += 1) {
      const near = from - (step / WAKE_STEPS) * SHIP_WAKE_LENGTH;
      const far = from - ((step + 1) / WAKE_STEPS) * SHIP_WAKE_LENGTH;
      if (far < 0) {
        return;
      }
      const a = pointOnLane(lane, near);
      const b = pointOnLane(lane, far);
      const length = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const side = { x: -(a.y - b.y) / length, y: (a.x - b.x) / length };
      const fade = 1 - step / WAKE_STEPS;
      const nearSpread = 0.9 + Math.sqrt(step / WAKE_STEPS) * 3.2;
      const farSpread = 0.9 + Math.sqrt((step + 1) / WAKE_STEPS) * 3.2;
      context.globalAlpha = visible * fade * 0.42;
      context.lineWidth = 0.6;
      context.beginPath();
      for (const sign of [-1, 1]) {
        context.moveTo(a.x + side.x * nearSpread * sign, a.y + side.y * nearSpread * sign);
        context.lineTo(b.x + side.x * farSpread * sign, b.y + side.y * farSpread * sign);
      }
      context.stroke();
      context.globalAlpha = visible * fade * fade * 0.4;
      context.lineWidth = 2.2;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
  }

  /** Seen from above, bow to the right. */
  private drawHull(context: CanvasRenderingContext2D): void {
    const half = SHIP_LENGTH / 2;
    const beam = SHIP_LENGTH * 0.18;
    context.beginPath();
    context.moveTo(half, 0);
    context.quadraticCurveTo(half * 0.45, -beam, 0, -beam);
    context.lineTo(-half * 0.9, -beam * 0.8);
    context.lineTo(-half * 0.9, beam * 0.8);
    context.lineTo(0, beam);
    context.quadraticCurveTo(half * 0.45, beam, half, 0);
    context.closePath();
    context.fillStyle = SHIP_COLORS.hull;
    context.fill();
    context.strokeStyle = SHIP_COLORS.outline;
    context.lineWidth = 0.35;
    context.stroke();
    context.fillStyle = SHIP_COLORS.deck;
    context.fillRect(-half * 0.45, -beam * 0.55, half * 0.7, beam * 1.1);
    context.fillStyle = SHIP_COLORS.tower;
    context.fillRect(-half * 0.2, -beam * 0.35, half * 0.28, beam * 0.7);
    context.fillRect(half * 0.42, -beam * 0.22, half * 0.16, beam * 0.44);
  }
}

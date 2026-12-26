import { clamp } from '../../../../core/utils/math.util';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { createPuff } from './ambience-images';
import {
  CONVOY_COLORS,
  CONVOY_FADE_DISTANCE,
  CONVOY_GAP,
  CONVOY_ROADS,
  CONVOY_SPACING,
  CONVOY_SPEED,
  CONVOY_VEHICLE,
  CONVOY_VEHICLES,
} from './land-life.constants';
import { Lane, buildLane, pointOnLane } from './lane.util';

/** Short columns of trucks driving through the regions, headlights on and dust behind them. Scenery only. */
export class ConvoyRenderer {
  private readonly roads = CONVOY_ROADS.map((road, index) =>
    // Half of them drive the other way, so the map does not flow in one direction.
    buildLane(index % 2 === 0 ? road : [...road].reverse()),
  );
  private readonly headlight = createPuff(CONVOY_COLORS.headlight);
  private readonly dust = createPuff(CONVOY_COLORS.dust);

  draw(context: CanvasRenderingContext2D, now: number): void {
    context.save();
    this.roads.forEach((road, roadIndex) => {
      const speed = CONVOY_SPEED * (0.8 + 0.4 * randomUnit(roadIndex + 7));
      const count = Math.max(1, Math.round(road.length / CONVOY_SPACING));
      for (let index = 0; index < count; index += 1) {
        const start = (index / count + randomUnit(roadIndex + 90)) * road.length;
        const front = (start + (now / 1000) * speed) % road.length;
        for (let vehicle = CONVOY_VEHICLES - 1; vehicle >= 0; vehicle -= 1) {
          this.drawVehicle(context, road, front - vehicle * CONVOY_GAP, vehicle === 0);
        }
      }
    });
    context.restore();
  }

  private drawVehicle(context: CanvasRenderingContext2D, road: Lane, distance: number, leads: boolean): void {
    const visible = clamp(Math.min(distance, road.length - distance) / CONVOY_FADE_DISTANCE, 0, 1);
    if (visible <= 0) {
      return;
    }
    const { length, width } = CONVOY_VEHICLE;
    const nose = pointOnLane(road, distance + length / 2);
    const tail = pointOnLane(road, distance - length / 2);

    context.save();
    context.translate((nose.x + tail.x) / 2, (nose.y + tail.y) / 2);
    context.rotate(Math.atan2(nose.y - tail.y, nose.x - tail.x));
    context.globalAlpha = visible * 0.22;
    context.drawImage(this.dust, -length * 2.1, -width * 1.3, length * 2.2, width * 2.6);
    context.globalAlpha = visible;
    context.fillStyle = CONVOY_COLORS.outline;
    context.fillRect(-length / 2 - 0.25, -width / 2 - 0.25, length + 0.5, width + 0.5);
    context.fillStyle = CONVOY_COLORS.body;
    context.fillRect(-length / 2, -width / 2, length, width);
    context.fillStyle = CONVOY_COLORS.roof;
    context.fillRect(-length * 0.4, -width * 0.32, length * 0.55, width * 0.64);
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha = visible * (leads ? 0.9 : 0.4);
    const beam = leads ? 5 : 2.6;
    context.drawImage(this.headlight, length * 0.2, -beam * 0.4, beam, beam * 0.8);
    context.restore();
  }
}

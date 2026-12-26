import { randomUnit } from '../../../../core/utils/random-unit.util';
import { createPuff } from './ambience-images';
import { WEATHER_COLORS, WEATHER_ZONES, WeatherZone } from './land-life.constants';

/** Local weather that never changes: sand over the Sahara, snow in the north, mist over the rainforests. */
export class WeatherRenderer {
  private readonly dust = createPuff(WEATHER_COLORS.dust);
  private readonly mist = createPuff(WEATHER_COLORS.mist);

  draw(context: CanvasRenderingContext2D, now: number): void {
    context.save();
    WEATHER_ZONES.forEach((zone, index) => {
      const seed = index * 977 + 13;
      if (zone.kind === 'sand') {
        this.drawSand(context, zone, seed, now);
      } else if (zone.kind === 'snow') {
        this.drawSnow(context, zone, seed, now);
      } else {
        this.drawBanks(context, zone, seed, now, this.mist, zone.particles, 0.5, 15000);
      }
    });
    context.restore();
  }

  /** Grains streaking along with the wind, in gusts, over slowly rolling dust. */
  private drawSand(context: CanvasRenderingContext2D, zone: WeatherZone, seed: number, now: number): void {
    this.drawBanks(context, zone, seed, now, this.dust, 9, 0.75, 9000);
    const gust = 0.65 + 0.35 * Math.sin(now / 2300);
    context.strokeStyle = WEATHER_COLORS.sand;
    context.lineWidth = 0.9;
    for (let index = 0; index < zone.particles; index += 1) {
      const life = (now / (2600 + 1800 * randomUnit(seed + index)) + randomUnit(seed + index * 2)) % 1;
      const across = life * 2 - 1;
      const down = randomUnit(seed + index * 5) * 2 - 1 + Math.sin(life * 7 + index) * 0.07;
      const length = 4 + 5 * randomUnit(seed + index * 7);
      context.globalAlpha = edgeFade(across, down) * gust;
      const x = zone.x + across * zone.radiusX;
      // The desert slopes down to the east.
      const y = zone.y + down * zone.radiusY + across * 9;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - length, y - length * 0.12);
      context.stroke();
    }
  }

  private drawSnow(context: CanvasRenderingContext2D, zone: WeatherZone, seed: number, now: number): void {
    context.fillStyle = WEATHER_COLORS.snow;
    for (let index = 0; index < zone.particles; index += 1) {
      const life = (now / (6500 + 4500 * randomUnit(seed + index)) + randomUnit(seed + index * 2)) % 1;
      const down = life * 2 - 1;
      const across = randomUnit(seed + index * 5) * 2 - 1 + down * 0.18 + Math.sin(life * 9 + index) * 0.03;
      const size = 0.45 + 0.5 * randomUnit(seed + index * 7);
      context.globalAlpha = edgeFade(across, down) * 0.85;
      context.beginPath();
      context.arc(zone.x + across * zone.radiusX, zone.y + down * zone.radiusY, size, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Wide, soft banks drifting through the zone. */
  private drawBanks(
    context: CanvasRenderingContext2D,
    zone: WeatherZone,
    seed: number,
    now: number,
    puff: HTMLCanvasElement,
    count: number,
    alpha: number,
    lifeMs: number,
  ): void {
    for (let index = 0; index < count; index += 1) {
      const life = (now / (lifeMs * (0.8 + 0.4 * randomUnit(seed + index))) + index / count) % 1;
      const across = life * 1.6 - 0.8;
      const down = (randomUnit(seed + index * 3) * 2 - 1) * 0.55;
      const width = zone.radiusX * (0.55 + 0.35 * randomUnit(seed + index * 5));
      const height = zone.radiusY * 0.75;
      context.globalAlpha = Math.sin(life * Math.PI) * alpha;
      context.drawImage(
        puff,
        zone.x + across * zone.radiusX * 0.7 - width / 2,
        zone.y + down * zone.radiusY - height / 2,
        width,
        height,
      );
    }
  }
}

/** Fades particles out towards the edge of their oval zone; both coordinates run from -1 to 1. */
function edgeFade(across: number, down: number): number {
  return Math.max(0, Math.min(1, (1 - Math.hypot(across, down)) * 2.5));
}

import { randomUnit } from '../../../../core/utils/random-unit.util';
import { BattleAftermath, MapPoint } from '../../../../interfaces/map-types';
import {
  AFTERMATH_COLORS,
  FIRES_WHILE_BURNING,
  FIRES_WHILE_SMOLDERING,
  SMOKE_LIFE_MS,
  SMOKE_PUFFS,
  SMOKE_RISE,
  SMOKE_WIND,
} from './ambience.constants';
import { createPuff } from './ambience-images';
import { pickFireSpots } from './fire-spots.util';
import { WaterLookup } from './water-lookup';

/** Scorched ground, small fires and drifting smoke where a battle was fought recently. */
export class AftermathRenderer {
  private readonly smoke = createPuff(AFTERMATH_COLORS.smoke);
  private readonly paleSmoke = createPuff(AFTERMATH_COLORS.paleSmoke);
  private readonly scorch = createPuff(AFTERMATH_COLORS.scorch);
  private readonly glow = createPuff(AFTERMATH_COLORS.glow);
  private readonly flame = createPuff(AFTERMATH_COLORS.flame);

  constructor(private readonly water: WaterLookup) {}

  /** `center` is the battle's flag or sea zone marker, in map units. */
  draw(context: CanvasRenderingContext2D, aftermath: BattleAftermath, center: MapPoint, atSea: boolean, now: number): void {
    if (this.water.isWater(center) === null) {
      return;
    }
    const burning = aftermath.stage === 'burning';
    const count = burning ? FIRES_WHILE_BURNING : FIRES_WHILE_SMOLDERING;
    const spots = pickFireSpots(center, atSea, count, (point) => this.water.isWater(point) === true);
    context.save();
    spots.forEach((spot, index) => {
      const seed = center.x + index * 17;
      this.drawPuff(context, this.scorch, spot.x, spot.y + 1, 9, 5, burning ? 0.7 : 0.5);
      this.drawSmoke(context, spot, seed, burning, now);
      if (burning) {
        this.drawFire(context, spot, seed, now);
      }
    });
    context.restore();
  }

  private drawSmoke(context: CanvasRenderingContext2D, spot: MapPoint, seed: number, burning: boolean, now: number): void {
    for (let index = 0; index < SMOKE_PUFFS; index += 1) {
      const age = (now / SMOKE_LIFE_MS + index / SMOKE_PUFFS + randomUnit(seed)) % 1;
      const sway = Math.sin(age * 5 + index * 2.1 + seed) * 1.6;
      const size = 3 + age * 9;
      const alpha = Math.min(1, age * 7) * (1 - age) * (burning ? 0.95 : 0.55);
      this.drawPuff(
        context,
        burning && age < 0.55 ? this.smoke : this.paleSmoke,
        spot.x + sway + SMOKE_WIND * age * age,
        spot.y - 2 - SMOKE_RISE * (burning ? 1 : 0.65) * age,
        size,
        size,
        alpha,
      );
    }
  }

  private drawFire(context: CanvasRenderingContext2D, spot: MapPoint, seed: number, now: number): void {
    const flicker = 0.75 + 0.25 * Math.sin(now / 90 + seed) * Math.sin(now / 143 + seed * 2);
    context.globalCompositeOperation = 'lighter';
    this.drawPuff(context, this.glow, spot.x, spot.y - 1, 10, 7, 0.5 * flicker);
    for (let index = 0; index < 4; index += 1) {
      const age = (now / 620 + index / 4 + randomUnit(seed + index)) % 1;
      const x = spot.x + (randomUnit(seed + index * 3) - 0.5) * 6;
      this.drawPuff(context, index % 2 ? this.flame : this.glow, x, spot.y - age * 6, 2.4 * (1 - age * 0.7), 3.4 * (1 - age * 0.5), 1 - age);
    }
    context.globalCompositeOperation = 'source-over';
  }

  private drawPuff(
    context: CanvasRenderingContext2D,
    puff: HTMLCanvasElement,
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    alpha: number,
  ): void {
    context.globalAlpha = alpha;
    context.drawImage(puff, x - radiusX, y - radiusY, radiusX * 2, radiusY * 2);
  }
}

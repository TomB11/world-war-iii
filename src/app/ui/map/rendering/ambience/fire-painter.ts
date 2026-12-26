import { randomUnit } from '../../../../core/utils/random-unit.util';
import { MapPoint } from '../../../../interfaces/map-types';
import { AFTERMATH_COLORS, SMOKE_LIFE_MS, SMOKE_PUFFS, SMOKE_WIND } from './ambience.constants';
import { createPuff } from './ambience-images';
import { SmokeLook } from './fire.constants';

/** Scorched ground, flames and drifting smoke, for everything on the map that burns. */
export class FirePainter {
  private readonly smoke = createPuff(AFTERMATH_COLORS.smoke);
  private readonly paleSmoke = createPuff(AFTERMATH_COLORS.paleSmoke);
  private readonly scorch = createPuff(AFTERMATH_COLORS.scorch);
  private readonly glow = createPuff(AFTERMATH_COLORS.glow);
  private readonly flame = createPuff(AFTERMATH_COLORS.flame);

  drawScorch(context: CanvasRenderingContext2D, spot: MapPoint, alpha: number): void {
    drawPuff(context, this.scorch, spot.x, spot.y + 1, 9, 5, alpha);
  }

  drawSmoke(context: CanvasRenderingContext2D, spot: MapPoint, look: SmokeLook, seed: number, now: number): void {
    for (let index = 0; index < SMOKE_PUFFS; index += 1) {
      const age = (now / SMOKE_LIFE_MS + index / SMOKE_PUFFS + randomUnit(seed)) % 1;
      const sway = Math.sin(age * 5 + index * 2.1 + seed) * 1.6;
      const size = (3 + age * 9) * look.width;
      drawPuff(
        context,
        age < look.darkUntil ? this.smoke : this.paleSmoke,
        spot.x + sway + SMOKE_WIND * age * age,
        spot.y - 2 - look.rise * age,
        size,
        size,
        Math.min(1, age * 7) * (1 - age) * look.alpha,
      );
    }
  }

  /** `size` is 1 for a fire on a battlefield. */
  drawFire(context: CanvasRenderingContext2D, spot: MapPoint, size: number, seed: number, now: number): void {
    const flicker = 0.75 + 0.25 * Math.sin(now / 90 + seed) * Math.sin(now / 143 + seed * 2);
    context.globalCompositeOperation = 'lighter';
    drawPuff(context, this.glow, spot.x, spot.y - size, 10 * size, 7 * size, 0.5 * flicker);
    for (let index = 0; index < 4; index += 1) {
      const age = (now / 620 + index / 4 + randomUnit(seed + index)) % 1;
      const x = spot.x + (randomUnit(seed + index * 3) - 0.5) * 6 * size;
      const width = 2.4 * (1 - age * 0.7) * size;
      const height = 3.4 * (1 - age * 0.5) * size;
      drawPuff(context, index % 2 ? this.flame : this.glow, x, spot.y - age * 6 * size, width, height, 1 - age);
    }
    context.globalCompositeOperation = 'source-over';
  }
}

function drawPuff(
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

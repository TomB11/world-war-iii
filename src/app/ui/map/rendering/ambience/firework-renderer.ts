import { randomUnit } from '../../../../core/utils/random-unit.util';
import { Celebration, MapPoint } from '../../../../interfaces/map-types';
import { createPuff } from './ambience-images';
import { FIREWORK, FIREWORK_COLORS } from './firework.constants';

/** Rockets bursting above the victor's cities. */
export class FireworkRenderer {
  private readonly flash = createPuff('#ffffff');

  draw(context: CanvasRenderingContext2D, celebrations: readonly Celebration[], scale: number, now: number): void {
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';
    const zoom = scale ** -FIREWORK.zoomShrink;
    const rockets = celebrations.flatMap((celebration) => Array.from({ length: FIREWORK.rocketsPerCity }, () => celebration));
    rockets.forEach(({ city, color }, index) => {
      const time = now / FIREWORK.cycleMs + randomUnit(index + 40);
      const seed = index * 131 + (Math.floor(time) % 97) * 7;
      const progress = time % 1;
      const top = {
        x: city.x + (randomUnit(seed) - 0.5) * FIREWORK.spread * zoom,
        y: city.y - pick(FIREWORK.height, randomUnit(seed + 1)) * zoom,
      };
      const palette = [color, color, ...FIREWORK_COLORS];
      context.strokeStyle = palette[Math.floor(randomUnit(seed + 2) * palette.length)] ?? color;
      if (progress < FIREWORK.climb) {
        drawRocket(context, city, top, progress / FIREWORK.climb, zoom);
      } else {
        this.drawBurst(context, top, (progress - FIREWORK.climb) / (1 - FIREWORK.climb), seed, zoom);
      }
    });
    context.restore();
  }

  private drawBurst(context: CanvasRenderingContext2D, center: MapPoint, age: number, seed: number, zoom: number): void {
    const radius = pick(FIREWORK.radius, randomUnit(seed + 3)) * zoom;
    if (age < 0.22) {
      const size = radius * (0.5 + age * 3);
      context.globalAlpha = 1 - age / 0.22;
      context.drawImage(this.flash, center.x - size, center.y - size, size * 2, size * 2);
    }
    const reachAt = (time: number): number => radius * (1 - Math.exp(-4 * time));
    const fallAt = (time: number): number => FIREWORK.fall * zoom * time * time;
    const tail = Math.max(0, age - FIREWORK.trail);
    context.globalAlpha = Math.min(1, (1 - age) * 1.7);
    context.beginPath();
    for (let spark = 0; spark < FIREWORK.sparks; spark += 1) {
      const angle = ((spark + randomUnit(seed + spark) * 0.6) / FIREWORK.sparks) * Math.PI * 2;
      const share = spark % 2 === 0 ? 1 : 0.45 + 0.4 * randomUnit(seed + spark + 50);
      const x = Math.cos(angle) * share;
      const y = Math.sin(angle) * share;
      context.moveTo(center.x + x * reachAt(tail), center.y + y * reachAt(tail) + fallAt(tail));
      context.lineTo(center.x + x * reachAt(age), center.y + y * reachAt(age) + fallAt(age));
    }
    const width = FIREWORK.lineWidth * zoom * (1.2 - age * 0.7);
    context.lineWidth = width;
    context.stroke();
    // A white-hot core, so that dark colors shine too.
    context.globalAlpha *= 0.75 * (1 - age);
    context.strokeStyle = '#ffffff';
    context.lineWidth = width * 0.45;
    context.stroke();
  }
}

function drawRocket(context: CanvasRenderingContext2D, from: MapPoint, to: MapPoint, progress: number, zoom: number): void {
  const at = (share: number): MapPoint => {
    const eased = 1 - (1 - share) ** 2;
    return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
  };
  const tail = at(Math.max(0, progress - 0.25));
  const head = at(progress);
  context.globalAlpha = 0.9;
  context.lineWidth = FIREWORK.lineWidth * zoom;
  context.beginPath();
  context.moveTo(tail.x, tail.y);
  context.lineTo(head.x, head.y);
  context.stroke();
}

function pick({ from, to }: { readonly from: number; readonly to: number }, share: number): number {
  return from + (to - from) * share;
}

import {
  DUSK_COLOR,
  MAP_INSETS,
  NIGHT_ALPHA,
  NIGHT_CELL,
  NIGHT_COLOR,
  NIGHT_UPDATE_MS,
} from './day-night.constants';
import { GeoPoint, darknessAt, geoPointAt } from './day-night.util';

/** The shade of night travelling west across the map, with a warm rim at dusk and dawn. */
export class NightRenderer {
  private readonly canvas = document.createElement('canvas');
  private readonly places: readonly GeoPoint[];
  private updatedAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
  ) {
    const columns = Math.ceil(mapWidth / NIGHT_CELL);
    const rows = Math.ceil(mapHeight / NIGHT_CELL);
    this.canvas.width = columns;
    this.canvas.height = rows;
    this.places = Array.from({ length: columns * rows }, (_, index) =>
      geoPointAt({
        x: (((index % columns) + 0.5) / columns) * mapWidth,
        y: ((Math.floor(index / columns) + 0.5) / rows) * mapHeight,
      }),
    );
  }

  draw(context: CanvasRenderingContext2D, now: number): void {
    this.update(now);
    context.save();
    context.save();
    context.beginPath();
    context.rect(0, 0, this.mapWidth, this.mapHeight);
    for (const { rect } of MAP_INSETS) {
      context.rect(rect.x, rect.y, rect.width, rect.height);
    }
    context.clip('evenodd');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(this.canvas, 0, 0, this.mapWidth, this.mapHeight);
    context.restore();
    for (const inset of MAP_INSETS) {
      const [r, g, b, alpha] = shadeOf(darknessAt(inset, now));
      context.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      context.fillRect(inset.rect.x, inset.rect.y, inset.rect.width, inset.rect.height);
    }
    context.restore();
  }

  private update(now: number): void {
    if (now - this.updatedAt < NIGHT_UPDATE_MS) {
      return;
    }
    this.updatedAt = now;
    const context = this.canvas.getContext('2d');
    if (!context) {
      return;
    }
    const shade = context.createImageData(this.canvas.width, this.canvas.height);
    this.places.forEach((place, index) => {
      const [r, g, b, alpha] = shadeOf(darknessAt(place, now));
      shade.data.set([r, g, b, alpha * 255], index * 4);
    });
    context.putImageData(shade, 0, 0);
  }
}

function shadeOf(darkness: number): readonly [number, number, number, number] {
  const night = Math.min(1, darkness * 1.7);
  const mix = (dusk: number, dark: number): number => Math.round(dusk + (dark - dusk) * night);
  return [
    mix(DUSK_COLOR.r, NIGHT_COLOR.r),
    mix(DUSK_COLOR.g, NIGHT_COLOR.g),
    mix(DUSK_COLOR.b, NIGHT_COLOR.b),
    darkness * NIGHT_ALPHA,
  ];
}

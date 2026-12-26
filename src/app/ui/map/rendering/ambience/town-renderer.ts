import { CITY_COLORS } from './land-life.constants';
import { createPuff, isImageReady, loadImage } from './ambience-images';
import { GeoPoint, darknessAt, geoPointAt } from './day-night.util';
import { TOWN_NIGHT, TOWN_SHEET, TOWN_SIZE, TOWN_ZOOM_SHRINK } from './town.constants';
import { TOWN_SITES } from './town-map.constants';

interface Town {
  readonly x: number;
  readonly y: number;
  readonly kind: number;
  readonly place: GeoPoint;
}

/** Small towns all over the land; after dark a few of their windows are lit. */
export class TownRenderer {
  private readonly sheet = loadImage(TOWN_SHEET.path);
  private readonly glow = createPuff(CITY_COLORS.glow);
  private readonly towns: readonly Town[] = TOWN_SITES.map(([x, y], index) => ({
    x,
    y,
    kind: index % TOWN_SHEET.kinds,
    place: geoPointAt({ x, y }),
  }));

  draw(context: CanvasRenderingContext2D, scale: number): void {
    if (!isImageReady(this.sheet)) {
      return;
    }
    const size = TOWN_SIZE * scale ** -TOWN_ZOOM_SHRINK;
    context.save();
    context.imageSmoothingQuality = 'high';
    this.towns.forEach((town) => this.drawPicture(context, town, 0, size));
    context.restore();
  }

  drawLights(context: CanvasRenderingContext2D, scale: number, now: number): void {
    if (!isImageReady(this.sheet)) {
      return;
    }
    const size = TOWN_SIZE * scale ** -TOWN_ZOOM_SHRINK;
    const reach = size * TOWN_NIGHT.glowSize;
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const town of this.towns) {
      const darkness = darknessAt(town.place, now);
      if (darkness > 0) {
        context.globalAlpha = darkness * TOWN_NIGHT.glowAlpha;
        context.drawImage(this.glow, town.x - reach / 2, town.y - reach * 0.35, reach, reach * 0.7);
        context.globalAlpha = darkness * TOWN_NIGHT.windowsAlpha;
        this.drawPicture(context, town, 1, size);
      }
    }
    context.restore();
  }

  private drawPicture(context: CanvasRenderingContext2D, { x, y, kind }: Town, row: number, size: number): void {
    const { frame } = TOWN_SHEET;
    context.drawImage(this.sheet, kind * frame, row * frame, frame, frame, x - size / 2, y - size / 2, size, size);
  }
}

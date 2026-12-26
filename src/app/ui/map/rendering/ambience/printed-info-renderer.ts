import { Region } from '../../../../models/region.model';
import { PRINTED_NAME, PRINTED_STARS, PRINTED_STAR_RADIUS, PRINTED_STRAITS, PRINTED_VALUES } from './printed-info.constants';

/** Brings back what the map picture tells the player (names, values, victory stars, straits) after night has darkened it. */
export class PrintedInfoRenderer {
  private shapes: Path2D | null = null;

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
  ) {}

  draw(context: CanvasRenderingContext2D, mapImage: HTMLImageElement, regions: readonly Region[]): void {
    // Regions never move, so the shapes are built once.
    this.shapes ??= this.build(regions);
    context.save();
    context.clip(this.shapes);
    context.drawImage(mapImage, 0, 0, this.mapWidth, this.mapHeight);
    context.restore();
  }

  private build(regions: readonly Region[]): Path2D {
    const shapes = new Path2D();
    for (const region of regions) {
      const x = region.position.x * this.mapWidth;
      const y = region.position.y * this.mapHeight;
      shapes.rect(x + PRINTED_NAME.x, y + PRINTED_NAME.y, PRINTED_NAME.width, PRINTED_NAME.height);
      for (const value of PRINTED_VALUES) {
        shapes.moveTo(x + value.x + value.radius, y + value.y);
        shapes.arc(x + value.x, y + value.y, value.radius, 0, Math.PI * 2);
      }
    }
    for (const { x, y, radius } of PRINTED_STRAITS) {
      shapes.moveTo(x + radius, y);
      shapes.arc(x, y, radius, 0, Math.PI * 2);
    }
    for (const [x, y] of PRINTED_STARS) {
      for (let corner = 0; corner < 10; corner += 1) {
        const angle = (corner * Math.PI) / 5 - Math.PI / 2;
        const radius = corner % 2 === 0 ? PRINTED_STAR_RADIUS.outer : PRINTED_STAR_RADIUS.inner;
        shapes[corner === 0 ? 'moveTo' : 'lineTo'](x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      }
      shapes.closePath();
    }
    return shapes;
  }
}

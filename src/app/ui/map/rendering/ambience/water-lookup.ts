import { MapPoint } from '../../../../interfaces/map-types';
import { WATER_MASK_PATH } from './ambience.constants';
import { isImageReady, loadImage } from './ambience-images';

/** Answers whether a point of the map picture is sea. */
export class WaterLookup {
  private readonly mask = loadImage(WATER_MASK_PATH);
  private pixels: ImageData | null = null;

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
  ) {}

  /** Null until the mask has loaded. */
  isWater(point: MapPoint): boolean | null {
    this.pixels ??= this.read();
    if (!this.pixels) {
      return null;
    }
    const { width, data } = this.pixels;
    return (data[(Math.floor(point.y) * width + Math.floor(point.x)) * 4 + 3] ?? 0) > 127;
  }

  private read(): ImageData | null {
    if (!isImageReady(this.mask)) {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = this.mapWidth;
    canvas.height = this.mapHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(this.mask, 0, 0, this.mapWidth, this.mapHeight);
    return context?.getImageData(0, 0, this.mapWidth, this.mapHeight) ?? null;
  }
}

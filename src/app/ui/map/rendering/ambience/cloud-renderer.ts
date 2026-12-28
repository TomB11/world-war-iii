import { randomUnit } from '../../../../core/utils/random-unit.util';
import { clamp } from '../../../../core/utils/math.util';
import { wrap } from '../../interaction/map-wrap.util';
import { CLOUD_FADE, CLOUD_LAYERS, CLOUD_PATHS } from './ambience.constants';
import { NIGHT_CLOUD_DIMMING } from './day-night.constants';
import { darknessAt, geoPointAt } from './day-night.util';
import { isImageReady, loadImage, silhouetteOf } from './ambience-images';

interface Cloud {
  readonly image: HTMLImageElement;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly alpha: number;
  readonly shadowOffset: number;
  readonly shadowAlpha: number;
  /** 1 by day, less when night dims the cloud. */
  readonly daylight: number;
}

/** How visible the clouds are at this zoom. */
export function cloudOpacity(scale: number): number {
  const zoomedIn = clamp((scale - CLOUD_FADE.fromScale) / (CLOUD_FADE.toScale - CLOUD_FADE.fromScale), 0, 1);
  return 1 - zoomedIn * (1 - CLOUD_FADE.minAlpha);
}

/** Two layers of clouds blown around the world again and again, and the shadows they cast on it. */
export class CloudRenderer {
  private readonly images = CLOUD_PATHS.map(loadImage);
  private readonly shadows = new Map<HTMLImageElement, HTMLCanvasElement>();

  drawShadows(context: CanvasRenderingContext2D, width: number, height: number, scale: number, now: number): void {
    context.save();
    for (const cloud of this.cloudsAt(width, height, now)) {
      context.globalAlpha = cloud.shadowAlpha * cloud.daylight * cloudOpacity(scale);
      context.drawImage(
        this.shadowOf(cloud.image),
        cloud.x + cloud.shadowOffset * 0.6,
        cloud.y + cloud.shadowOffset,
        cloud.width,
        cloud.height,
      );
    }
    context.restore();
  }

  drawClouds(context: CanvasRenderingContext2D, width: number, height: number, scale: number, now: number): void {
    context.save();
    for (const cloud of this.cloudsAt(width, height, now)) {
      context.globalAlpha = cloud.alpha * cloud.daylight * cloudOpacity(scale);
      context.drawImage(cloud.image, cloud.x, cloud.y, cloud.width, cloud.height);
    }
    context.restore();
  }

  private cloudsAt(width: number, height: number, now: number): readonly Cloud[] {
    return CLOUD_LAYERS.flatMap((layer, layerIndex) =>
      Array.from({ length: layer.count }, (_, index): readonly Cloud[] => {
        const seed = layerIndex * 100 + index;
        const image = this.images[seed % this.images.length];
        if (!image || !isImageReady(image)) {
          return [];
        }
        const cloudWidth = layer.width * (1 + randomUnit(seed + 80) * 0.5);
        const cloudHeight = (cloudWidth * image.naturalHeight) / image.naturalWidth;
        // Even starting points keep a layer from bunching up.
        const start = (index + randomUnit(seed + 20) * 0.7) / layer.count;
        const speed = layer.speed * (0.8 + randomUnit(seed + 40) * 0.4);
        const x = (start * width + (now / 1000) * speed) % width;
        const middle = { x: wrap(x + cloudWidth / 2, width), y: height * (0.02 + randomUnit(seed + 50) * 0.92) };
        const cloud: Cloud = {
          image,
          x,
          y: middle.y - cloudHeight / 2,
          width: cloudWidth,
          height: cloudHeight,
          alpha: layer.alpha,
          shadowOffset: layer.shadowOffset,
          shadowAlpha: layer.shadowAlpha,
          daylight: 1 - NIGHT_CLOUD_DIMMING * darknessAt(geoPointAt(middle), now),
        };
        // What leaves the map on the right comes in on the left at the same time.
        return x + cloudWidth + layer.shadowOffset > width ? [cloud, { ...cloud, x: x - width }] : [cloud];
      }).flat(),
    );
  }

  private shadowOf(image: HTMLImageElement): HTMLCanvasElement {
    const shadow = this.shadows.get(image) ?? silhouetteOf(image, '#000');
    this.shadows.set(image, shadow);
    return shadow;
  }
}

import { silhouetteOf } from './ambience/ambience-images';
import { BUILDING_NIGHT } from './ambience/land-life.constants';

/** What a landmark needs to be drawn at night, painted once per picture. */
export interface BuildingNightLook {
  /** Its outline, glowing; reaches BUILDING_NIGHT.haloReach beyond the picture on every side. */
  readonly halo: HTMLCanvasElement;
  readonly shade: HTMLCanvasElement;
  /** The picture lit from below by floodlights. */
  readonly floodlit: HTMLCanvasElement;
}

export function createBuildingNightLook(image: HTMLImageElement, drawnSize: number): BuildingNightLook {
  return {
    halo: createHalo(image, drawnSize),
    shade: silhouetteOf(image, BUILDING_NIGHT.shadeColor),
    floodlit: createFloodlit(image),
  };
}

function createHalo(image: HTMLImageElement, drawnSize: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const { haloReach, pixelsPerUnit, haloColor } = BUILDING_NIGHT;
  canvas.width = (drawnSize + haloReach * 2) * pixelsPerUnit;
  canvas.height = canvas.width;
  const context = canvas.getContext('2d');
  if (context) {
    const silhouette = silhouetteOf(image, haloColor);
    const inset = haloReach * pixelsPerUnit;
    const size = drawnSize * pixelsPerUnit;
    // A wide soft glow, then a tight one that traces the outline.
    for (const blur of [1.6, 0.45, 0.3]) {
      context.filter = `blur(${blur * pixelsPerUnit}px)`;
      context.drawImage(silhouette, inset, inset, size, size);
    }
  }
  return canvas;
}

function createFloodlit(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (context) {
    const { width, height } = canvas;
    context.drawImage(image, 0, 0);
    const light = context.createLinearGradient(0, height * 0.9, 0, height * 0.1);
    light.addColorStop(0, BUILDING_NIGHT.floodlightColor);
    light.addColorStop(1, `${BUILDING_NIGHT.floodlightColor}40`);
    context.globalCompositeOperation = 'source-atop';
    context.globalAlpha = 0.35;
    context.fillStyle = light;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'destination-in';
    context.fillRect(0, 0, width, height);
  }
  return canvas;
}

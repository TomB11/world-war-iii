import { MapPoint } from '../../../interfaces/map-types';
import { Region } from '../../../models/region.model';
import { BUILDING_NIGHT } from './ambience/land-life.constants';
import { BuildingNightLook } from './building-night-look';
import { MAP_BUILDINGS, MAP_BUILDING_ICON_SIZE_PX } from './map-building-catalog';

export type MapBuildingImageLookup = (path: string) => HTMLImageElement;

/** Lights up landmarks after dark; left out when ambient animation is off and it is always day. */
export interface BuildingNight {
  readonly darknessAt: (point: MapPoint) => number;
  readonly lookOf: (image: HTMLImageElement) => BuildingNightLook;
}

export function drawMapBuildings(
  context: CanvasRenderingContext2D,
  regionsById: Readonly<Record<string, Region>>,
  mapWidth: number,
  mapHeight: number,
  getImage: MapBuildingImageLookup,
  night: BuildingNight | null,
): void {
  const size = MAP_BUILDING_ICON_SIZE_PX;

  for (const building of MAP_BUILDINGS) {
    const region = regionsById[building.regionId];
    if (!region) {
      throw new Error(`Map building references unknown region "${building.regionId}"`);
    }

    const image = getImage(building.imagePath);
    if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
      continue;
    }

    const centerX = region.position.x * mapWidth + building.offsetX;
    const centerY = region.position.y * mapHeight + building.offsetY;
    const darkness = night?.darknessAt({ x: centerX, y: centerY }) ?? 0;
    const look = darkness > 0 ? night?.lookOf(image) : undefined;
    const left = centerX - size / 2;
    const top = centerY - size / 2;
    if (look) {
      const reach = BUILDING_NIGHT.haloReach;
      context.save();
      context.globalCompositeOperation = 'lighter';
      context.globalAlpha = darkness * BUILDING_NIGHT.haloAlpha;
      context.drawImage(look.halo, left - reach, top - reach, size + reach * 2, size + reach * 2);
      context.restore();
    }

    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.55)';
    context.shadowBlur = 5;
    context.shadowOffsetY = 2;
    context.drawImage(image, left, top, size, size);
    context.restore();

    if (look) {
      context.save();
      context.globalAlpha = darkness * BUILDING_NIGHT.shadeAlpha;
      context.drawImage(look.shade, left, top, size, size);
      context.globalCompositeOperation = 'lighter';
      context.globalAlpha = darkness * BUILDING_NIGHT.floodlightAlpha;
      context.drawImage(look.floodlit, left, top, size, size);
      context.restore();
    }
  }
}

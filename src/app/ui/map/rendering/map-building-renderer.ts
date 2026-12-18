import { Region } from '../../../models/region.model';
import { MAP_BUILDINGS, MAP_BUILDING_ICON_SIZE_PX } from './map-building-catalog';

export type MapBuildingImageLookup = (path: string) => HTMLImageElement;

export function drawMapBuildings(
  context: CanvasRenderingContext2D,
  regionsById: Readonly<Record<string, Region>>,
  mapWidth: number,
  mapHeight: number,
  getImage: MapBuildingImageLookup,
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
    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.55)';
    context.shadowBlur = 5;
    context.shadowOffsetY = 2;
    context.drawImage(image, centerX - size / 2, centerY - size / 2, size, size);
    context.restore();
  }
}

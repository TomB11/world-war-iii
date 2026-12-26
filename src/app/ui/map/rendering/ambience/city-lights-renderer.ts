import { MapPoint } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { MAP_BUILDINGS } from '../map-building-catalog';
import { createPuff } from './ambience-images';
import { drawCityStreets } from './city-streets';
import { GeoPoint, darknessAt, geoPointAt } from './day-night.util';
import {
  CITY_COLORS,
  CITY_DAY_LEVEL,
  CITY_GLOW_ALPHA,
  CITY_LIGHTS_PER_LANDMARK,
  CITY_OFFSET_Y,
  CITY_RADIUS,
  CITY_SPRITE,
  TOWN_ROADS,
  TOWN_SHARE,
} from './land-life.constants';
import { WaterLookup } from './water-lookup';

interface CityLight extends MapPoint {
  readonly size: number;
  readonly color: string;
  readonly seed: number;
}

interface City {
  readonly center: MapPoint;
  readonly place: GeoPoint;
  readonly streets: HTMLCanvasElement;
  readonly lights: readonly CityLight[];
}

interface Town extends MapPoint {
  readonly place: GeoPoint;
  readonly size: number;
}

/** Cities around the landmarks and small towns along the roads, shining once night falls on them. */
export class CityLightsRenderer {
  private readonly glow = createPuff(CITY_COLORS.glow);
  private readonly towns: readonly Town[] = TOWN_ROADS.flat()
    .filter((_, index) => randomUnit(index + 300) < TOWN_SHARE)
    .map(([x, y], index) => ({
      // Beside the road rather than on it.
      x: x + (randomUnit(index + 500) - 0.5) * 9,
      y: y + (randomUnit(index + 700) - 0.5) * 9,
      place: geoPointAt({ x, y }),
      size: 2.6 + 3.4 * randomUnit(index + 900),
    }));
  private cities: readonly City[] | null = null;

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
    private readonly water: WaterLookup,
  ) {}

  draw(context: CanvasRenderingContext2D, regionsById: Readonly<Record<string, Region>>, now: number): void {
    this.cities ??= this.build(regionsById);
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const town of this.towns) {
      const darkness = darknessAt(town.place, now);
      if (darkness > 0) {
        this.drawTown(context, town, darkness);
      }
    }
    this.cities?.forEach((city, index) => {
      const darkness = darknessAt(city.place, now);
      this.drawCity(context, city, CITY_DAY_LEVEL + (1 - CITY_DAY_LEVEL) * darkness, now, index);
    });
    context.restore();
  }

  private drawTown(context: CanvasRenderingContext2D, town: Town, darkness: number): void {
    context.globalAlpha = darkness * 0.6;
    context.drawImage(this.glow, town.x - town.size, town.y - town.size * 0.75, town.size * 2, town.size * 1.5);
    context.globalAlpha = darkness * 0.9;
    context.fillStyle = CITY_COLORS.street;
    context.fillRect(town.x - 0.45, town.y - 0.45, 0.9, 0.9);
  }

  private drawCity(context: CanvasRenderingContext2D, city: City, level: number, now: number, index: number): void {
    const { center } = city;
    const breath = 0.92 + 0.08 * Math.sin(now / 1900 + index * 1.7);
    context.globalAlpha = CITY_GLOW_ALPHA * level * breath;
    context.drawImage(
      this.glow,
      center.x - CITY_RADIUS.x * 1.5,
      center.y - CITY_RADIUS.y * 1.5,
      CITY_RADIUS.x * 3,
      CITY_RADIUS.y * 3,
    );
    context.globalAlpha = level;
    const { width, height } = CITY_SPRITE;
    context.drawImage(city.streets, center.x - width / 2, center.y - height / 2, width, height);
    for (const light of city.lights) {
      const wave = Math.sin(now / (900 + 1600 * light.seed) + light.seed * 40);
      context.globalAlpha = level * (0.35 + 0.65 * Math.min(1, Math.max(0, 0.65 + wave)));
      context.fillStyle = light.color;
      context.fillRect(light.x - light.size / 2, light.y - light.size / 2, light.size, light.size);
    }
  }

  /** Null until it is known where the sea is; no lights are put on water. */
  private build(regionsById: Readonly<Record<string, Region>>): readonly City[] | null {
    if (this.water.isWater({ x: 0, y: 0 }) === null) {
      return null;
    }
    const isLand = (point: MapPoint): boolean => this.water.isWater(point) === false;
    return MAP_BUILDINGS.flatMap((building, index) => {
      const region = regionsById[building.regionId];
      if (!region) {
        return [];
      }
      const center = {
        x: region.position.x * this.mapWidth + building.offsetX,
        y: region.position.y * this.mapHeight + building.offsetY + CITY_OFFSET_Y,
      };
      const lights = Array.from({ length: CITY_LIGHTS_PER_LANDMARK }, (_, light): CityLight => {
        const seed = index * 101 + light * 3;
        const angle = randomUnit(seed) * Math.PI * 2;
        // Denser towards the middle.
        const reach = randomUnit(seed + 1);
        return {
          x: center.x + Math.cos(angle) * reach * CITY_RADIUS.x,
          y: center.y + Math.sin(angle) * reach * CITY_RADIUS.y,
          size: 0.3 + 0.35 * randomUnit(seed + 2),
          color: CITY_COLORS.lights[light % CITY_COLORS.lights.length] ?? CITY_COLORS.glow,
          seed: randomUnit(seed + 5),
        };
      }).filter(isLand);
      return [{ center, place: geoPointAt(center), streets: drawCityStreets(center, index * 53, isLand), lights }];
    });
  }
}

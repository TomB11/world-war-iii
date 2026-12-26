import { MapPoint } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { MAP_BUILDINGS } from '../map-building-catalog';
import { createPuff } from './ambience-images';
import { cityCenter } from '../landmark.util';
import { drawCityByDay, drawCityStreets } from './city-streets';
import { GeoPoint, darknessAt, geoPointAt } from './day-night.util';
import {
  CITY_COLORS,
  CITY_DAY_LEVEL,
  CITY_GLOW_ALPHA,
  CITY_LIGHTS_PER_LANDMARK,
  CITY_RADIUS,
  CITY_SPRITE,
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
  readonly byDay: HTMLCanvasElement;
  readonly streets: HTMLCanvasElement;
  readonly lights: readonly CityLight[];
}

/** Cities around the landmarks: streets and houses by day, shining once night falls on them. */
export class CityRenderer {
  private readonly glow = createPuff(CITY_COLORS.glow);
  private cities: readonly City[] | null = null;

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
    private readonly water: WaterLookup,
  ) {}

  /** The cities themselves; the night is laid over them, and their lights over that. */
  drawByDay(context: CanvasRenderingContext2D, regionsById: Readonly<Record<string, Region>>): void {
    this.cities ??= this.build(regionsById);
    const { width, height } = CITY_SPRITE;
    // Small houses would flicker as they are shrunk.
    context.imageSmoothingQuality = 'high';
    this.cities?.forEach(({ byDay, center }) => context.drawImage(byDay, center.x - width / 2, center.y - height / 2, width, height));
    context.imageSmoothingQuality = 'low';
  }

  drawLights(context: CanvasRenderingContext2D, now: number): void {
    context.save();
    context.globalCompositeOperation = 'lighter';
    this.cities?.forEach((city, index) => {
      const darkness = darknessAt(city.place, now);
      this.drawCity(context, city, CITY_DAY_LEVEL + (1 - CITY_DAY_LEVEL) * darkness, now, index);
    });
    context.restore();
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

  /** Null until it is known where the sea is; nothing is put on water. */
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
      const center = cityCenter(region, building, this.mapWidth, this.mapHeight);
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
      return [
        {
          center,
          place: geoPointAt(center),
          byDay: drawCityByDay(center, index * 53, isLand),
          streets: drawCityStreets(center, index * 53, isLand),
          lights,
        },
      ];
    });
  }
}

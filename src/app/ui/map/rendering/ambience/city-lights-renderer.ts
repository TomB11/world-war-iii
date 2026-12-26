import { MapPoint } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { MAP_BUILDINGS } from '../map-building-catalog';
import { createPuff } from './ambience-images';
import {
  CITY_COLORS,
  CITY_GLOW_ALPHA,
  CITY_LIGHTS_PER_LANDMARK,
  CITY_OFFSET_Y,
  CITY_RADIUS,
} from './land-life.constants';
import { WaterLookup } from './water-lookup';

interface CityLight extends MapPoint {
  readonly size: number;
  readonly color: string;
  readonly seed: number;
}

interface City {
  readonly center: MapPoint;
  readonly lights: readonly CityLight[];
}

/** The lit streets of a city around every landmark, some windows going on and off. */
export class CityLightsRenderer {
  private readonly glow = createPuff(CITY_COLORS.glow);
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
    this.cities?.forEach((city, index) => {
      const breath = 0.85 + 0.15 * Math.sin(now / 1900 + index * 1.7);
      context.globalAlpha = CITY_GLOW_ALPHA * breath;
      context.drawImage(
        this.glow,
        city.center.x - CITY_RADIUS.x * 1.2,
        city.center.y - CITY_RADIUS.y * 1.2,
        CITY_RADIUS.x * 2.4,
        CITY_RADIUS.y * 2.4,
      );
      for (const light of city.lights) {
        const wave = Math.sin(now / (900 + 1600 * light.seed) + light.seed * 40);
        context.globalAlpha = 0.35 + 0.6 * Math.min(1, Math.max(0, 0.65 + wave));
        context.fillStyle = light.color;
        context.fillRect(light.x - light.size / 2, light.y - light.size / 2, light.size, light.size);
      }
    });
    context.restore();
  }

  /** Null until it is known where the sea is; no lights are put on water. */
  private build(regionsById: Readonly<Record<string, Region>>): readonly City[] | null {
    if (this.water.isWater({ x: 0, y: 0 }) === null) {
      return null;
    }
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
          size: 0.55 + 0.55 * randomUnit(seed + 2),
          color: CITY_COLORS.lights[light % CITY_COLORS.lights.length] ?? CITY_COLORS.glow,
          seed: randomUnit(seed + 5),
        };
      }).filter((light) => this.water.isWater(light) === false);
      return [{ center, lights }];
    });
  }
}

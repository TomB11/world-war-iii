import { FigureKind } from '../../../../interfaces/unit-figure';
import { MapPoint } from '../../../../interfaces/map-types';
import { Faction } from '../../../../models/faction.model';
import { Region } from '../../../../models/region.model';
import { SeaZone } from '../../../../models/sea-zone.model';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { RegionShapes } from '../ambience/region-shapes';
import { WaterLookup } from '../ambience/water-lookup';
import { SUMMARY_FROM_SCALE } from '../unit-display.constants';
import { FIGURE_COLORS, FIGURE_TRAITS, FIGURE_ZOOM_SHRINK, MAX_FIGURES_PER_GROUP, MAX_UNITS_FROM_AFAR, PATROL_GROUP_GAP } from './figure.constants';
import { FigureUnit, groupFigures } from './figure-groups.util';
import { FigurePainter } from './figure-painter';
import { PatrolArea, regionPatrolArea, seaPatrolArea } from './patrol-area';
import { poseOnTrack } from './patrol-track.util';

/** The units of a location, going about their business there: squads march, tanks drive, aircraft circle, ships cruise. */
export class RegionLifeRenderer {
  /** Null for a location without room for a patrol. */
  private readonly areas = new Map<string, PatrolArea | null>();

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
    private readonly shapes: RegionShapes,
    private readonly water: WaterLookup,
    private readonly painter: FigurePainter,
  ) {}

  /** Finds the routes of one more location. False when there is none left, or none can be done yet. */
  prepareNext(regions: readonly Region[], seaZones: readonly SeaZone[]): boolean {
    const region = this.shapes.ready ? regions.find(({ id }) => !this.areas.has(id)) : undefined;
    if (region) {
      const shape = this.shapes.cutOut(region.id);
      const unitsPerPixel = { x: this.mapWidth / this.shapes.width, y: this.mapHeight / this.shapes.height };
      const isForeign = ({ x, y }: MapPoint): boolean => {
        const regionId = this.shapes.regionIdAt(x / unitsPerPixel.x, y / unitsPerPixel.y);
        return regionId !== null && regionId !== region.id;
      };
      this.areas.set(region.id, shape && regionPatrolArea(shape, unitsPerPixel, this.toMap(region.position), isForeign));
      return true;
    }
    const seaZone = seaZones.find(({ id }) => !this.areas.has(id));
    const area = seaZone && seaPatrolArea(this.toMap(seaZone.position), (point) => this.isWater(point));
    if (!seaZone || !area) {
      return false;
    }
    this.areas.set(seaZone.id, area);
    return true;
  }

  /** Aircraft fly above everything on the ground, so they are drawn in a second round. */
  draw(
    context: CanvasRenderingContext2D,
    locationId: string,
    units: readonly FigureUnit[],
    airborne: boolean,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
  ): void {
    const area = this.areas.get(locationId);
    if (!area || units.length === 0) {
      return;
    }
    const groups = groupFigures(units).filter(({ kind }) => (FIGURE_TRAITS[kind].medium === 'air') === airborne);
    const zoom = scale ** -FIGURE_ZOOM_SHRINK;
    const seed = nameSeed(locationId);
    groups.forEach((group, index) => {
      const track = airborne ? area.air : area.surface[index % area.surface.length];
      if (!track) {
        return;
      }
      const { perUnit, spacing, speed, size: fullSize } = FIGURE_TRAITS[group.kind];
      const size = fullSize * zoom;
      const gap = size * spacing;
      const start = (randomUnit(seed) + index / groups.length) * track.length + index * PATROL_GROUP_GAP;
      const front = start + (now / 1000) * speed;
      const backwards = (seed + (airborne ? 0 : index)) % 2 === 1;
      // On a short track the column would bite its own tail.
      const units = scale < SUMMARY_FROM_SCALE ? Math.min(group.units, MAX_UNITS_FROM_AFAR) : group.units;
      const count = Math.min(units * perUnit, MAX_FIGURES_PER_GROUP, Math.max(1, Math.floor(track.length / gap)));
      const look = { kind: group.kind, color: factions[group.ownerId]?.color ?? FIGURE_COLORS.neutral };
      for (let figure = count - 1; figure >= 0; figure -= 1) {
        const pose = poseOnTrack(track, front - figure * gap - squadGap(group.kind, figure, size), backwards);
        this.painter.draw(context, look, pose, size, 1, now, seed + figure);
      }
    });
  }

  private isWater({ x, y }: MapPoint): boolean | null {
    return x < 0 || y < 0 || x >= this.mapWidth || y >= this.mapHeight ? false : this.water.isWater({ x, y });
  }

  private toMap({ x, y }: MapPoint): MapPoint {
    return { x: x * this.mapWidth, y: y * this.mapHeight };
  }
}

/** A little more room between two squads than between two soldiers. */
function squadGap(kind: FigureKind, figure: number, size: number): number {
  return Math.floor(figure / FIGURE_TRAITS[kind].perUnit) * (kind === 'soldier' ? size * 0.5 : 0);
}

function nameSeed(name: string): number {
  return [...name].reduce((sum, letter, index) => sum + letter.charCodeAt(0) * (index + 1), 0);
}

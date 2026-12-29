import { Faction } from '../../../../models/faction.model';
import { Region } from '../../../../models/region.model';
import { MapPoint } from '../../../../interfaces/map-types';
import { isImageReady, loadImage } from '../ambience/ambience-images';
import { GeoPoint, darknessAt, geoPointAt } from '../ambience/day-night.util';
import { MAP_BUILDINGS } from '../map-building-catalog';
import { VICTORY_STAR_SITES } from '../victory-stars/victory-star.constants';
import {
  BORDER_COLORS,
  BORDER_SHARPNESS,
  FLAG_CLEARANCE,
  LANDMARK_CLEARANCE,
  SEARCHLIGHT,
  STAR_CLEARANCE,
  WATCHTOWER,
} from './border.constants';
import { fencesOf, watchtowersOf } from './border-fronts.util';
import { Watchtower } from '../../../../interfaces/region-border';
import { paintFence } from './fence-painter';
import { REGION_BORDERS } from './region-borders.constants';

interface Searchlight {
  readonly lamp: MapPoint;
  readonly facing: number;
  readonly place: GeoPoint;
}

/** Barbed wire and watchtowers wherever enemies face each other; painted anew only when a region changes hands. */
export class BorderRenderer {
  private readonly picture = loadImage(WATCHTOWER.path);
  private readonly beam = createBeam();
  private readonly layer = document.createElement('canvas');
  private paintedFor: string | null = null;
  private searchlights: readonly Searchlight[] = [];

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
  ) {}

  /** While the map is `covered` by the battle window the old borders stay, like the regions' colors. */
  draw(
    context: CanvasRenderingContext2D,
    regions: readonly Region[],
    factions: Readonly<Record<string, Faction>>,
    covered: boolean,
  ): void {
    if (!isImageReady(this.picture)) {
      return;
    }
    const owners = regions.map(({ id, ownerId }) => `${id}:${ownerId}`).join();
    if (owners !== this.paintedFor && !(covered && this.paintedFor !== null)) {
      this.paintedFor = owners;
      this.paint(regions, factions);
    }
    context.drawImage(this.layer, 0, 0, this.mapWidth, this.mapHeight);
  }

  /** Searchlights sweeping across the border after dark. */
  drawLights(context: CanvasRenderingContext2D, now: number): void {
    context.save();
    context.globalCompositeOperation = 'lighter';
    this.searchlights.forEach(({ lamp, facing, place }, index) => {
      const darkness = darknessAt(place, now);
      if (darkness <= 0) {
        return;
      }
      context.save();
      context.globalAlpha = darkness * SEARCHLIGHT.alpha;
      context.translate(lamp.x, lamp.y);
      context.scale(1, SEARCHLIGHT.flatness);
      context.rotate(facing + Math.sin(now / SEARCHLIGHT.swingMs + index * 2.4) * SEARCHLIGHT.swing);
      context.drawImage(this.beam, 0, -SEARCHLIGHT.width / 2, SEARCHLIGHT.reach, SEARCHLIGHT.width);
      context.restore();
    });
    context.restore();
  }

  private paint(regions: readonly Region[], factions: Readonly<Record<string, Faction>>): void {
    this.layer.width = this.mapWidth * BORDER_SHARPNESS;
    this.layer.height = this.mapHeight * BORDER_SHARPNESS;
    const context = this.layer.getContext('2d');
    if (!context) {
      return;
    }
    const owners = new Map(regions.map(({ id, ownerId }) => [id, ownerId]));
    const fences = fencesOf(REGION_BORDERS, (id) => owners.get(id) ?? null, factions);
    const obstacles = this.obstacles(regions);
    // The map goes on across its sides, so what stands at one side also reaches in from the other.
    const sides = [0, -this.mapWidth, this.mapWidth];
    const towers = watchtowersOf(fences, ({ x, y }) =>
      sides.every((side) => obstacles.every((covers) => !covers({ x: x + side, y }))),
    );
    context.scale(BORDER_SHARPNESS, BORDER_SHARPNESS);
    context.imageSmoothingQuality = 'high';
    // The nearer ones in front.
    const towersByDepth = [...towers].sort((a, b) => a.y - b.y);
    for (const side of sides) {
      context.save();
      context.translate(side, 0);
      fences.forEach(({ points }) => paintFence(context, points));
      towersByDepth.forEach((tower) => this.paintTower(context, tower));
      context.restore();
    }
    this.searchlights = towers.map((tower) => ({
      lamp: {
        x: tower.x + (WATCHTOWER.lamp.x - WATCHTOWER.foot.x) * WATCHTOWER.size,
        y: tower.y + (WATCHTOWER.lamp.y - WATCHTOWER.foot.y) * WATCHTOWER.size,
      },
      facing: tower.facing,
      place: geoPointAt(tower),
    }));
  }

  private paintTower(context: CanvasRenderingContext2D, { x, y }: Watchtower): void {
    const { size, foot } = WATCHTOWER;
    context.drawImage(this.picture, x - foot.x * size, y - foot.y * size, size, size);
  }

  /** Flags, landmarks and victory stars. */
  private obstacles(regions: readonly Region[]): readonly ((point: MapPoint) => boolean)[] {
    const positions = new Map(
      regions.map(({ id, position }) => [id, { x: position.x * this.mapWidth, y: position.y * this.mapHeight }]),
    );
    const isNear = (center: MapPoint, reach: number) => (point: MapPoint) => Math.hypot(point.x - center.x, point.y - center.y) < reach;
    return [
      ...[...positions.values()].map(
        ({ x, y }) =>
          (point: MapPoint) =>
            point.x > x - FLAG_CLEARANCE.left &&
            point.x < x + FLAG_CLEARANCE.right &&
            point.y > y - FLAG_CLEARANCE.top &&
            point.y < y + FLAG_CLEARANCE.bottom,
      ),
      ...MAP_BUILDINGS.flatMap(({ regionId, offsetX, offsetY }) => {
        const flag = positions.get(regionId);
        return flag ? [isNear({ x: flag.x + offsetX, y: flag.y + offsetY }, LANDMARK_CLEARANCE)] : [];
      }),
      ...Object.values(VICTORY_STAR_SITES).map((star) => isNear(star, STAR_CLEARANCE)),
    ];
  }
}

/** A cone of light, brightest at its tip on the left. */
function createBeam(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 80;
  const context = canvas.getContext('2d');
  if (context) {
    const light = context.createRadialGradient(0, 40, 0, 0, 40, 160);
    light.addColorStop(0, `rgba(${BORDER_COLORS.beam}, 1)`);
    light.addColorStop(0.35, `rgba(${BORDER_COLORS.beam}, 0.55)`);
    light.addColorStop(1, `rgba(${BORDER_COLORS.beam}, 0)`);
    context.fillStyle = light;
    context.filter = 'blur(3px)';
    context.beginPath();
    context.moveTo(0, 38);
    context.lineTo(160, 6);
    context.lineTo(160, 74);
    context.lineTo(0, 42);
    context.fill();
  }
  return canvas;
}

import { randomUnit } from '../../../../core/utils/random-unit.util';
import { clamp } from '../../../../core/utils/math.util';
import { MapPoint } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import {
  CONQUEST_DURATION_MS,
  CONQUEST_EDGE_COLOR,
  CONQUEST_EDGE_WIDTH,
  CONQUEST_EDGE_WOBBLE,
} from './ambience.constants';
import { recolorLand } from './land-recolor.util';
import { LAND_COLORS, NEUTRAL_LAND_COLORS, PRINTED_OWNERS } from './region-land.constants';
import { RegionShapes } from './region-shapes';

/** A region's land in one owner's colors, and where it goes on the map, in map units. */
interface LandPatch {
  readonly image: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface Territory {
  ownerId: string | null;
  land: LandPatch | null;
  /** Set while the color is still flowing over what was there before. */
  conquest: { readonly previous: LandPatch | null; readonly startedAt: number } | null;
}

const EDGE_POINTS = 40;

/**
 * Paints regions in the colors of whoever holds them now: the map picture only
 * shows the owners at the start of the game. A region that changes hands is
 * flooded with its new color from the flag outwards.
 */
export class TerritoryRenderer {
  private readonly territories = new Map<string, Territory>();
  private paintsPerFrame = Infinity;
  private readonly flow = document.createElement('canvas').getContext('2d');

  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
    private readonly shapes: RegionShapes,
  ) {}

  /** A loaded game may have many conquered regions; once the map is shown, painting one new one a frame avoids a freeze. */
  paintGradually(): void {
    this.paintsPerFrame = 1;
  }

  /** While the map is `covered` by the battle window, regions keep their old color, so the player sees the conquest afterwards. */
  draw(
    context: CanvasRenderingContext2D,
    mapImage: HTMLImageElement,
    regions: readonly Region[],
    animated: boolean,
    covered: boolean,
    now: number,
  ): void {
    if (!this.shapes.ready) {
      return;
    }
    let paintsLeft = animated ? this.paintsPerFrame : regions.length;
    for (const region of regions) {
      if (!this.territories.has(region.id) && !isPrinted(region)) {
        if (paintsLeft === 0) {
          continue;
        }
        paintsLeft -= 1;
      }
      const territory = this.update(region, mapImage, animated, covered, now);
      if (territory.conquest) {
        const flag = { x: region.position.x * this.mapWidth, y: region.position.y * this.mapHeight };
        this.drawConquest(context, territory, territory.conquest, flag, now);
      } else {
        drawPatch(context, territory.land);
      }
    }
  }

  private update(region: Region, mapImage: HTMLImageElement, animated: boolean, covered: boolean, now: number): Territory {
    const known = this.territories.get(region.id);
    if (!known) {
      const territory = { ownerId: region.ownerId, land: this.paintUnlessPrinted(region, mapImage), conquest: null };
      this.territories.set(region.id, territory);
      return territory;
    }
    if (known.ownerId !== region.ownerId && !covered) {
      const previous = known.land;
      known.ownerId = region.ownerId;
      known.land = animated ? this.paint(region, mapImage) : this.paintUnlessPrinted(region, mapImage);
      known.conquest = animated ? { previous, startedAt: now } : null;
    }
    if (known.conquest && now - known.conquest.startedAt >= CONQUEST_DURATION_MS) {
      known.conquest = null;
      if (isPrinted(region)) {
        known.land = null;
      }
    }
    return known;
  }

  private paintUnlessPrinted(region: Region, mapImage: HTMLImageElement): LandPatch | null {
    return isPrinted(region) ? null : this.paint(region, mapImage);
  }

  /** Cuts the region out of the map picture, at the picture's full sharpness, and gives it its owner's colors. */
  private paint(region: Region, mapImage: HTMLImageElement): LandPatch | null {
    const shape = this.shapes.cutOut(region.id);
    const image = document.createElement('canvas');
    const context = image.getContext('2d', { willReadFrequently: true });
    if (!shape || !context) {
      return null;
    }
    const sharpness = mapImage.naturalWidth / this.shapes.width;
    image.width = Math.round(shape.width * sharpness);
    image.height = Math.round(shape.height * sharpness);
    context.drawImage(shape.mask, 0, 0, image.width, image.height);
    context.globalCompositeOperation = 'source-in';
    context.drawImage(
      mapImage,
      shape.x * sharpness,
      shape.y * sharpness,
      image.width,
      image.height,
      0,
      0,
      image.width,
      image.height,
    );
    if (!isPrinted(region)) {
      const pixels = context.getImageData(0, 0, image.width, image.height);
      recolorLand(pixels.data, landColorsOf(region.ownerId));
      context.putImageData(pixels, 0, 0);
    }
    const unitsPerPixel = { x: this.mapWidth / this.shapes.width, y: this.mapHeight / this.shapes.height };
    return {
      image,
      x: shape.x * unitsPerPixel.x,
      y: shape.y * unitsPerPixel.y,
      width: shape.width * unitsPerPixel.x,
      height: shape.height * unitsPerPixel.y,
    };
  }

  private drawConquest(
    context: CanvasRenderingContext2D,
    territory: Territory,
    conquest: NonNullable<Territory['conquest']>,
    flag: MapPoint,
    now: number,
  ): void {
    drawPatch(context, conquest.previous);
    const { land } = territory;
    const flow = this.flow;
    if (!land || !flow) {
      return;
    }
    const progress = clamp((now - conquest.startedAt) / CONQUEST_DURATION_MS, 0, 1);
    const reach = Math.max(
      ...[land.x, land.x + land.width].flatMap((x) =>
        [land.y, land.y + land.height].map((y) => Math.hypot(x - flag.x, y - flag.y)),
      ),
    );
    const radius = (reach / (1 - CONQUEST_EDGE_WOBBLE)) * (1 - (1 - progress) ** 2);

    // Put together in map units on a canvas of its own, so the bright edge stays on the region's land.
    flow.canvas.width = land.image.width;
    flow.canvas.height = land.image.height;
    flow.scale(land.image.width / land.width, land.image.height / land.height);
    flow.translate(-land.x, -land.y);
    traceEdge(flow, flag, radius, now);
    flow.fillStyle = CONQUEST_EDGE_COLOR;
    flow.fill();
    flow.globalCompositeOperation = 'source-in';
    flow.drawImage(land.image, land.x, land.y, land.width, land.height);
    flow.globalCompositeOperation = 'source-atop';
    flow.strokeStyle = CONQUEST_EDGE_COLOR;
    for (const [width, alpha] of [
      [CONQUEST_EDGE_WIDTH * 2.4, 0.22],
      [CONQUEST_EDGE_WIDTH, 0.4],
      [CONQUEST_EDGE_WIDTH * 0.35, 0.9],
    ] as const) {
      flow.lineWidth = width;
      flow.globalAlpha = alpha * (1 - progress ** 4);
      flow.stroke();
    }
    context.drawImage(flow.canvas, land.x, land.y, land.width, land.height);
  }
}

function isPrinted(region: Region): boolean {
  return region.ownerId === (PRINTED_OWNERS[region.id] ?? null);
}

function landColorsOf(ownerId: string | null): readonly string[] {
  return (ownerId !== null ? LAND_COLORS[ownerId] : undefined) ?? NEUTRAL_LAND_COLORS;
}

function drawPatch(context: CanvasRenderingContext2D, patch: LandPatch | null): void {
  if (patch) {
    context.drawImage(patch.image, patch.x, patch.y, patch.width, patch.height);
  }
}

/** A closed, slowly churning line around the flag. */
function traceEdge(context: CanvasRenderingContext2D, flag: MapPoint, radius: number, now: number): void {
  context.beginPath();
  for (let index = 0; index < EDGE_POINTS; index += 1) {
    const angle = (index / EDGE_POINTS) * Math.PI * 2;
    const seed = randomUnit(flag.x) * 7;
    const wobble =
      (Math.sin(angle * 3 + seed + now / 700) + Math.sin(angle * 7 - seed * 2 - now / 480) * 0.6) / 1.6;
    const distance = radius * (1 + wobble * CONQUEST_EDGE_WOBBLE);
    context.lineTo(flag.x + Math.cos(angle) * distance, flag.y + Math.sin(angle) * distance);
  }
  context.closePath();
}

import { GameConfig } from '../../../config/game.config';
import { Region, RegionPoint } from '../../../models/region.model';
import { SeaZone } from '../../../models/sea-zone.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { MapPoint, MapRect, MapViewport, ViewTransform } from '../../../interfaces/map-types';
import { wrap } from './map-wrap.util';
import { REGION_CARD } from '../rendering/unit-display.constants';
import { IconLayoutEntry, layoutUnitIcons, unitClusterRect } from '../rendering/unit-icon-renderer';
import { UNIT_ICON_SIZE_PX } from '../rendering/unit-icon-config';
import {
  SEA_ZONE_ICON_CLEARANCE_PX,
  UNIT_ICON_EDGE_CLEARANCE_PX,
  UNIT_ICON_HIT_RADIUS_FACTOR,
  UNIT_PLATE_HOVER_MARGIN_PX,
} from './map-geometry.constants';

/**
 * All map coordinate conversion and click/hover hit-testing in one place:
 * screen <-> world point conversion, "what region/sea-zone/unit-icon is
 * under this point". Pure geometry — no game-state mutation, no rendering.
 */
export class MapGeometry {
  constructor(private readonly config: GameConfig) {}

  /** Converts a pointer event's client coords to a normalized (0..1) map point, accounting for pan/zoom and for which copy of the endless map it is on. */
  toWorldPoint(canvas: HTMLCanvasElement, clientX: number, clientY: number, view: ViewTransform, viewport: MapViewport): RegionPoint {
    const rect = canvas.getBoundingClientRect();
    const screenX = ((clientX - rect.left) / rect.width) * viewport.width;
    const screenY = ((clientY - rect.top) / rect.height) * viewport.height;
    const worldX = (screenX - view.panX) / view.scale;
    const worldY = (screenY - view.panY) / view.scale;
    return {
      x: wrap(worldX / this.config.mapViewBoxWidth, 1),
      y: worldY / this.config.mapViewBoxHeight,
    };
  }

  /** The flag drawn over the printed one; as a card it is wide enough to cover the printed values too. */
  flagRect(region: Region, asCard: boolean): MapRect {
    const x = region.position.x * this.config.mapViewBoxWidth;
    const y = region.position.y * this.config.mapViewBoxHeight;
    if (asCard) {
      return { x: x + REGION_CARD.left, y: y + REGION_CARD.top, width: REGION_CARD.width, height: REGION_CARD.flagHeight };
    }
    const width = this.config.hotspot.widthFraction * this.config.mapViewBoxWidth;
    const height = this.config.hotspot.heightFraction * this.config.mapViewBoxHeight;
    return { x: x - width / 2, y: y - height / 2, width, height };
  }

  /** The bar with the unit count right under the card's flag. */
  cardBarRect(region: Region): MapRect {
    const flag = this.flagRect(region, true);
    return { x: flag.x, y: flag.y + flag.height, width: flag.width, height: REGION_CARD.barHeight };
  }

  /** The region whose card is under this point; the last one drawn wins where two overlap. */
  hitTestCard(regions: readonly Region[], point: RegionPoint): Region | null {
    const spot = this.toMapPoint(point);
    return (
      [...regions]
        .reverse()
        .find((region) => contains(this.flagRect(region, true), spot) || contains(this.cardBarRect(region), spot)) ?? null
    );
  }

  /** Whether the point is on (or right next to) the plate with every unit type at this location. */
  isOnUnitPlate(
    point: RegionPoint,
    locationId: string,
    units: readonly UnitInstance[],
    regions: Readonly<Record<string, Region>>,
    seaZones: Readonly<Record<string, SeaZone>>,
    scale: number,
  ): boolean {
    const anchor = this.iconAnchorFor(locationId, regions, seaZones, scale);
    if (!anchor || units.length === 0) {
      return false;
    }
    const plate = unitClusterRect(anchor, units, scale);
    return contains(plate, this.toMapPoint(point), UNIT_PLATE_HOVER_MARGIN_PX / scale);
  }

  private toMapPoint(point: RegionPoint): MapPoint {
    return { x: point.x * this.config.mapViewBoxWidth, y: point.y * this.config.mapViewBoxHeight };
  }

  hitTestRegion(regions: readonly Region[], point: RegionPoint): Region | null {
    const halfW = this.config.hotspot.widthFraction / 2;
    const halfH = this.config.hotspot.heightFraction / 2;
    for (const region of regions) {
      const dx = Math.abs(region.position.x - point.x);
      const dy = Math.abs(region.position.y - point.y);
      if (dx <= halfW && dy <= halfH) {
        return region;
      }
    }
    return null;
  }

  hitTestSeaZone(seaZones: readonly SeaZone[], point: RegionPoint, scale: number): SeaZone | null {
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    // Matches drawSeaZoneMarker's radius exactly: the circle keeps a constant
    // on-screen size regardless of zoom, so its world-space radius shrinks
    // as scale grows — the hit test must shrink the same way or it'll accept
    // clicks well outside the visible circle when zoomed in.
    const radius = (this.config.seaZone.radiusFraction * h) / scale;
    const px = point.x * w;
    const py = point.y * h;
    for (const seaZone of seaZones) {
      const dx = seaZone.position.x * w - px;
      const dy = seaZone.position.y * h - py;
      if (Math.hypot(dx, dy) <= radius) {
        return seaZone;
      }
    }
    return null;
  }

  /**
   * Map-unit-space anchor point for a location's unit icon cluster. Land
   * regions with an explicit `iconAnchor` (see Region model) are centered
   * there exactly, no further offset — that point was hand-placed to sit
   * inside the region's landmass. Everything else falls back to a small
   * clearance below the flag box, or below the sea-zone circle.
   */
  iconAnchorFor(
    locationId: string,
    regions: Readonly<Record<string, Region>>,
    seaZones: Readonly<Record<string, SeaZone>>,
    scale: number,
  ): MapPoint | null {
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    const iconSize = UNIT_ICON_SIZE_PX / scale;
    const edgeClearance = UNIT_ICON_EDGE_CLEARANCE_PX / scale;

    const region = regions[locationId];
    if (region) {
      if (region.iconAnchor) {
        return {
          x: clampToMapEdge(region.iconAnchor.x * w, edgeClearance, w),
          y: clampToMapEdge(region.iconAnchor.y * h, edgeClearance, h),
        };
      }
      const cx = region.position.x * w;
      const cy = region.position.y * h;
      const boxHeight = this.config.hotspot.heightFraction * h;
      const clearance = this.config.hotspot.unitMarkerOffsetFraction * h;
      return {
        x: clampToMapEdge(cx, edgeClearance, w),
        y: clampToMapEdge(cy + boxHeight / 2 + clearance + iconSize / 2, edgeClearance, h),
      };
    }

    const seaZone = seaZones[locationId];
    if (seaZone) {
      const cx = seaZone.position.x * w;
      const cy = seaZone.position.y * h;
      const radius = (this.config.seaZone.radiusFraction * h) / scale;
      const clearance = SEA_ZONE_ICON_CLEARANCE_PX / scale;
      return {
        x: clampToMapEdge(cx, edgeClearance, w),
        y: clampToMapEdge(cy + radius + clearance + iconSize / 2, edgeClearance, h),
      };
    }

    return null;
  }

  /** Finds the unit-icon group under a click/pointer point, across every region and sea zone. */
  hitTestUnitIcon(
    point: RegionPoint,
    unitsByRegion: Readonly<Record<string, readonly UnitInstance[]>>,
    regions: Readonly<Record<string, Region>>,
    seaZones: Readonly<Record<string, SeaZone>>,
    scale: number,
  ): { entry: IconLayoutEntry; units: readonly UnitInstance[]; originId: string } | null {
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    const px = point.x * w;
    const py = point.y * h;
    const iconSize = UNIT_ICON_SIZE_PX / scale;
    const hitRadius = iconSize * UNIT_ICON_HIT_RADIUS_FACTOR;

    for (const [locationId, units] of Object.entries(unitsByRegion)) {
      if (units.length === 0) {
        continue;
      }
      const anchor = this.iconAnchorFor(locationId, regions, seaZones, scale);
      if (!anchor) {
        continue;
      }
      const layout = layoutUnitIcons(anchor.x, anchor.y, units, scale);
      for (const entry of layout) {
        if (Math.hypot(entry.x - px, entry.y - py) <= hitRadius) {
          return { entry, units, originId: locationId };
        }
      }
    }
    return null;
  }
}

function contains(rect: MapRect, point: MapPoint, margin = 0): boolean {
  return (
    point.x >= rect.x - margin &&
    point.x <= rect.x + rect.width + margin &&
    point.y >= rect.y - margin &&
    point.y <= rect.y + rect.height + margin
  );
}

function clampToMapEdge(value: number, clearance: number, limit: number): number {
  return Math.min(Math.max(value, clearance), limit - clearance);
}

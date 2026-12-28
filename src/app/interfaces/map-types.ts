import { UnitInstance } from '../models/unit-instance.model';

/** Current pan/zoom of the map canvas. */
export interface ViewTransform {
  readonly scale: number;
  readonly panX: number;
  readonly panY: number;
}

/**
 * The part of the screen the map is drawn on, in map units at scale 1. With
 * the map's own size next to it, so a camera can be kept over the map.
 */
export interface MapViewport {
  readonly width: number;
  readonly height: number;
  readonly mapWidth: number;
  readonly mapHeight: number;
  /** CSS pixels per map unit at scale 1. Both are the same unless the map is stretched a little to fit. */
  readonly unitX: number;
  readonly unitY: number;
  /** The scale that shows the whole map. */
  readonly minScale: number;
}

/** A finger movement for the camera to follow, in client pixels: what was at `from` is now at `to`, `factor` times as large. */
export interface TouchStep {
  readonly from: MapPoint;
  readonly to: MapPoint;
  readonly factor: number;
}

/** A one-shot request for the map to pan/zoom to a region or sea zone; `id` grows with each request. */
export interface MapFocusRequest {
  readonly id: number;
  /** A region or sea zone, or WHOLE_MAP. */
  readonly locationId: string;
}

/** A point in map-unit pixel space (0..mapViewBoxWidth/Height) — NOT the normalized 0..1 RegionPoint. */
export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** A rectangle in map-unit pixel space, from its top left corner. */
export interface MapRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Tracks an in-progress unit drag (pick up -> drop on a legal destination).
 * Usually the two destination sets are disjoint. A Submarine is the
 * intentional exception: an occupied sea zone without a Destroyer is both a
 * legal pass-through move and an attack target, so the drop opens a choice.
 */
export interface UnitDragState {
  readonly unitInstanceId: string;
  /** All matching unit instances represented by the dragged stack icon/card. */
  readonly unitInstanceIds: readonly string[];
  readonly unitId: string;
  readonly originId: string;
  readonly moveDestinations: readonly string[];
  readonly attackTargets: readonly string[];
  /** Coastal regions that would unload this embarked unit instead of moving it normally. */
  readonly unloadTargets: readonly string[];
  /** Sea-zone ids that would load this unit onto a transport there (seaZoneId -> transportId). */
  readonly loadTargets: ReadonlyMap<string, string>;
}

/**
 * One attack/casualty/cyber/deploy moment GameStore's applyEvents recorded
 * for the map to animate at regionId (ui/map/rendering/effects-renderer.ts —
 * `kind` picks which burst: 'explosion', 'glitch', or 'spawn'). `id` is a
 * monotonically increasing counter, not a GameState field: purely cosmetic,
 * so WorldMapComponent can tell which queue entries it has already turned
 * into a local ActiveMapEffect without it ever touching engine state.
 */
export interface MapEffectEvent {
  readonly id: number;
  readonly regionId: string;
  readonly kind: 'explosion' | 'glitch' | 'spawn';
}

/** One unit's plain move/attack move/naval reposition GameStore's applyEvents recorded for the map to animate as a sliding icon (ui/map/rendering/unit-move-renderer.ts) instead of popping instantly to its new region. */
export interface UnitMoveQueueEntry {
  readonly id: number;
  readonly unitInstanceId: string;
  readonly fromRegionId: string;
  readonly toRegionId: string;
}

/** Everyone who attacked from one place to another this turn. */
export interface AttackTrajectory {
  readonly fromRegionId: string;
  readonly toRegionId: string;
  readonly captured: boolean;
  readonly units: readonly UnitInstance[];
  /** The enemies they still have to beat there; empty once there is nothing left to fight. */
  readonly defenders: readonly UnitInstance[];
}

/** A missile just fired (FireMissileCommand) — queued for the map to animate a projectile from launcherRegionId to regionId (ui/map/rendering/projectile-renderer.ts). */
export interface MissileFiredQueueEntry {
  readonly id: number;
  readonly launcherRegionId: string;
  readonly regionId: string;
}

/** A region just changed hands (RegionCaptured) — queued for the map to crossfade its flag instead of swapping instantly (ui/map/rendering/flag-transition.ts). */
export interface FlagTransitionQueueEntry {
  readonly id: number;
  readonly regionId: string;
  readonly previousOwnerId: string | null;
}

/** What a recent battle left behind at a region or sea zone: fires at first, then only smoke. */
export interface BattleAftermath {
  readonly locationId: string;
  readonly stage: 'burning' | 'smoldering';
}

/** An unhappy faction's capital; the level is its rebellion level, at least 1. */
export interface CapitalUnrest {
  readonly regionId: string;
  readonly level: number;
}

/** One of the victor's cities, in map units, and the color of its owner. */
export interface Celebration {
  readonly city: MapPoint;
  readonly color: string;
}

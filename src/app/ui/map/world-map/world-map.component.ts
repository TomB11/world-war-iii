import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MapUiStore } from '../../../state/map/map-ui.store';
import { CombatStore } from '../../../state/combat/combat.store';
import { MovementStore } from '../../../state/movement/movement.store';
import { CyberAttackStore } from '../../../state/cyber/cyber-attack.store';
import { GAME_CONFIG } from '../../../config/game.config';
import { Region, RegionPoint } from '../../../models/region.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { SeaZone } from '../../../models/sea-zone.model';
import { MOVEMENT_PHASES } from '../../../core/constants/game.constants';
import { MapGeometry } from '../interaction/map-geometry';
import { MapRenderer } from '../rendering/map-renderer';
import { iconScaleAt, unitDetailAt } from '../rendering/unit-display.util';
import { IconLayoutEntry } from '../rendering/unit-icon-renderer';
import { isImageReady, loadImage } from '../rendering/ambience/ambience-images';
import { UnitIconImageCache } from '../rendering/unit-icon-images';
import { ActiveMapEffect, createMapEffect, mapEffectDurationMs } from '../rendering/effects-renderer';
import { ActiveProjectile, PROJECTILE_DURATION_MS } from '../rendering/projectile-renderer';
import { ActiveUnitMove, UNIT_MOVE_DURATION_MS } from '../rendering/unit-move-renderer';
import { MARCH_MS } from '../rendering/figures/marches.util';
import { ActiveFlagTransition, FLAG_TRANSITION_DURATION_MS } from '../rendering/flag-transition';
import { Celebration, MapPoint, MapViewport, TouchStep, UnitDragState, ViewTransform } from '../../../interfaces/map-types';
import { clamp } from '../../../core/utils/math.util';
import {
  CLICK_DRAG_THRESHOLD_PX,
  FOCUS_DURATION_MS,
  FOCUS_MAX_SCALE,
  FOCUS_MIN_SCALE,
  MAX_PREPARATION_MS,
  REVEAL_SPOT_UPRIGHT,
  REVEAL_SPOT_WIDE,
  TAP_TARGET_REACH_PX,
  TAP_TOLERANCE_PX,
  TARGETS_MARGIN_PX,
  TARGETS_MIN_SCALE,
  ZOOM_BUTTON_FACTOR,
} from './world-map.constants';
import { focusViewOn, interpolateView, refitView, viewShowing, wholeMapView } from '../interaction/focus-view.util';
import { nearestCopy, nearestView, pointInCopies } from '../interaction/map-wrap.util';
import { mapViewportFor } from '../interaction/map-viewport.util';
import { TouchGesture } from '../interaction/touch-gesture';
import { hitTestBattleMarker } from '../rendering/battle-marker-renderer';
import { isInInset } from '../rendering/ambience/day-night.util';
import { VICTORY_TOUR } from '../interaction/victory-tour.constants';
import { pickTourStops, tourViewAt } from '../interaction/victory-tour.util';
import { cityCenter } from '../rendering/landmark.util';
import { MAP_BUILDINGS } from '../rendering/map-building-catalog';
import { UnitSoundService } from '../../../services/unit-sound.service';
import { AiPlaybackStore } from '../../../state/ai-playback/ai-playback.store';
import { WHOLE_MAP } from '../../../state/ai-playback/ai-playback.constants';
import { VictoryStore } from '../../../state/victory/victory.store';
import { clampViewTransform } from '../interaction/clamp-view-transform.util';

/** Everywhere a picked up unit can go, whatever it would do there. */
function targetsOf(unit: UnitDragState): readonly string[] {
  return [...unit.attackTargets, ...unit.moveDestinations, ...unit.unloadTargets, ...unit.loadTargets.keys()];
}

function latestEventId(events: readonly { readonly id: number }[]): number {
  return events.reduce((latest, entry) => Math.max(latest, entry.id), 0);
}

/**
 * Pure rendering + input component. It never mutates game state itself —
 * every click/drag is translated into a GameStore call, which is the only
 * gateway to Command -> Engine -> State (CODING_STANDARDS.md section 3).
 *
 * This component only owns the canvas element and the pointer/pan/zoom/drag
 * state machine. Actual pixel painting lives in MapRenderer (ui/map/rendering)
 * and hit-testing/coordinate math lives in MapGeometry (ui/map/interaction) —
 * see those files to change how the map looks or how clicks are resolved.
 * Unit icon sizing lives in ui/map/rendering/unit-icon-config.ts.
 */
@Component({
  selector: 'wwiii-world-map',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './world-map.component.html',
  styleUrl: './world-map.component.scss',
})
export class WorldMapComponent implements AfterViewInit, OnDestroy {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('mapCanvas');

  /** Fires once, when the first complete picture of the map is on the canvas. */
  readonly prepared = output<void>();
  private readonly isPrepared = signal(false);
  private readonly createdAt = performance.now();

  protected readonly config = GAME_CONFIG;
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly mapUiStore = inject(MapUiStore);
  private readonly combatStore = inject(CombatStore);
  private readonly movementStore = inject(MovementStore);
  private readonly cyberAttackStore = inject(CyberAttackStore);
  protected readonly victoryStore = inject(VictoryStore);
  private readonly aiPlaybackStore = inject(AiPlaybackStore);
  private readonly unitSoundService = inject(UnitSoundService);

  private readonly geometry = new MapGeometry(this.config);
  private readonly renderer = new MapRenderer(this.config, this.geometry);
  private readonly unitIconImages = new UnitIconImageCache(() => this.redrawCurrentState());
  private readonly ambientAnimationEnabled =
    typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches;

  private context: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private mapImage: HTMLImageElement | null = null;
  private mapImageLoaded = false;
  private readonly flagImages = new Map<string, HTMLImageElement>();
  private readonly mapBuildingImages = new Map<string, HTMLImageElement>();

  /** Which part of the map the canvas shows at scale 1; follows the size of the canvas. */
  private viewport: MapViewport = mapViewportFor(
    this.config.mapViewBoxWidth,
    this.config.mapViewBoxHeight,
    this.config.mapViewBoxWidth,
    this.config.mapViewBoxHeight,
  );
  private view: ViewTransform = { scale: 1, panX: 0, panY: 0 };
  /** Camera flight in progress towards a requested capital/battle; any manual pan or zoom drops it. */
  private viewFlight: { readonly from: ViewTransform; readonly to: ViewTransform; readonly startedAt: number } | null = null;
  /** Camera tour over the victor's cities; null until the first frame of one. */
  private victoryTour: { readonly from: ViewTransform; readonly stops: readonly MapPoint[]; readonly startedAt: number } | null = null;
  /** The victor's landmark cities, the capital's first; empty while the war goes on. */
  private readonly celebrations = computed<readonly Celebration[]>(() => {
    if (this.victoryStore.victoryKey() === null) {
      return [];
    }
    const regions = this.gameCoreStore.regions();
    const factions = this.gameCoreStore.factions();
    const winnerIds = this.victoryStore.winnerIds();
    const capitalId = factions[winnerIds[0] ?? '']?.capitalRegionId;
    const { mapViewBoxWidth: width, mapViewBoxHeight: height } = this.config;
    return MAP_BUILDINGS.flatMap((building) => {
      const region = regions[building.regionId];
      const ownerId = region?.ownerId ?? null;
      return region && ownerId !== null && winnerIds.includes(ownerId)
        ? [{ city: cityCenter(region, building, width, height), color: factions[ownerId]?.color ?? '#ffffff', isCapital: region.id === capitalId }]
        : [];
    }).sort((a, b) => Number(b.isCapital) - Number(a.isCapital));
  });
  private isPointerDown = false;
  private isDragging = false;
  private suppressNextClick = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;

  private readonly touchGesture = new TouchGesture(TAP_TOLERANCE_PX);
  /** Whether the last press on the map came from a finger: a click event does not tell in every browser. */
  private isTouch = false;

  /** Set while a unit icon is being dragged; distinct from map-panning. */
  private draggingUnit: UnitDragState | null = null;
  /** Current pointer position (map-unit space) while dragging a unit, for the ghost icon. */
  private dragPointerPoint: MapPoint | null = null;
  /** Ghost position (map-unit space) for a drag that started outside the canvas, or null while the pointer is off-canvas. */
  private externalDragPointerPoint: MapPoint | null = null;
  /** Where an external drag was first seen, and whether it has left that spot; a finger that has not only tapped the card. */
  private externalDragStart: MapPoint | null = null;
  private externalDragMoved = false;
  private windowPointerMoveHandler: ((event: PointerEvent) => void) | null = null;
  private windowPointerUpHandler: ((event: PointerEvent) => void) | null = null;

  /** Currently-animating attack/casualty/cyber/deploy bursts (see ui/map/rendering/effects-renderer.ts); pruned as each one's duration elapses. */
  private activeEffects: ActiveMapEffect[] = [];
  /** Highest mapEffectEvents() id already turned into a local effect — everything at or below this id has already been spawned (events queued before this component existed, e.g. by a previous game, are treated as consumed). */
  private lastConsumedMapEffectId = latestEventId(this.mapUiStore.mapEffectEvents());
  /** Units currently sliding between regions (see ui/map/rendering/unit-move-renderer.ts). */
  private activeUnitMoves: ActiveUnitMove[] = [];
  private lastConsumedUnitMoveId = latestEventId(this.mapUiStore.unitMoveEvents());
  /** Missiles currently in flight (see ui/map/rendering/projectile-renderer.ts). */
  private activeProjectiles: ActiveProjectile[] = [];
  private lastConsumedMissileFiredId = latestEventId(this.mapUiStore.missileFiredEvents());
  /** Regions currently crossfading their flag (see ui/map/rendering/flag-transition.ts) — keyed by regionId since only the latest transition for a given region ever matters. */
  private activeFlagTransitions: Record<string, ActiveFlagTransition> = {};
  private lastConsumedFlagTransitionId = latestEventId(this.mapUiStore.flagTransitionEvents());
  /** Non-null while any animation above is running, or a contested region needs its marching-ants border kept moving: nothing else changes state frame-to-frame during those windows, so this drives its own continuous repaint loop. */
  private animationRafHandle: number | null = null;

  constructor() {
    // Redraw whenever any signal this reads changes: regions, flags,
    // selection, hover. This is the only place engine state becomes pixels.
    effect(() => {
      this.gameCoreStore.regions();
      this.gameCoreStore.regionFlagPaths();
      this.mapUiStore.selectedRegionId();
      this.mapUiStore.neighborIds();
      this.mapUiStore.hoveredRegionId();
      this.gameCoreStore.seaZones();
      this.gameCoreStore.unitsByRegion();
      this.mapUiStore.unitPanelsVisible();
      this.mapUiStore.victoryStarsShown();
      this.gameCoreStore.factions();
      this.mapUiStore.movableUnitIds();
      this.mapUiStore.contestedRegionIds();
      this.mapUiStore.missileStrikePreviews();
      this.mapUiStore.attackTrajectories();
      this.mapUiStore.battleAftermath();
      this.mapUiStore.unrestCapitals();
      this.mapUiStore.externalDrag();
      this.mapUiStore.carriedUnit();
      this.mapUiStore.pendingAction();
      this.redrawCurrentState();
      // A contested region's border animates continuously (marching ants) —
      // keep the loop alive for as long as any exist, independent of the
      // one-shot effect/move/projectile/flag queues below.
      if (this.mapUiStore.contestedRegionIds().size > 0 || this.hasPulsingTargets()) {
        this.ensureAnimationLoopRunning();
      }
    });

    // New attack/casualty/cyber/deploy moments queued by GameStore — spawn a
    // local, continuously-animating burst for each one this component hasn't
    // already consumed (ids only ever grow), and make sure the repaint loop
    // is running for as long as any of them is still live.
    effect(() => {
      const events = this.mapUiStore.mapEffectEvents();
      let spawnedAny = false;
      for (const mapEvent of events) {
        if (mapEvent.id <= this.lastConsumedMapEffectId) {
          continue;
        }
        this.activeEffects.push(createMapEffect(mapEvent.id, mapEvent.regionId, mapEvent.kind, performance.now()));
        this.lastConsumedMapEffectId = mapEvent.id;
        spawnedAny = true;
      }
      if (spawnedAny) {
        this.ensureAnimationLoopRunning();
      }
    });

    // New unit moves queued by GameStore — slide each one from its previous
    // location to its new one instead of popping instantly.
    effect(() => {
      const events = this.mapUiStore.unitMoveEvents();
      let spawnedAny = false;
      for (const moveEvent of events) {
        if (moveEvent.id <= this.lastConsumedUnitMoveId) {
          continue;
        }
        this.activeUnitMoves.push({
          id: moveEvent.id,
          unitInstanceId: moveEvent.unitInstanceId,
          fromRegionId: moveEvent.fromRegionId,
          toRegionId: moveEvent.toRegionId,
          startedAt: performance.now(),
        });
        this.lastConsumedUnitMoveId = moveEvent.id;
        spawnedAny = true;
      }
      if (spawnedAny) {
        this.ensureAnimationLoopRunning();
      }
    });

    // New missile fires queued by GameStore — animate a projectile from the
    // launcher to the battle region, timed to land with the matching
    // explosion effect RollCombatCommand/FireMissileCommand's events already
    // queued separately above.
    effect(() => {
      const events = this.mapUiStore.missileFiredEvents();
      let spawnedAny = false;
      for (const missileEvent of events) {
        if (missileEvent.id <= this.lastConsumedMissileFiredId) {
          continue;
        }
        this.activeProjectiles.push({
          id: missileEvent.id,
          launcherRegionId: missileEvent.launcherRegionId,
          targetRegionId: missileEvent.regionId,
          startedAt: performance.now(),
        });
        this.lastConsumedMissileFiredId = missileEvent.id;
        spawnedAny = true;
      }
      if (spawnedAny) {
        this.ensureAnimationLoopRunning();
      }
    });

    // New region captures queued by GameStore — crossfade that region's flag
    // instead of swapping it instantly.
    effect(() => {
      const events = this.mapUiStore.flagTransitionEvents();
      let spawnedAny = false;
      for (const flagEvent of events) {
        if (flagEvent.id <= this.lastConsumedFlagTransitionId) {
          continue;
        }
        this.activeFlagTransitions = {
          ...this.activeFlagTransitions,
          [flagEvent.regionId]: {
            id: flagEvent.id,
            regionId: flagEvent.regionId,
            previousOwnerId: flagEvent.previousOwnerId,
            startedAt: performance.now(),
          },
        };
        this.lastConsumedFlagTransitionId = flagEvent.id;
        spawnedAny = true;
      }
      if (spawnedAny) {
        this.ensureAnimationLoopRunning();
      }
    });

    // The start of a human's turn or an unresolved battle asks for the camera;
    // the first flight waits until the map can be seen.
    effect(() => {
      const request = this.mapUiStore.focusRequest();
      if (request && this.isPrepared()) {
        this.flyTo(request.locationId);
      }
    });

    // A tapped unit waits for a tap on one of its targets, so they should all be in sight.
    effect(() => {
      const carried = this.mapUiStore.carriedUnit();
      if (carried) {
        untracked(() => this.showTargetsOf(carried));
      }
    });

    // A drag that started in another component (e.g. a unit card in
    // RegionInfoPanelComponent) has no canvas pointer capture to keep
    // delivering move/up events, so this component takes over tracking at
    // the window level for as long as GameStore reports one in progress.
    effect(() => {
      if (this.mapUiStore.externalDrag()) {
        this.attachExternalDragListeners();
      } else {
        this.detachExternalDragListeners();
      }
    });
  }

  ngAfterViewInit(): void {
    this.context = this.canvasRef().nativeElement.getContext('2d');
    this.resizeObserver = new ResizeObserver(() => this.syncCanvasResolution());
    this.resizeObserver.observe(this.canvasRef().nativeElement);
    this.syncCanvasResolution();
    this.loadMapImage();
    this.ensureAnimationLoopRunning();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.detachExternalDragListeners();
    if (this.animationRafHandle !== null) {
      cancelAnimationFrame(this.animationRafHandle);
    }
  }

  private flyTo(locationId: string): void {
    if (locationId === WHOLE_MAP) {
      this.startFlight(wholeMapView(this.viewport));
      return;
    }
    const point = untracked(() => this.mapPointOf(locationId));
    if (point) {
      this.startFlight(focusViewOn(point, clamp(this.view.scale, FOCUS_MIN_SCALE, FOCUS_MAX_SCALE), this.viewport));
    }
  }

  /** The middle of a region or sea zone in map units. */
  private mapPointOf(locationId: string): MapPoint | null {
    const position = (this.gameCoreStore.regions()[locationId] ?? this.gameCoreStore.seaZones()[locationId])?.position;
    return position ? { x: position.x * this.config.mapViewBoxWidth, y: position.y * this.config.mapViewBoxHeight } : null;
  }

  /** Backs the camera off as far as needed to see where the unit can go. */
  private showTargetsOf(unit: UnitDragState): void {
    const points = [unit.originId, ...targetsOf(unit)].flatMap((id) => this.mapPointOf(id) ?? []);
    const margin = TARGETS_MARGIN_PX / this.viewport.unitX;
    const view = viewShowing(points, this.view, this.viewport, margin, TARGETS_MIN_SCALE);
    if (view !== this.view) {
      this.startFlight(view);
    }
  }

  /** On a small screen the panel of a tapped location can cover the location itself; this moves it out from under. */
  private revealLocation(locationId: string): void {
    // Two frames later the panel is there.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const point = this.mapPointOf(locationId);
        if (!point || this.mapUiStore.selectedRegionId() !== locationId) {
          return;
        }
        const rect = this.canvasRef().nativeElement.getBoundingClientRect();
        const x = nearestCopy(point.x, (this.viewport.width / 2 - this.view.panX) / this.view.scale, this.viewport.mapWidth);
        const clientX = rect.left + (x * this.view.scale + this.view.panX) * this.viewport.unitX;
        const clientY = rect.top + (point.y * this.view.scale + this.view.panY) * this.viewport.unitY;
        if (!this.isMapVisibleAt(clientX, clientY)) {
          const spot = this.viewport.height > this.viewport.width ? REVEAL_SPOT_UPRIGHT : REVEAL_SPOT_WIDE;
          this.startFlight(focusViewOn(point, this.view.scale, this.viewport, spot));
        }
      }),
    );
  }

  /** The map is endless sideways, so the camera takes the short way around. */
  private startFlight(destination: ViewTransform): void {
    const to = nearestView(destination, this.view, this.viewport);
    if (this.ambientAnimationEnabled) {
      this.viewFlight = { from: this.view, to, startedAt: performance.now() };
      this.ensureAnimationLoopRunning();
    } else {
      this.view = to;
      untracked(() => this.redrawCurrentState());
    }
  }

  /** While AI turns are shown, the camera keeps up with their playback speed. */
  private flightSpeed(): number {
    return this.aiPlaybackStore.isPlaying() ? this.aiPlaybackStore.speed() : 1;
  }

  private advanceViewFlight(now: number): void {
    if (!this.viewFlight) {
      return;
    }
    const progress = clamp(((now - this.viewFlight.startedAt) * this.flightSpeed()) / FOCUS_DURATION_MS, 0, 1);
    this.view = interpolateView(this.viewFlight.from, this.viewFlight.to, progress);
    if (progress >= 1) {
      this.viewFlight = null;
    }
  }

  private advanceVictoryTour(now: number): void {
    if (!this.victoryStore.isTouring()) {
      this.victoryTour = null;
      return;
    }
    this.victoryTour ??= {
      from: this.view,
      // The insets are maps of their own: flying there would cross half the ocean.
      stops: pickTourStops(this.celebrations().map(({ city }) => city).filter((city) => !isInInset(city)), VICTORY_TOUR.stops),
      startedAt: now,
    };
    const { from, stops, startedAt } = this.victoryTour;
    const view = tourViewAt(from, stops, now - startedAt, this.viewport);
    if (view) {
      this.viewFlight = null;
      this.view = view;
    } else {
      this.victoryStore.finishTour();
    }
  }

  protected resetView(): void {
    this.viewFlight = null;
    this.view = wholeMapView(this.viewport);
    this.redrawCurrentState();
  }

  protected zoomIn(): void {
    this.zoomFromButton(ZOOM_BUTTON_FACTOR);
  }

  protected zoomOut(): void {
    this.zoomFromButton(1 / ZOOM_BUTTON_FACTOR);
  }

  private zoomFromButton(factor: number): void {
    const rect = this.canvasRef().nativeElement.getBoundingClientRect();
    const middle = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    // From where a flight still under way is going, so quick presses add up.
    this.startFlight(this.viewAfter({ from: middle, to: middle, factor }, this.viewFlight?.to ?? this.view));
  }

  /** The view after what is under `from` (client pixels) moves to `to` and is magnified by `factor`. */
  private viewAfter({ from, to, factor }: TouchStep, view: ViewTransform): ViewTransform {
    const rect = this.canvasRef().nativeElement.getBoundingClientRect();
    const toViewport = (point: MapPoint): MapPoint => ({
      x: ((point.x - rect.left) / rect.width) * this.viewport.width,
      y: ((point.y - rect.top) / rect.height) * this.viewport.height,
    });
    const start = toViewport(from);
    const end = toViewport(to);
    const scale = clamp(view.scale * factor, this.viewport.minScale, this.config.zoom.max);
    return clampViewTransform(
      {
        scale,
        panX: end.x - ((start.x - view.panX) / view.scale) * scale,
        panY: end.y - ((start.y - view.panY) / view.scale) * scale,
      },
      this.viewport,
    );
  }

  protected onCanvasClick(event: MouseEvent): void {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }

    if (this.mapUiStore.carriedUnit()) {
      this.placeCarriedUnit(event);
      return;
    }

    // An armed deploy/unload (GameStore.armDeployUnit/armUnloadUnit) takes
    // over the very next canvas click, wherever it lands — a hit on one of
    // its highlighted destinations commits the action, anything else just
    // cancels it quietly (see resolvePendingActionAt).
    const pendingAction = this.mapUiStore.pendingAction();
    if (pendingAction) {
      const clickedId = this.targetAt(event, pendingAction.destinations);
      if (!this.cyberAttackStore.resolvePendingActionAt(clickedId)) {
        this.movementStore.resolvePendingActionAt(clickedId);
      }
      return;
    }

    const point = this.toWorldPoint(event.clientX, event.clientY);
    const locationId = this.locationAt(point);
    const clickedUnit = this.unitIconAt(point);
    if (clickedUnit) {
      this.unitSoundService.play(clickedUnit.entry.unitId);
    }

    // During the Attack Phase, only regions/sea zones with a pending battle
    // respond to clicks — clicking one opens the combat board; everything
    // else on the map (other regions, sea zones, empty space) is a no-op,
    // since there's nothing to select or move (PROJECT_RULES.md sections 9-14).
    if (this.gameCoreStore.state()?.phase === 'attack') {
      const iconView = { ...this.view, scale: iconScaleAt(this.view.scale) };
      const markedBattleId = this.firstHit(point, (spot) => hitTestBattleMarker(this.contestedLocations(), spot, iconView, this.config));
      if (markedBattleId) {
        this.combatStore.openCombat(markedBattleId);
        return;
      }
      if (locationId !== null && this.mapUiStore.contestedRegionIds().has(locationId)) {
        this.combatStore.openCombat(locationId);
      }
      return;
    }

    if (this.isTouch && this.carryUnitAt(point)) {
      return;
    }
    if (locationId !== null) {
      this.mapUiStore.selectRegion(locationId);
      if (this.isTouch) {
        this.revealLocation(locationId);
      }
      return;
    }
    this.mapUiStore.clearSelection();
  }

  /** A tap on an own unit that can go somewhere picks it up; the next tap says where to. */
  private carryUnitAt(point: RegionPoint): boolean {
    const unit = this.tryPickUpUnit(point);
    if (!unit || targetsOf(unit).length === 0) {
      return false;
    }
    this.mapUiStore.carryUnit(unit);
    return true;
  }

  /** The tap after a unit was picked up: on a target it goes there, on another own unit that one is taken instead, elsewhere it is put back. */
  private placeCarriedUnit(event: MouseEvent): void {
    const unit = this.mapUiStore.carriedUnit();
    if (!unit) {
      return;
    }
    const targets = targetsOf(unit);
    const targetId = this.targetAt(event, targets);
    this.mapUiStore.putDownUnit();
    if (targetId !== null && targets.includes(targetId)) {
      this.movementStore.resolveUnitDrop(unit, targetId);
      return;
    }
    this.carryUnitAt(this.toWorldPoint(event.clientX, event.clientY));
  }

  /** The location under the pointer. A finger that hits none reaches the nearest one next to it, if that is one of the `targets`. */
  private targetAt({ clientX, clientY }: MouseEvent, targets: readonly string[]): string | null {
    const hitId = this.hitTestAt(clientX, clientY);
    if (!this.isTouch || hitId !== null) {
      return hitId;
    }
    const world = this.toWorldPoint(clientX, clientY);
    const x = world.x * this.config.mapViewBoxWidth;
    const y = world.y * this.config.mapViewBoxHeight;
    let nearest: { id: string | null; distance: number } = { id: null, distance: TAP_TARGET_REACH_PX / (this.view.scale * this.viewport.unitX) };
    for (const id of [...Object.keys(this.gameCoreStore.regions()), ...Object.keys(this.gameCoreStore.seaZones())]) {
      const point = this.mapPointOf(id);
      const distance = point ? Math.hypot(nearestCopy(point.x, x, this.viewport.mapWidth) - x, point.y - y) : Infinity;
      if (distance <= nearest.distance) {
        nearest = { id, distance };
      }
    }
    return nearest.id !== null && targets.includes(nearest.id) ? nearest.id : null;
  }

  protected onCanvasWheel(event: WheelEvent): void {
    event.preventDefault();
    this.viewFlight = null;
    const pointer = { x: event.clientX, y: event.clientY };
    const factor = Math.exp(-event.deltaY * this.config.zoom.step);
    this.view = this.viewAfter({ from: pointer, to: pointer, factor }, this.view);
    this.redrawCurrentState();
  }

  /**
   * Fingers only move the camera; units are moved by tapping them and then a
   * target (see onCanvasClick), as a finger on a unit may just as well pan.
   * With a mouse or a pen, only the primary button grabs anything.
   */
  protected onPointerDown(event: PointerEvent): void {
    this.isTouch = event.pointerType === 'touch';
    if (this.isTouch) {
      this.suppressNextClick = false;
      this.viewFlight = null;
      this.touchGesture.down(event.pointerId, { x: event.clientX, y: event.clientY });
      this.setPointerCaptureSafely(event.pointerId);
      return;
    }
    if (!event.isPrimary || event.button !== 0) {
      return;
    }
    // A click swallowed after a drag may never have come, e.g. when the drag ended over a panel.
    this.suppressNextClick = false;
    this.viewFlight = null;
    const point = this.toWorldPoint(event.clientX, event.clientY);
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
    const pickup = this.tryPickUpUnit(point);
    if (pickup) {
      this.draggingUnit = pickup;
      // Heard for a plain click and for a drag alike.
      this.unitSoundService.play(pickup.unitId);
      this.dragPointerPoint = { x: point.x * this.config.mapViewBoxWidth, y: point.y * this.config.mapViewBoxHeight };
      this.setPointerCaptureSafely(event.pointerId);
      this.canvasRef().nativeElement.classList.add('unit-dragging');
      this.redrawCurrentState();
      if (this.hasPulsingTargets()) {
        this.ensureAnimationLoopRunning();
      }
      return;
    }

    this.isPointerDown = true;
    this.isDragging = false;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.setPointerCaptureSafely(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      const step = this.touchGesture.move(event.pointerId, { x: event.clientX, y: event.clientY });
      if (step) {
        this.view = this.viewAfter(step, this.view);
        this.redrawCurrentState();
      }
      return;
    }
    if (!event.isPrimary) {
      return;
    }
    if (this.draggingUnit) {
      const point = this.toWorldPoint(event.clientX, event.clientY);
      this.dragPointerPoint = { x: point.x * this.config.mapViewBoxWidth, y: point.y * this.config.mapViewBoxHeight };
      this.redrawCurrentState();
      return;
    }

    if (!this.isPointerDown) {
      const point = this.toWorldPoint(event.clientX, event.clientY);
      this.mapUiStore.setHovered(this.locationAt(point));
      return;
    }

    const movedX = event.clientX - this.pointerDownX;
    const movedY = event.clientY - this.pointerDownY;
    if (!this.isDragging && Math.hypot(movedX, movedY) > CLICK_DRAG_THRESHOLD_PX) {
      this.isDragging = true;
      this.canvasRef().nativeElement.classList.add('is-panning');
    }

    if (this.isDragging) {
      const from = { x: this.lastPointerX, y: this.lastPointerY };
      this.view = this.viewAfter({ from, to: { x: event.clientX, y: event.clientY }, factor: 1 }, this.view);
      this.redrawCurrentState();
    }

    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.suppressNextClick = this.touchGesture.up(event.pointerId);
      return;
    }
    if (!event.isPrimary) {
      return;
    }
    if (this.draggingUnit) {
      const moved = Math.hypot(event.clientX - this.pointerDownX, event.clientY - this.pointerDownY);
      if (moved > CLICK_DRAG_THRESHOLD_PX) {
        this.movementStore.resolveUnitDrop(this.draggingUnit, this.dropTargetAt(event));
      } else {
        // A plain click on a unit is a click on its location, not a drag.
        this.mapUiStore.selectRegion(this.draggingUnit.originId);
      }
      this.draggingUnit = null;
      this.dragPointerPoint = null;
      this.suppressNextClick = true;
      this.canvasRef().nativeElement.classList.remove('unit-dragging');
      this.releasePointerCaptureSafely(event.pointerId);
      this.redrawCurrentState();
      return;
    }

    this.isPointerDown = false;
    this.suppressNextClick = this.isDragging;
    this.isDragging = false;
    this.canvasRef().nativeElement.classList.remove('is-panning');
    this.releasePointerCaptureSafely(event.pointerId);
  }

  /** The browser took the pointer over (a system gesture, a lost touch): whatever was being dragged stays where it was. */
  protected onPointerCancel(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.suppressNextClick = this.touchGesture.up(event.pointerId);
      return;
    }
    if (!event.isPrimary) {
      return;
    }
    this.isPointerDown = false;
    this.isDragging = false;
    this.canvasRef().nativeElement.classList.remove('is-panning');
    this.dropDraggedUnit();
  }

  protected onPointerLeave(event: PointerEvent): void {
    if (!event.isPrimary) {
      return;
    }
    this.dropDraggedUnit();
    this.mapUiStore.setHovered(null);
  }

  /** Lets go of a unit picked up on the map without moving it. */
  private dropDraggedUnit(): void {
    if (this.draggingUnit) {
      this.draggingUnit = null;
      this.dragPointerPoint = null;
      this.canvasRef().nativeElement.classList.remove('unit-dragging');
      this.redrawCurrentState();
    }
  }

  /**
   * Picks up one of the active player's own units under the pointer, if
   * any — only during a movement phase (Attack Moves or Tactical Moves),
   * only a unit with moves remaining and not currently embarked. During
   * Attack Moves the unit gets both plain move destinations and attack
   * targets (entering an enemy region is the "combat move"); during
   * Tactical Moves it gets move destinations only (friendly territory).
   * Returns the drag state or null if nothing pickable is there.
   */
  private tryPickUpUnit(point: RegionPoint): UnitDragState | null {
    if (!this.mapUiStore.unitPanelsVisible()) {
      return null;
    }
    const state = this.gameCoreStore.state();
    if (!state || !MOVEMENT_PHASES.includes(state.phase)) {
      return null;
    }
    const hit = this.unitIconAt(point);
    if (!hit) {
      return null;
    }
    const candidates = hit.units.filter(
      (unit) =>
        unit.ownerId === state.activePlayerId &&
        hit.entry.instanceIds.includes(unit.id) &&
        unit.transportedBy === null &&
        unit.movesRemaining > 0,
    );
    const candidate = this.movementStore.leadUnitOf(candidates);
    if (!candidate) {
      return null;
    }
    const moveDestinations = this.movementStore.legalMoveDestinations(candidate.id);
    const attackTargets =
      state.phase === 'attackMoves' ? this.movementStore.legalAttackTargets(candidate.id) : [];
    const loadTargets = new Map<string, string>();
    for (const target of this.movementStore.loadableTransportTargets(candidate.id)) {
      loadTargets.set(target.seaZoneId, target.transportId);
    }
    return {
      unitInstanceId: candidate.id,
      unitInstanceIds: candidates.map((unit) => unit.id),
      unitId: candidate.unitId,
      originId: hit.originId,
      moveDestinations,
      attackTargets,
      unloadTargets: [],
      loadTargets,
    };
  }

  /** The unit type drawn under this point, whoever it belongs to. */
  private unitIconAt(
    point: RegionPoint,
  ): { entry: IconLayoutEntry; units: readonly UnitInstance[]; originId: string } | null {
    if (!this.mapUiStore.unitPanelsVisible()) {
      return null;
    }
    // Zoomed out, only the unfolded location has icons to grab.
    const expandedId = this.expandedLocationId();
    const unitsByRegion = this.gameCoreStore.unitsByRegion();
    const shownUnits =
      unitDetailAt(this.view.scale) === 'full'
        ? unitsByRegion
        : expandedId === null
          ? {}
          : { [expandedId]: unitsByRegion[expandedId] ?? [] };
    return this.firstHit(point, (spot) =>
      this.geometry.hitTestUnitIcon(
        spot,
        shownUnits,
        this.gameCoreStore.regions(),
        this.gameCoreStore.seaZones(),
        iconScaleAt(this.view.scale),
      ),
    );
  }

  /** Whether the map itself is what the player sees at this client-space point, not a panel lying over it. */
  private isMapVisibleAt(clientX: number, clientY: number): boolean {
    return document.elementFromPoint(clientX, clientY) === this.canvasRef().nativeElement;
  }

  /** Where a unit let go here lands. Null over a panel or off the map, so dropping it there cancels the move. */
  private dropTargetAt({ clientX, clientY }: PointerEvent): string | null {
    return this.isMapVisibleAt(clientX, clientY) ? this.hitTestAt(clientX, clientY) : null;
  }

  /** Resolves a client-space point to whichever region or sea zone (if any) is under it. */
  private hitTestAt(clientX: number, clientY: number): string | null {
    return this.locationAt(this.toWorldPoint(clientX, clientY));
  }

  /** What `test` finds at this point, or reaching over the edge from the copy of the map next to it. */
  private firstHit<Hit>(point: RegionPoint, test: (spot: RegionPoint) => Hit | null): Hit | null {
    for (const spot of pointInCopies(point)) {
      const hit = test(spot);
      if (hit !== null) {
        return hit;
      }
    }
    return null;
  }

  /** The region or sea zone drawn under this point: an unfolded unit plate first, then flags or cards, then sea circles. */
  private locationAt(point: RegionPoint): string | null {
    const regionsById = this.gameCoreStore.regions();
    const seaZonesById = this.gameCoreStore.seaZones();
    const scale = iconScaleAt(this.view.scale);
    const expandedId = this.expandedLocationId();
    if (expandedId !== null) {
      const units = this.gameCoreStore.unitsByRegion()[expandedId] ?? [];
      if (pointInCopies(point).some((spot) => this.geometry.isOnUnitPlate(spot, expandedId, units, regionsById, seaZonesById, scale))) {
        return expandedId;
      }
    }
    const regions = Object.values(regionsById);
    const hasCards = unitDetailAt(scale) === 'token' && this.mapUiStore.unitPanelsVisible();
    const region = this.firstHit(point, (spot) =>
      hasCards ? this.geometry.hitTestCard(regions, spot) : this.geometry.hitTestRegion(regions, spot),
    );
    const seaZones = Object.values(seaZonesById);
    return region?.id ?? this.firstHit(point, (spot) => this.geometry.hitTestSeaZone(seaZones, spot, scale))?.id ?? null;
  }

  /**
   * The location shown with all its unit types although the map is zoomed
   * out: the one under the pointer, else the selected one. None while a
   * target is being picked, when its plate would cover the neighbors.
   */
  private expandedLocationId(): string | null {
    if (
      !this.mapUiStore.unitPanelsVisible() ||
      unitDetailAt(this.view.scale) === 'full' ||
      this.draggingUnit !== null ||
      this.mapUiStore.externalDrag() !== null ||
      this.mapUiStore.carriedUnit() !== null ||
      this.mapUiStore.pendingAction() !== null
    ) {
      return null;
    }
    return this.mapUiStore.hoveredRegionId() ?? this.mapUiStore.selectedRegionId();
  }

  private attachExternalDragListeners(): void {
    if (this.windowPointerMoveHandler) {
      return;
    }
    this.windowPointerMoveHandler = (event: PointerEvent): void => {
      if (!event.isPrimary) {
        return;
      }
      this.externalDragStart ??= { x: event.clientX, y: event.clientY };
      this.externalDragMoved ||=
        Math.hypot(event.clientX - this.externalDragStart.x, event.clientY - this.externalDragStart.y) > TAP_TOLERANCE_PX;
      if (this.isMapVisibleAt(event.clientX, event.clientY)) {
        const point = this.toWorldPoint(event.clientX, event.clientY);
        this.externalDragPointerPoint = {
          x: point.x * this.config.mapViewBoxWidth,
          y: point.y * this.config.mapViewBoxHeight,
        };
        this.mapUiStore.setHovered(this.hitTestAt(event.clientX, event.clientY));
      } else {
        this.externalDragPointerPoint = null;
        this.mapUiStore.setHovered(null);
      }
      this.redrawCurrentState();
    };
    this.windowPointerUpHandler = (event: PointerEvent): void => {
      if (!event.isPrimary) {
        return;
      }
      const tapped = this.mapUiStore.externalDrag();
      if (event.type === 'pointerup' && event.pointerType === 'touch' && !this.externalDragMoved && tapped) {
        this.mapUiStore.endExternalDrag();
        if (targetsOf(tapped).length > 0) {
          this.mapUiStore.carryUnit(tapped);
          // The card is gone by the time this tap becomes a click, which then lands on the map.
          this.suppressNextClick = true;
        }
        return;
      }
      this.movementStore.resolveExternalDrop(event.type === 'pointercancel' ? null : this.dropTargetAt(event));
      this.mapUiStore.setHovered(null);
    };
    window.addEventListener('pointermove', this.windowPointerMoveHandler);
    window.addEventListener('pointerup', this.windowPointerUpHandler);
    window.addEventListener('pointercancel', this.windowPointerUpHandler);
  }

  private detachExternalDragListeners(): void {
    if (this.windowPointerMoveHandler) {
      window.removeEventListener('pointermove', this.windowPointerMoveHandler);
      this.windowPointerMoveHandler = null;
    }
    if (this.windowPointerUpHandler) {
      window.removeEventListener('pointerup', this.windowPointerUpHandler);
      window.removeEventListener('pointercancel', this.windowPointerUpHandler);
      this.windowPointerUpHandler = null;
    }
    this.externalDragPointerPoint = null;
    this.externalDragStart = null;
    this.externalDragMoved = false;
  }

  /** setPointerCapture can throw NotFoundError if the pointer session is already gone; that's never fatal here. */
  private setPointerCaptureSafely(pointerId: number): void {
    try {
      this.canvasRef().nativeElement.setPointerCapture(pointerId);
    } catch {
      // Pointer capture is a best-effort UX nicety (keeps drag events flowing
      // if the cursor leaves the canvas); losing it just means those events
      // might not fire, which onPointerLeave already handles gracefully.
    }
  }

  private releasePointerCaptureSafely(pointerId: number): void {
    try {
      this.canvasRef().nativeElement.releasePointerCapture(pointerId);
    } catch {
      // See setPointerCaptureSafely.
    }
  }

  private loadMapImage(): void {
    const image = loadImage(this.config.mapImagePath);
    this.mapImage = image;
    if (isImageReady(image)) {
      this.mapImageLoaded = true;
      return;
    }
    image.onload = (): void => {
      this.mapImageLoaded = true;
      this.redrawCurrentState();
    };
    image.onerror = (): void => {
      // eslint-disable-next-line no-console
      console.error(`[WorldMap] Failed to load map image at ${this.config.mapImagePath}`);
    };
  }

  /**
   * Keeps repainting while ambient motion or a transient/effect animation is
   * active. Reduced-motion users stop the loop once the one-shot queues and
   * contested-region highlights are finished.
   */
  private ensureAnimationLoopRunning(): void {
    if (this.animationRafHandle !== null) {
      return;
    }
    const tick = (): void => {
      const now = performance.now();
      this.advanceViewFlight(now);
      this.advanceVictoryTour(now);
      this.activeEffects = this.activeEffects.filter((effect) => now - effect.startedAt <= mapEffectDurationMs(effect.kind));
      const moveDuration = this.ambientAnimationEnabled ? MARCH_MS : UNIT_MOVE_DURATION_MS;
      this.activeUnitMoves = this.activeUnitMoves.filter((move) => now - move.startedAt <= moveDuration);
      this.activeProjectiles = this.activeProjectiles.filter((p) => now - p.startedAt <= PROJECTILE_DURATION_MS);
      this.activeFlagTransitions = Object.fromEntries(
        Object.entries(this.activeFlagTransitions).filter(([, t]) => now - t.startedAt <= FLAG_TRANSITION_DURATION_MS),
      );
      this.redrawCurrentState();
      this.reportWhenPrepared(now);
      const stillAnimating =
        !this.isPrepared() ||
        this.activeEffects.length > 0 ||
        this.activeUnitMoves.length > 0 ||
        this.activeProjectiles.length > 0 ||
        Object.keys(this.activeFlagTransitions).length > 0 ||
        this.mapUiStore.contestedRegionIds().size > 0 ||
        this.hasPulsingTargets() ||
        this.ambientAnimationEnabled;
      this.animationRafHandle = stillAnimating ? requestAnimationFrame(tick) : null;
    };
    this.animationRafHandle = requestAnimationFrame(tick);
  }

  private reportWhenPrepared(frameStartedAt: number): void {
    if (this.isPrepared()) {
      return;
    }
    const isComplete = this.mapImageLoaded && this.renderer.isCompleteSince(frameStartedAt);
    if (isComplete || frameStartedAt - this.createdAt > MAX_PREPARATION_MS) {
      this.renderer.finishPreparing();
      this.isPrepared.set(true);
      this.prepared.emit();
    }
  }

  /** Drag/placement targets, attack arrows and missile arcs are animated (see MapRenderer's target highlights, drawAttackTrajectory and drawMissileTrajectory), which needs the repaint loop. */
  private hasPulsingTargets(): boolean {
    const drag = this.draggingUnit ?? this.mapUiStore.externalDrag() ?? this.mapUiStore.carriedUnit();
    if (drag !== null && targetsOf(drag).length > 0) {
      return true;
    }
    if ((this.mapUiStore.pendingAction()?.destinations.length ?? 0) > 0) {
      return true;
    }
    return this.mapUiStore.attackTrajectories().length > 0 || this.mapUiStore.missileStrikePreviews().length > 0;
  }

  /** Every region/sea zone with an unresolved battle, for the battle markers and their hit-testing. */
  private contestedLocations(): readonly (Region | SeaZone)[] {
    const regions = this.gameCoreStore.regions();
    const seaZones = this.gameCoreStore.seaZones();
    return [...this.mapUiStore.contestedRegionIds()].flatMap((id) => regions[id] ?? seaZones[id] ?? []);
  }

  private redrawCurrentState(): void {
    const context = this.context;
    if (!context) {
      return;
    }
    const regionsById = this.gameCoreStore.regions();
    const seaZonesById = this.gameCoreStore.seaZones();
    const unitCatalog = this.gameCoreStore.units();
    const draggingUnit = this.draggingUnit ?? this.mapUiStore.externalDrag() ?? this.mapUiStore.carriedUnit();
    const dragPointerPoint = this.draggingUnit ? this.dragPointerPoint : this.externalDragPointerPoint;
    this.renderer.draw({
      context,
      view: this.view,
      viewWidth: this.viewport.width,
      mapImage: this.mapImage,
      mapImageLoaded: this.mapImageLoaded,
      regions: Object.values(regionsById),
      regionsById,
      flagPaths: this.gameCoreStore.regionFlagPaths(),
      victoryStarsShown: this.mapUiStore.victoryStarsShown(),
      selectedId: this.mapUiStore.selectedRegionId(),
      neighborIds: this.mapUiStore.neighborIds(),
      hoveredId: this.mapUiStore.hoveredRegionId(),
      seaZones: Object.values(seaZonesById),
      seaZonesById,
      unitsByRegion: this.gameCoreStore.unitsByRegion(),
      unitPanelsVisible: this.mapUiStore.unitPanelsVisible(),
      expandedLocationId: this.expandedLocationId(),
      unitCategoryOf: (unitId) => unitCatalog[unitId]?.category,
      factions: this.gameCoreStore.factions(),
      draggingUnit,
      dragPointerPoint,
      pendingActionTargets: this.mapUiStore.pendingAction()?.destinations ?? [],
      activePlayerId: this.gameCoreStore.activePlayer()?.id ?? null,
      movableUnitIds: this.mapUiStore.movableUnitIds(),
      contestedRegionIds: this.mapUiStore.contestedRegionIds(),
      contestedLocations: this.contestedLocations(),
      missileStrikePreviews: this.mapUiStore.missileStrikePreviews(),
      attackTrajectories: this.mapUiStore.attackTrajectories(),
      activeEffects: this.activeEffects,
      activeProjectiles: this.activeProjectiles,
      activeUnitMoves: this.activeUnitMoves,
      activeFlagTransitions: this.activeFlagTransitions,
      battleAftermath: this.mapUiStore.battleAftermath(),
      unrestCapitals: this.mapUiStore.unrestCapitals(),
      celebrations: this.celebrations(),
      ambientAnimationEnabled: this.ambientAnimationEnabled,
      coveredByBattle: this.combatStore.combatRegionId() !== null,
      now: performance.now(),
      getFlagImage: (path) => this.getFlagImage(path),
      getMapBuildingImage: (path) => this.getMapBuildingImage(path),
      getUnitIcon: (unitId, ownerId, color) => this.unitIconImages.getTintedIcon(unitId, ownerId, color),
    });
  }

  private syncCanvasResolution(): void {
    const canvas = this.canvasRef().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const displayWidth = canvas.clientWidth || this.config.mapViewBoxWidth;
    const displayHeight = canvas.clientHeight || this.config.mapViewBoxHeight;
    canvas.width = Math.round(displayWidth * dpr);
    canvas.height = Math.round(displayHeight * dpr);
    const before = this.viewport;
    const after = mapViewportFor(displayWidth, displayHeight, this.config.mapViewBoxWidth, this.config.mapViewBoxHeight);
    this.viewport = after;
    this.view = refitView(this.view, before, after);
    if (this.viewFlight) {
      const { from, to, startedAt } = this.viewFlight;
      const start = refitView(from, before, after);
      this.viewFlight = { from: start, to: nearestView(refitView(to, before, after), start, after), startedAt };
    }
    if (this.victoryTour) {
      this.victoryTour = { ...this.victoryTour, from: refitView(this.victoryTour.from, before, after) };
    }
    this.context?.setTransform(canvas.width / after.width, 0, 0, canvas.height / after.height, 0, 0);
    this.redrawCurrentState();
  }

  private toWorldPoint(clientX: number, clientY: number): RegionPoint {
    return this.geometry.toWorldPoint(this.canvasRef().nativeElement, clientX, clientY, this.view, this.viewport);
  }

  /** Returns a cached, already-loading-or-loaded Image for a flag asset path. */
  private getFlagImage(path: string): HTMLImageElement {
    const cached = this.flagImages.get(path);
    if (cached) {
      return cached;
    }
    const image = loadImage(path);
    image.onload = (): void => this.redrawCurrentState();
    this.flagImages.set(path, image);
    return image;
  }

  private getMapBuildingImage(path: string): HTMLImageElement {
    const cached = this.mapBuildingImages.get(path);
    if (cached) {
      return cached;
    }
    const image = loadImage(path);
    image.onload = (): void => this.redrawCurrentState();
    image.onerror = (): void => {
      // eslint-disable-next-line no-console
      console.error(`[WorldMap] Failed to load map building at ${path}`);
    };
    this.mapBuildingImages.set(path, image);
    return image;
  }
}

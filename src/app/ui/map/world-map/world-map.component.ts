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
import { unitDetailAt } from '../rendering/unit-display.util';
import { IconLayoutEntry } from '../rendering/unit-icon-renderer';
import { isImageReady, loadImage } from '../rendering/ambience/ambience-images';
import { UnitIconImageCache } from '../rendering/unit-icon-images';
import { ActiveMapEffect, createMapEffect, mapEffectDurationMs } from '../rendering/effects-renderer';
import { ActiveProjectile, PROJECTILE_DURATION_MS } from '../rendering/projectile-renderer';
import { ActiveUnitMove, UNIT_MOVE_DURATION_MS } from '../rendering/unit-move-renderer';
import { MARCH_MS } from '../rendering/figures/marches.util';
import { ActiveFlagTransition, FLAG_TRANSITION_DURATION_MS } from '../rendering/flag-transition';
import { Celebration, MapPoint, UnitDragState, ViewTransform } from '../../../interfaces/map-types';
import { clamp } from '../../../core/utils/math.util';
import { CLICK_DRAG_THRESHOLD_PX, FOCUS_DURATION_MS, FOCUS_MAX_SCALE, FOCUS_MIN_SCALE, MAX_PREPARATION_MS } from './world-map.constants';
import { focusViewOn, interpolateView } from '../interaction/focus-view.util';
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

  /** Set while a unit icon is being dragged; distinct from map-panning. */
  private draggingUnit: UnitDragState | null = null;
  /** Current pointer position (map-unit space) while dragging a unit, for the ghost icon. */
  private dragPointerPoint: MapPoint | null = null;
  /** Ghost position (map-unit space) for a drag that started outside the canvas, or null while the pointer is off-canvas. */
  private externalDragPointerPoint: MapPoint | null = null;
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
      this.startFlight({ scale: 1, panX: 0, panY: 0 });
      return;
    }
    const position = untracked(
      () => this.gameCoreStore.regions()[locationId]?.position ?? this.gameCoreStore.seaZones()[locationId]?.position,
    );
    if (!position) {
      return;
    }
    const { mapViewBoxWidth: width, mapViewBoxHeight: height } = this.config;
    const scale = clamp(this.view.scale, FOCUS_MIN_SCALE, FOCUS_MAX_SCALE);
    this.startFlight(focusViewOn({ x: position.x * width, y: position.y * height }, scale, width, height));
  }

  private startFlight(to: ViewTransform): void {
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
    const view = tourViewAt(from, stops, now - startedAt, this.config.mapViewBoxWidth, this.config.mapViewBoxHeight);
    if (view) {
      this.viewFlight = null;
      this.view = view;
    } else {
      this.victoryStore.finishTour();
    }
  }

  protected resetView(): void {
    this.viewFlight = null;
    this.view = { scale: 1, panX: 0, panY: 0 };
    this.redrawCurrentState();
  }

  protected onCanvasClick(event: MouseEvent): void {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }

    // An armed deploy/unload (GameStore.armDeployUnit/armUnloadUnit) takes
    // over the very next canvas click, wherever it lands — a hit on one of
    // its highlighted destinations commits the action, anything else just
    // cancels it quietly (see resolvePendingActionAt).
    if (this.mapUiStore.pendingAction()) {
      const clickedId = this.hitTestAt(event.clientX, event.clientY);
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
      const markedBattleId = hitTestBattleMarker(this.contestedLocations(), point, this.view, this.config);
      if (markedBattleId) {
        this.combatStore.openCombat(markedBattleId);
        return;
      }
      if (locationId !== null && this.mapUiStore.contestedRegionIds().has(locationId)) {
        this.combatStore.openCombat(locationId);
      }
      return;
    }

    if (locationId !== null) {
      this.mapUiStore.selectRegion(locationId);
      return;
    }
    this.mapUiStore.clearSelection();
  }

  protected onCanvasWheel(event: WheelEvent): void {
    event.preventDefault();
    this.viewFlight = null;
    const canvas = this.canvasRef().nativeElement;
    const rect = canvas.getBoundingClientRect();
    const screenX = ((event.clientX - rect.left) / rect.width) * this.config.mapViewBoxWidth;
    const screenY = ((event.clientY - rect.top) / rect.height) * this.config.mapViewBoxHeight;

    const worldX = (screenX - this.view.panX) / this.view.scale;
    const worldY = (screenY - this.view.panY) / this.view.scale;

    const zoomFactor = Math.exp(-event.deltaY * this.config.zoom.step);
    const newScale = clamp(this.view.scale * zoomFactor, this.config.zoom.min, this.config.zoom.max);

    this.view = clampViewTransform({
      scale: newScale,
      panX: screenX - worldX * newScale,
      panY: screenY - worldY * newScale,
    }, this.config.mapViewBoxWidth, this.config.mapViewBoxHeight);
    this.redrawCurrentState();
  }

  /** Only the primary button or the first finger grabs anything: another one must neither start nor finish a move. */
  protected onPointerDown(event: PointerEvent): void {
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
      const canvas = this.canvasRef().nativeElement;
      const rect = canvas.getBoundingClientRect();
      const dx = ((event.clientX - this.lastPointerX) / rect.width) * this.config.mapViewBoxWidth;
      const dy = ((event.clientY - this.lastPointerY) / rect.height) * this.config.mapViewBoxHeight;
      this.view = clampViewTransform(
        { ...this.view, panX: this.view.panX + dx, panY: this.view.panY + dy },
        this.config.mapViewBoxWidth,
        this.config.mapViewBoxHeight,
      );
      this.redrawCurrentState();
    }

    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
  }

  protected onPointerUp(event: PointerEvent): void {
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
    const candidate = hit.units.find(
      (u) =>
        u.ownerId === state.activePlayerId &&
        hit.entry.instanceIds.includes(u.id) &&
        u.transportedBy === null &&
        u.movesRemaining > 0,
    );
    if (!candidate) {
      return null;
    }
    const candidates = hit.entry.instanceIds
      .map((id) => state.units.find((unit) => unit.id === id))
      .filter(
        (unit): unit is NonNullable<typeof unit> =>
          unit !== undefined &&
          unit.ownerId === state.activePlayerId &&
          unit.unitId === candidate.unitId &&
          unit.transportedBy === null &&
          unit.movesRemaining > 0,
      );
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
    return this.geometry.hitTestUnitIcon(
      point,
      shownUnits,
      this.gameCoreStore.regions(),
      this.gameCoreStore.seaZones(),
      this.view.scale,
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

  /** The region or sea zone drawn under this point: an unfolded unit plate first, then flags or cards, then sea circles. */
  private locationAt(point: RegionPoint): string | null {
    const regionsById = this.gameCoreStore.regions();
    const seaZonesById = this.gameCoreStore.seaZones();
    const scale = this.view.scale;
    const expandedId = this.expandedLocationId();
    if (expandedId !== null) {
      const units = this.gameCoreStore.unitsByRegion()[expandedId] ?? [];
      if (this.geometry.isOnUnitPlate(point, expandedId, units, regionsById, seaZonesById, scale)) {
        return expandedId;
      }
    }
    const regions = Object.values(regionsById);
    const hasCards = unitDetailAt(scale) === 'token' && this.mapUiStore.unitPanelsVisible();
    const region = hasCards ? this.geometry.hitTestCard(regions, point) : this.geometry.hitTestRegion(regions, point);
    return region?.id ?? this.geometry.hitTestSeaZone(Object.values(seaZonesById), point, scale)?.id ?? null;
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
    const drag = this.draggingUnit ?? this.mapUiStore.externalDrag();
    if (
      drag !== null &&
      (drag.attackTargets.length > 0 ||
        drag.moveDestinations.length > 0 ||
        drag.unloadTargets.length > 0 ||
        drag.loadTargets.size > 0)
    ) {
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
    const draggingUnit = this.draggingUnit ?? this.mapUiStore.externalDrag();
    const dragPointerPoint = this.draggingUnit ? this.dragPointerPoint : this.externalDragPointerPoint;
    this.renderer.draw({
      context,
      view: this.view,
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
    const context = this.context;
    if (context) {
      const scaleX = canvas.width / this.config.mapViewBoxWidth;
      const scaleY = canvas.height / this.config.mapViewBoxHeight;
      context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    }
    this.redrawCurrentState();
  }

  private toWorldPoint(clientX: number, clientY: number): RegionPoint {
    return this.geometry.toWorldPoint(this.canvasRef().nativeElement, clientX, clientY, this.view);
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

import { drawMissileTrajectory } from './missile-trajectory-renderer';
import { GameConfig } from '../../../config/game.config';
import { Faction } from '../../../models/faction.model';
import { Region, RegionPoint } from '../../../models/region.model';
import { SeaZone } from '../../../models/sea-zone.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { MapGeometry } from '../interaction/map-geometry';
import { acrossSeam, copyPans } from '../interaction/map-wrap.util';
import { MissileStrikePreview } from '../../../interfaces/missile-strike-preview';
import { UnitCategory } from '../../../models/unit.model';
import { UnitDetail } from '../../../interfaces/unit-display';
import { clamp } from '../../../core/utils/math.util';
import { AttackTrajectory, BattleAftermath, CapitalUnrest, Celebration, MapPoint, MapRect, UnitDragState, ViewTransform } from '../../../interfaces/map-types';
import { DRAG_GHOST_ICON_SIZE_PX } from './unit-icon-config';
import { UnitIconLookup, drawUnitCluster, drawUnitIcon } from './unit-icon-renderer';
import { drawUnitSummary, drawUnitToken, seaTokenRect, unitSummaryRect } from './unit-token-renderer';
import { UNIT_DISPLAY_COLORS } from './unit-display.constants';
import { iconScaleAt, unitDetailAt } from './unit-display.util';
import { drawInfluenceTokens } from './influence-token-renderer';
import { ActiveMapEffect, drawMapEffects } from './effects-renderer';
import { ActiveProjectile, drawProjectiles } from './projectile-renderer';
import { ActiveUnitMove, unitMovePosition } from './unit-move-renderer';
import { ActiveFlagTransition, FLAG_TRANSITION_DURATION_MS } from './flag-transition';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { AftermathRenderer } from './ambience/aftermath-renderer';
import { CityRenderer } from './ambience/city-renderer';
import { darknessAt, geoPointAt } from './ambience/day-night.util';
import { FirePainter } from './ambience/fire-painter';
import { CELEBRATION_VEIL } from './ambience/firework.constants';
import { FireworkRenderer } from './ambience/firework-renderer';
import { NightRenderer } from './ambience/night-renderer';
import { TownRenderer } from './ambience/town-renderer';
import { UnrestRenderer } from './ambience/unrest-renderer';
import { PrintedInfoRenderer } from './ambience/printed-info-renderer';
import { WaterLookup } from './ambience/water-lookup';
import { WeatherRenderer } from './ambience/weather-renderer';
import { CloudRenderer } from './ambience/cloud-renderer';
import { SeaRenderer } from './ambience/sea-renderer';
import { ShipRenderer } from './ambience/ship-renderer';
import { RegionShapes } from './ambience/region-shapes';
import { TerritoryRenderer } from './ambience/territory-renderer';
import { drawWavingFlag } from './ambient-map-animation';
import { wideFlagOf } from './flag-picture';
import { BorderRenderer } from './borders/border-renderer';
import { drawCapitalMarker } from './capitals/capital-marker-renderer';
import { drawVictoryStarOverview, drawVictoryStars } from './victory-stars/victory-star-renderer';
import { battleFront } from './figures/battle-front.util';
import { ColumnRenderer } from './figures/column-renderer';
import { PREPARATION_FRAME_MS } from './figures/figure.constants';
import { FigurePainter } from './figures/figure-painter';
import { BATTLE_FRONT } from './figures/firefight.constants';
import { FirefightRenderer, shownDefenders } from './figures/firefight-renderer';
import { MARCH_MS, March, VictoryMarches, marchesOf } from './figures/marches.util';
import { RegionLifeRenderer } from './figures/region-life-renderer';
import { drawBattleMarkers, drawBattleSpotlight } from './battle-marker-renderer';
import { BuildingNightLook, createBuildingNightLook } from './building-night-look';
import { MAP_BUILDING_ICON_SIZE_PX } from './map-building-catalog';
import { BuildingNight, drawMapBuildings, MapBuildingImageLookup } from './map-building-renderer';
import { COPY_OVERHANG, PRINTED_EDGE } from './map-renderer.constants';

export interface MapDrawParams {
  readonly context: CanvasRenderingContext2D;
  readonly view: ViewTransform;
  /** Width of the canvas in map units at scale 1. */
  readonly viewWidth: number;
  readonly mapImage: HTMLImageElement | null;
  readonly mapImageLoaded: boolean;
  readonly regions: readonly Region[];
  readonly regionsById: Readonly<Record<string, Region>>;
  readonly flagPaths: Readonly<Record<string, string>>;
  /** Lights up every victory star on a darkened map. */
  readonly victoryStarsShown: boolean;
  readonly selectedId: string | null;
  readonly neighborIds: readonly string[];
  readonly hoveredId: string | null;
  readonly seaZones: readonly SeaZone[];
  readonly seaZonesById: Readonly<Record<string, SeaZone>>;
  readonly unitsByRegion: Readonly<Record<string, readonly UnitInstance[]>>;
  readonly unitPanelsVisible: boolean;
  /** The location whose units are all shown although the map is zoomed out (hovered or selected). */
  readonly expandedLocationId: string | null;
  readonly unitCategoryOf: (unitId: string) => UnitCategory | undefined;
  readonly factions: Readonly<Record<string, Faction>>;
  readonly draggingUnit: UnitDragState | null;
  readonly dragPointerPoint: MapPoint | null;
  /** Legal destinations for an armed click-to-place deploy/unload (GameStore.pendingAction) — highlighted the same as a drag's legal drop targets. */
  readonly pendingActionTargets: readonly string[];
  readonly activePlayerId: string | null;
  /** Instance ids of the active player's units that can act this movement phase (PROJECT_RULES.md sections 7/17). */
  readonly movableUnitIds: ReadonlySet<string>;
  /** Regions with an unresolved Attack Phase battle — only these are highlighted/clickable while phase === 'attack' (PROJECT_RULES.md sections 9-14). */
  readonly contestedRegionIds: ReadonlySet<string>;
  /** The same battles as contestedRegionIds, resolved to their region/sea zone for the big battle markers. */
  readonly contestedLocations: readonly (Region | SeaZone)[];
  /** Declared-but-unfired missile strikes (PROJECT_RULES.md section 15), launcher region/sea zone -> target region, drawn as arcs (missile-trajectory-renderer.ts). */
  readonly missileStrikePreviews: readonly MissileStrikePreview[];
  /** This turn's Attack Moves attacks as from -> to routes, drawn as animated arrows (see MapUiStore.attackTrajectories). */
  readonly attackTrajectories: readonly AttackTrajectory[];
  /** Currently-animating attack/casualty/cyber/deploy bursts (WorldMapComponent's local effect queue, spawned from GameStore.mapEffectEvents). */
  readonly activeEffects: readonly ActiveMapEffect[];
  /** Missiles currently in flight (FireMissileCommand), timed to land with a matching entry in activeEffects. */
  readonly activeProjectiles: readonly ActiveProjectile[];
  /** Units currently sliding from their previous region/sea-zone to their new one instead of popping instantly. */
  readonly activeUnitMoves: readonly ActiveUnitMove[];
  /** Regions currently crossfading from their previous owner's flag to the current one. */
  readonly activeFlagTransitions: Readonly<Record<string, ActiveFlagTransition>>;
  /** Regions and sea zones still marked by a recent battle. */
  readonly battleAftermath: readonly BattleAftermath[];
  readonly unrestCapitals: readonly CapitalUnrest[];
  /** The victor's cities once the war is won, else empty. */
  readonly celebrations: readonly Celebration[];
  readonly ambientAnimationEnabled: boolean;
  /** True while the battle window hides the map. */
  readonly coveredByBattle: boolean;
  /** performance.now() at the moment this frame is being painted — every animation above computes its own elapsed time from it. */
  readonly now: number;
  readonly getFlagImage: (path: string) => HTMLImageElement;
  readonly getMapBuildingImage: MapBuildingImageLookup;
  readonly getUnitIcon: UnitIconLookup;
}

/**
 * Paints one frame of the world map: background image, region hotspots
 * (flags + selection/hover/drop-target highlight), sea zone markers, unit
 * icon clusters, and the drag ghost icon. No game-state mutation, no input
 * handling — WorldMapComponent owns the canvas/pointer wiring and calls
 * draw() with a fresh snapshot whenever something changes.
 */
export class MapRenderer {
  private readonly figures = new FigurePainter();
  private isPreparing = true;
  private isFindingRoutes = false;
  private readonly sea = new SeaRenderer();
  private readonly ships = new ShipRenderer();
  private readonly regionLife: RegionLifeRenderer;
  private readonly columns: ColumnRenderer;
  private readonly firefights: FirefightRenderer;
  private readonly victoryMarches = new VictoryMarches();
  private readonly towns = new TownRenderer();
  private readonly cities: CityRenderer;
  private readonly borders: BorderRenderer;
  private readonly unrest: UnrestRenderer;
  private readonly fireworks = new FireworkRenderer();
  private readonly weather = new WeatherRenderer();
  private readonly clouds = new CloudRenderer();
  private readonly night: NightRenderer;
  private readonly printedInfo: PrintedInfoRenderer;
  private readonly buildingNightLooks = new Map<HTMLImageElement, BuildingNightLook>();
  private readonly territories: TerritoryRenderer;
  private readonly aftermath: AftermathRenderer;

  constructor(
    private readonly config: GameConfig,
    private readonly geometry: MapGeometry,
  ) {
    const shapes = new RegionShapes();
    this.territories = new TerritoryRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight, shapes);
    this.night = new NightRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight);
    this.printedInfo = new PrintedInfoRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight);
    const water = new WaterLookup(config.mapViewBoxWidth, config.mapViewBoxHeight);
    this.regionLife = new RegionLifeRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight, shapes, water, this.figures);
    this.columns = new ColumnRenderer(this.figures);
    this.firefights = new FirefightRenderer(this.figures);
    const fires = new FirePainter();
    this.aftermath = new AftermathRenderer(water, fires);
    this.unrest = new UnrestRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight, fires);
    this.borders = new BorderRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight);
    this.cities = new CityRenderer(config.mapViewBoxWidth, config.mapViewBoxHeight, water);
  }

  /** Call once the map is shown; until then a frame may take as long as it needs. */
  finishPreparing(): void {
    this.isPreparing = false;
    this.figures.paintGradually();
    this.territories.paintGradually();
  }

  /** For one location a frame, so that nothing stutters; for as many as fit in while the map is not shown yet. */
  private findRoutes({ regions, seaZones }: MapDrawParams): void {
    const until = this.isPreparing ? performance.now() + PREPARATION_FRAME_MS : 0;
    do {
      this.isFindingRoutes = this.regionLife.prepareNext(regions, seaZones);
    } while (this.isFindingRoutes && performance.now() < until);
  }

  /** Whether everything drawn since then was shown in full. */
  isCompleteSince(time: number): boolean {
    return !this.isFindingRoutes && !this.figures.missedSince(time);
  }

  draw(drawParams: MapDrawParams): void {
    const { context } = drawParams;
    const camera = drawParams.view;
    // From here on the zoom only decides how large things are drawn.
    const params: MapDrawParams = { ...drawParams, view: { ...camera, scale: iconScaleAt(camera.scale) } };
    // The whole canvas, which can be larger than the map.
    context.save();
    context.resetTransform();
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    context.restore();
    const marches = this.marchesNow(params);
    if (params.ambientAnimationEnabled && params.unitPanelsVisible) {
      this.findRoutes(params);
    }
    // Without ambient motion a moving unit's icon slides to its new place, so
    // it is left out there until it arrives. Marching figures take longer, and
    // the counts and icons should not lag behind them.
    const movingUnitIds = new Set(params.ambientAnimationEnabled ? [] : params.activeUnitMoves.map((move) => move.unitInstanceId));

    // The map repeats sideways. One layer is finished on all its copies before
    // the next one starts, so whatever reaches over the edge of a copy is not
    // covered by the ground of its neighbor.
    const routeReach = (this.config.mapViewBoxWidth * camera.scale) / 2;
    this.onEachCopy(params, camera, 'inside', () => this.drawGround(params));
    this.onEachCopy(params, camera, COPY_OVERHANG, () => this.drawPlaces(params, marches));
    if (params.ambientAnimationEnabled) {
      this.onEachCopy(params, camera, 'inside', () =>
        this.clouds.drawClouds(context, this.config.mapViewBoxWidth, this.config.mapViewBoxHeight, params.view.scale, params.now),
      );
    }
    this.onEachCopy(params, camera, COPY_OVERHANG, (isInSight) => this.drawHoldings(params, marches, movingUnitIds, isInSight));
    this.onEachCopy(params, camera, 'inside', () => this.drawVeils(params));
    this.onEachCopy(params, camera, routeReach, () => this.drawAction(params, marches));
    if (params.celebrations.length > 0 && params.ambientAnimationEnabled) {
      this.onEachCopy(params, camera, 'inside', () => {
        context.fillStyle = CELEBRATION_VEIL;
        context.fillRect(0, 0, this.config.mapViewBoxWidth, this.config.mapViewBoxHeight);
      });
      this.onEachCopy(params, camera, COPY_OVERHANG, () =>
        this.fireworks.draw(context, params.celebrations, params.view.scale, params.now),
      );
    }
  }

  /**
   * Calls `paint` with the context set up for every copy of the map in view.
   * `reach` is how far beyond its copy the layer can stick out, in viewport
   * units; 'inside' cuts it off exactly where the next copy starts.
   */
  private onEachCopy(
    { context, viewWidth }: MapDrawParams,
    camera: ViewTransform,
    reach: number | 'inside',
    paint: (isInSight: (point: RegionPoint) => boolean) => void,
  ): void {
    const { mapViewBoxWidth: w, mapViewBoxHeight: h } = this.config;
    const isInside = reach === 'inside';
    const { a: pixelsPerUnit } = context.getTransform();
    // On whole pixels the copies meet without a gap or a line between them.
    const snap = (x: number): number => Math.round(x * pixelsPerUnit) / pixelsPerUnit;
    for (const pan of copyPans(camera, viewWidth, w, isInside ? 0 : reach)) {
      const left = snap(pan);
      context.save();
      if (isInside) {
        context.beginPath();
        context.rect(left, camera.panY, snap(pan + w * camera.scale) - left, h * camera.scale);
        context.clip();
      }
      context.translate(left, camera.panY);
      context.scale(camera.scale, camera.scale);
      paint(({ x }) => {
        const onScreen = left + x * w * camera.scale;
        return this.isPreparing || (onScreen > -COPY_OVERHANG && onScreen < viewWidth + COPY_OVERHANG);
      });
      context.restore();
    }
  }

  /** The land and the sea, and everything that is part of them. */
  private drawGround(params: MapDrawParams): void {
    const { context, view } = params;
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    if (params.mapImageLoaded && params.mapImage) {
      context.drawImage(params.mapImage, 0, 0, w, h);
      this.coverPrintedEdges(context, params.mapImage);
      this.territories.draw(
        context,
        params.mapImage,
        params.regions,
        params.ambientAnimationEnabled,
        params.coveredByBattle,
        params.now,
      );
    } else {
      context.fillStyle = '#0b0e14';
      context.fillRect(0, 0, w, h);
    }

    // Part of the land, so they stay without ambient motion too.
    this.towns.draw(context, view.scale);
    this.cities.drawByDay(context, params.regionsById);
    this.borders.draw(context, params.regions, params.factions, params.coveredByBattle);
    if (params.ambientAnimationEnabled) {
      this.sea.draw(context, w, h, params.now);
      this.ships.draw(context, params.now);
      this.clouds.drawShadows(context, w, h, view.scale, params.now);
      this.weather.draw(context, params.now);
      this.night.draw(context, params.now);
      // Above the night: everything that shines in it.
      this.towns.drawLights(context, view.scale, params.now);
      this.cities.drawLights(context, params.now);
      this.borders.drawLights(context, params.now);
      if (params.mapImageLoaded && params.mapImage) {
        this.printedInfo.draw(context, params.mapImage, params.regions);
      }
    }
  }

  /** The picture has a black line down both sides, which would run through the middle of America. */
  private coverPrintedEdges(context: CanvasRenderingContext2D, image: HTMLImageElement): void {
    const { mapViewBoxWidth: w, mapViewBoxHeight: h } = this.config;
    const { left, right, sample, bleed } = PRINTED_EDGE;
    const unit = w / image.naturalWidth;
    context.drawImage(image, left, 0, sample, image.naturalHeight, -bleed, 0, left * unit + bleed, h);
    context.drawImage(image, image.naturalWidth - right - sample, 0, sample, image.naturalHeight, w - right * unit, 0, right * unit + bleed, h);
  }

  /** What stands on the ground, below the clouds. */
  private drawPlaces(params: MapDrawParams, marches: readonly March[]): void {
    const { context } = params;
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    drawVictoryStars(context, params.regions);
    this.drawRegionLife(params, marches, false);

    drawMapBuildings(
      context,
      params.regionsById,
      w,
      h,
      params.getMapBuildingImage,
      params.ambientAnimationEnabled ? this.buildingNight(params.now) : null,
    );

    for (const unrest of params.unrestCapitals) {
      const capital = params.regionsById[unrest.regionId];
      if (capital) {
        this.unrest.draw(context, unrest, capital, params.ambientAnimationEnabled ? params.now : 0);
      }
    }

    for (const aftermath of params.battleAftermath) {
      const region = params.regionsById[aftermath.locationId];
      const position = (region ?? params.seaZonesById[aftermath.locationId])?.position;
      if (position) {
        // Without ambient motion the smoke just hangs there.
        const now = params.ambientAnimationEnabled ? params.now : 0;
        this.aftermath.draw(context, aftermath, { x: position.x * w, y: position.y * h }, region === undefined, now);
      }
    }

  }

  /** Who holds what with which units. Above the clouds, since it must stay readable. */
  private drawHoldings(
    params: MapDrawParams,
    marches: readonly March[],
    movingUnitIds: ReadonlySet<string>,
    isInSight: (point: RegionPoint) => boolean,
  ): void {
    const { context, view } = params;
    this.drawRegionLife(params, marches, true);

    const moveTargets = params.draggingUnit?.moveDestinations ?? [];
    const attackTargets = params.draggingUnit?.attackTargets ?? [];
    const detail = unitDetailAt(view.scale);
    const capitalIds = new Set(Object.values(params.factions).map(({ capitalRegionId }) => capitalRegionId));
    const isCard = ({ id }: Region): boolean =>
      detail === 'token' && params.unitPanelsVisible && id !== params.expandedLocationId;
    const standingUnits = (locationId: string): readonly UnitInstance[] =>
      (params.unitsByRegion[locationId] ?? []).filter((unit) => !movingUnitIds.has(unit.id));
    for (const region of params.regions.filter(({ position }) => isInSight(position))) {
      const asCard = isCard(region);
      const isSelected = region.id === params.selectedId;
      const isNeighbor = params.neighborIds.includes(region.id);
      const isHovered = region.id === params.hoveredId;
      const isAttackDropTarget = attackTargets.includes(region.id);
      const isLegalDropTarget =
        isAttackDropTarget || moveTargets.includes(region.id) || params.pendingActionTargets.includes(region.id);
      const isContested = params.contestedRegionIds.has(region.id);
      const flagPath = params.flagPaths[region.id] ?? 'assets/flags/neutral.png';
      this.drawHotspot(
        context,
        region,
        this.geometry.flagRect(region, asCard),
        asCard,
        flagPath,
        params.getFlagImage,
        params.factions,
        view.scale,
        params.now,
        params.activeFlagTransitions[region.id] ?? null,
        params.ambientAnimationEnabled,
        {
          isSelected,
          isNeighbor,
          isHovered,
          isLegalDropTarget,
          isAttackDropTarget,
          isContested,
        },
      );

      if (asCard) {
        const units = standingUnits(region.id);
        const isMovable = units.some((unit) => params.movableUnitIds.has(unit.id));
        drawUnitToken(context, this.geometry.cardBarRect(region), units, params.factions, view.scale, isMovable);
      } else {
        this.drawUnits(params, region.id, standingUnits(region.id), detail);
      }
    }
    // On top of the neighbors' flags, which stand close together from afar.
    for (const region of params.regions.filter(({ id, position }) => capitalIds.has(id) && isInSight(position))) {
      drawCapitalMarker(context, this.geometry.flagRect(region, isCard(region)), view.scale);
    }

    const loadTargets = params.draggingUnit?.loadTargets;
    for (const seaZone of params.seaZones.filter(({ position }) => isInSight(position))) {
      const isAttackDropTarget = attackTargets.includes(seaZone.id);
      const isLoadTarget = !isAttackDropTarget && (loadTargets?.has(seaZone.id) ?? false);
      const isLegalDropTarget =
        isLoadTarget ||
        isAttackDropTarget ||
        moveTargets.includes(seaZone.id) ||
        params.pendingActionTargets.includes(seaZone.id);
      const isContested = params.contestedRegionIds.has(seaZone.id);
      this.drawSeaZoneMarker(context, seaZone, view.scale, params.now, {
        isSelected: seaZone.id === params.selectedId,
        isHovered: seaZone.id === params.hoveredId,
        isLegalDropTarget,
        isAttackDropTarget,
        isLoadTarget,
        isContested,
      });

      this.drawUnits(params, seaZone.id, standingUnits(seaZone.id), detail);
    }

    // Over every other flag and number, since it may reach across them.
    if (params.expandedLocationId !== null) {
      this.drawUnits(params, params.expandedLocationId, standingUnits(params.expandedLocationId), 'full');
    }
  }

  /** Darkens the map around what matters right now. */
  private drawVeils(params: MapDrawParams): void {
    const { context, view } = params;
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    if (params.victoryStarsShown) {
      drawVictoryStarOverview(context, params.regions, w, h, params.ambientAnimationEnabled ? params.now : 0);
    }

    if (params.contestedLocations.length > 0) {
      drawBattleSpotlight(context, params.contestedLocations, view.scale, this.config);
    }
  }

  /** Attacks, strikes, moving units and bursts: these can reach across half the map. */
  private drawAction(params: MapDrawParams, marches: readonly March[]): void {
    const { context, view } = params;
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    for (const route of params.attackTrajectories) {
      const from = params.regionsById[route.fromRegionId]?.position ?? params.seaZonesById[route.fromRegionId]?.position;
      const to = params.regionsById[route.toRegionId]?.position ?? params.seaZonesById[route.toRegionId]?.position;
      if (from && to) {
        this.drawAttackTrajectory(context, from, acrossSeam(from, to, 1), view.scale, params.now, route.captured);
      }
    }
    if (params.ambientAnimationEnabled && params.unitPanelsVisible) {
      // After all the arrows, so none of them runs across a column.
      this.drawTravelers(params, marches);
    }

    // After the attack arrows: a strike may support an attack on the same target, and must stay visible above it.
    for (const preview of params.missileStrikePreviews) {
      // A Destroyer launches from its sea zone, a Rocket System from land.
      const from = (params.regionsById[preview.launcherRegionId] ?? params.seaZonesById[preview.launcherRegionId])?.position;
      const to = params.regionsById[preview.targetRegionId]?.position;
      if (from && to) {
        const target = acrossSeam(from, to, 1);
        drawMissileTrajectory(
          context,
          { x: from.x * w, y: from.y * h },
          { x: target.x * w, y: target.y * h },
          view.scale,
          params.now,
          preview.lane,
        );
      }
    }

    if (params.unitPanelsVisible && params.draggingUnit && params.dragPointerPoint) {
      const color = params.factions[params.activePlayerId ?? '']?.color ?? '#888888';
      drawUnitIcon(
        context,
        params.draggingUnit.unitId,
        params.dragPointerPoint.x,
        params.dragPointerPoint.y,
        DRAG_GHOST_ICON_SIZE_PX / view.scale,
        params.activePlayerId,
        color,
        view.scale,
        params.getUnitIcon,
      );
    }

    // A moving unit's ghost icon, drawn at its interpolated position — after
    // the normal clusters (so it's never hidden underneath one) but before
    // projectiles/effects (a missile flying past should still read on top).
    for (const move of params.unitPanelsVisible && !params.ambientAnimationEnabled ? params.activeUnitMoves : []) {
      const point = unitMovePosition(move, params.regionsById, params.seaZonesById, w, h, params.now);
      if (!point) {
        continue;
      }
      const unit = params.unitsByRegion[move.toRegionId]?.find((candidate) => candidate.id === move.unitInstanceId);
      if (!unit) {
        continue;
      }
      const color = params.factions[unit.ownerId]?.color ?? '#888888';
      drawUnitIcon(context, unit.unitId, point.x, point.y, DRAG_GHOST_ICON_SIZE_PX / view.scale, unit.ownerId, color, view.scale, params.getUnitIcon);
    }

    drawBattleMarkers(context, params.contestedLocations, view, params.now, this.config);

    if (params.activeProjectiles.length > 0) {
      drawProjectiles(
        context,
        params.activeProjectiles,
        params.regionsById,
        params.seaZonesById,
        w,
        h,
        view.scale,
        params.now,
      );
    }

    // Drawn last so an attack/casualty/cyber/deploy burst always reads on
    // top of the region hotspot, units, and everything else underneath it.
    if (params.activeEffects.length > 0) {
      drawMapEffects(context, params.activeEffects, params.regionsById, params.seaZonesById, w, h, view.scale, params.now);
    }
  }

  /** Every column walking somewhere right now: ordinary moves, and attackers entering what they have just won. */
  private marchesNow(params: MapDrawParams): readonly March[] {
    const { attackTrajectories, unitsByRegion, activeUnitMoves, coveredByBattle, now } = params;
    const attacking = new Set(attackTrajectories.flatMap(({ units }) => units.map(({ id }) => id)));
    const entering = this.victoryMarches.update(attackTrajectories, unitsByRegion, coveredByBattle, now);
    return [...marchesOf(activeUnitMoves, unitsByRegion, attacking), ...entering];
  }

  /** Attackers on their arrows, fighting at the end of those that lead to a battle, and units marching elsewhere. */
  private drawTravelers(params: MapDrawParams, marches: readonly March[]): void {
    const { context, factions, now } = params;
    const scale = params.view.scale;
    params.attackTrajectories.forEach(({ fromRegionId, toRegionId, units, defenders }, index) => {
      const from = this.locationPoint(params, fromRegionId);
      const target = this.locationPoint(params, toRegionId);
      if (!from || !target) {
        return;
      }
      const to = acrossSeam(from, target, this.config.mapViewBoxWidth);
      if (defenders.length === 0) {
        this.columns.drawLoop(context, units, { from, to }, factions, scale, now);
        return;
      }
      const targetRect = this.targetRect(params, toRegionId, target);
      const front = battleFront(from, to, { ...targetRect, x: targetRect.x + to.x - target.x }, scale);
      const attackers = this.columns.drawLoop(context, units, { from, to: front.attackers }, factions, scale, now);
      this.firefights.draw(context, attackers, this.defendersAt(params, index), front, factions, scale, now, index * 31);
    });
    for (const { fromRegionId, toRegionId, units, startedAt } of marches) {
      const from = this.locationPoint(params, fromRegionId);
      const to = this.locationPoint(params, toRegionId);
      if (from && to) {
        this.columns.drawOnce(context, units, { from, to: acrossSeam(from, to, this.config.mapViewBoxWidth) }, factions, scale, now, (now - startedAt) / MARCH_MS);
      }
    }
  }

  /** The defenders facing one arrow; arrows to the same place share them out. */
  private defendersAt({ attackTrajectories }: MapDrawParams, index: number): readonly UnitInstance[] {
    const route = attackTrajectories[index];
    if (!route) {
      return [];
    }
    const rivals = attackTrajectories.filter(({ toRegionId }) => toRegionId === route.toRegionId);
    const share = rivals.indexOf(route);
    return shownDefenders(route.defenders.filter((_, defender) => defender % rivals.length === share));
  }

  private locationPoint(params: MapDrawParams, locationId: string): MapPoint | null {
    const position = (params.regionsById[locationId] ?? params.seaZonesById[locationId])?.position;
    return position ? { x: position.x * this.config.mapViewBoxWidth, y: position.y * this.config.mapViewBoxHeight } : null;
  }

  /** What a battle must not cover: the target's flag and unit count, or its circle at sea. */
  private targetRect(params: MapDrawParams, locationId: string, center: MapPoint): MapRect {
    const region = params.regionsById[locationId];
    if (!region) {
      const radius = (this.config.seaZone.radiusFraction * this.config.mapViewBoxHeight) / params.view.scale;
      return { x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2 };
    }
    const asCard = unitDetailAt(params.view.scale) === 'token';
    const flag = this.geometry.flagRect(region, asCard);
    if (asCard) {
      return { ...flag, height: flag.height + this.geometry.cardBarRect(region).height };
    }
    const plate = this.geometry.iconAnchorFor(locationId, params.regionsById, params.seaZonesById, params.view.scale);
    const { down, aside } = BATTLE_FRONT.unitPlate;
    const bottom = Math.max(flag.y + flag.height, (plate?.y ?? center.y) + down / params.view.scale);
    const reach = Math.max(flag.width / 2, aside / params.view.scale);
    return { x: center.x - reach, y: flag.y, width: reach * 2, height: bottom - flag.y };
  }

  /** The units moving about in their regions; those on their way or in a battle are drawn there instead. */
  private drawRegionLife(params: MapDrawParams, marches: readonly March[], airborne: boolean): void {
    if (!params.ambientAnimationEnabled || !params.unitPanelsVisible) {
      return;
    }
    const elsewhere = new Set([
      ...params.attackTrajectories.flatMap(({ units }) => units.map(({ id }) => id)),
      ...params.attackTrajectories.flatMap((_, index) => this.defendersAt(params, index).map(({ id }) => id)),
      ...marches.flatMap(({ units }) => units.map(({ id }) => id)),
    ]);
    for (const { id } of [...params.regions, ...params.seaZones]) {
      const units = (params.unitsByRegion[id] ?? []).filter((unit) => unit.transportedBy === null && !elsewhere.has(unit.id));
      this.regionLife.draw(params.context, id, units, airborne, params.factions, params.view.scale, params.now);
    }
  }

  private buildingNight(now: number): BuildingNight {
    return {
      darknessAt: (point) => darknessAt(geoPointAt(point), now),
      lookOf: (image) => {
        const look = this.buildingNightLooks.get(image) ?? createBuildingNightLook(image, MAP_BUILDING_ICON_SIZE_PX);
        this.buildingNightLooks.set(image, look);
        return look;
      },
    };
  }

  /** One location's units under its flag or circle, in as much detail as the zoom has room for. */
  private drawUnits(params: MapDrawParams, locationId: string, units: readonly UnitInstance[], detail: UnitDetail): void {
    const { context } = params;
    const scale = params.view.scale;
    if (!params.unitPanelsVisible || units.length === 0 || (detail !== 'full' && locationId === params.expandedLocationId)) {
      return;
    }
    const isMovable = units.some((unit) => params.movableUnitIds.has(unit.id));
    const seaZone = params.seaZonesById[locationId];
    if (detail === 'token' && seaZone) {
      const center = {
        x: seaZone.position.x * this.config.mapViewBoxWidth,
        y: seaZone.position.y * this.config.mapViewBoxHeight,
      };
      const radius = (this.config.seaZone.radiusFraction * this.config.mapViewBoxHeight) / scale;
      drawUnitToken(context, seaTokenRect(center, radius, units, scale), units, params.factions, scale, isMovable);
      return;
    }
    const anchor = this.geometry.iconAnchorFor(locationId, params.regionsById, params.seaZonesById, scale);
    if (!anchor) {
      return;
    }
    if (detail === 'full') {
      drawUnitCluster(context, anchor.x, anchor.y, units, params.factions, scale, params.getUnitIcon, params.movableUnitIds);
      return;
    }
    const plate = unitSummaryRect(anchor, units, params.unitCategoryOf, scale);
    drawUnitSummary(context, plate, units, params.unitCategoryOf, params.factions, scale, isMovable, params.getUnitIcon);
  }

  /**
   * Clickable sea zone selector: a big, mostly-transparent circle with its
   * printed number centered inside, so it reads as a selectable region
   * without hiding the map artwork underneath. Brightens on hover/selection,
   * same visual language as land region hotspots.
   */
  private drawSeaZoneMarker(
    context: CanvasRenderingContext2D,
    seaZone: SeaZone,
    scale: number,
    now: number,
    flags: {
      isSelected: boolean;
      isHovered: boolean;
      isLegalDropTarget: boolean;
      isAttackDropTarget: boolean;
      isLoadTarget: boolean;
      isContested: boolean;
    },
  ): void {
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    const cx = seaZone.position.x * w;
    const cy = seaZone.position.y * h;
    const radius = (this.config.seaZone.radiusFraction * h) / scale;

    // A load target (drop a unit here to board a transport) reads cyan; a
    // declared attack reads red (matching drawHotspot's land convention); a
    // plain move destination reads green; selection gold.
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.fillStyle = flags.isLoadTarget
      ? 'rgba(74, 200, 220, 0.35)'
      : flags.isAttackDropTarget
        ? 'rgba(192, 57, 43, 0.28)'
        : flags.isSelected
          ? 'rgba(79, 184, 224, 0.22)'
          : flags.isLegalDropTarget
            ? 'rgba(92, 184, 92, 0.28)'
            : flags.isHovered
              ? 'rgba(143, 180, 224, 0.2)'
              : 'rgba(74, 200, 220, 0.1)';
    context.fill();
    context.lineWidth = (flags.isSelected || flags.isLegalDropTarget ? 2.5 : flags.isHovered ? 2 : 1.2) / scale;
    context.strokeStyle = flags.isLoadTarget
      ? '#4ac8dc'
      : flags.isAttackDropTarget
        ? '#c0392b'
        : flags.isSelected
          ? '#4fb8e0'
          : flags.isLegalDropTarget
            ? '#5cb85c'
            : flags.isHovered
              ? '#8fb4e0'
              : 'rgba(74, 200, 220, 0.65)';
    context.stroke();

    // A pending Attack Phase battle in this sea zone (naval combat) — same
    // dashed danger-red marching-ants ring drawHotspot draws for land regions,
    // so a contested fleet reads as clickable/urgent exactly like a contested
    // land region does.
    if (flags.isContested) {
      this.drawBattleHighlight(context, scale, now, () => {
        context.arc(cx, cy, radius, 0, Math.PI * 2);
      });
    }
    if (flags.isAttackDropTarget) {
      this.drawAttackTargetHighlight(context, scale, now, cx, cy, () => {
        context.arc(cx, cy, radius, 0, Math.PI * 2);
      });
    } else if (flags.isLegalDropTarget && !flags.isLoadTarget) {
      this.drawMoveTargetHighlight(context, scale, now, cx, cy, () => {
        context.arc(cx, cy, radius, 0, Math.PI * 2);
      });
    }

    context.fillStyle = flags.isSelected || flags.isHovered ? '#e6e9f0' : 'rgba(230, 233, 240, 0.75)';
    context.font = `${11 / scale}px Segoe UI, Roboto, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(seaZone.label, cx, cy + 0.5 / scale);
  }

  /**
   * Pending-battle outline shared by land regions and sea zones: a pulsing
   * red glow + solid ring with marching-ants dashes on top. The large badge
   * is drawn separately, above all units (battle-marker-renderer.ts).
   * `trace` adds the outline path (rect/arc) to the context.
   */
  private drawBattleHighlight(
    context: CanvasRenderingContext2D,
    scale: number,
    now: number,
    trace: () => void,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(now / 220);

    context.save();
    context.shadowColor = `rgba(255, 59, 48, ${0.6 + 0.4 * pulse})`;
    context.shadowBlur = 14 + 14 * pulse;
    context.lineWidth = 5 / scale;
    context.strokeStyle = `rgba(255, 59, 48, ${0.55 + 0.45 * pulse})`;
    context.beginPath();
    trace();
    context.stroke();
    context.restore();

    context.save();
    const dashLength = 8 / scale;
    const gapLength = 5 / scale;
    context.setLineDash([dashLength, gapLength]);
    context.lineDashOffset = -(now / 30) % (dashLength + gapLength);
    context.lineWidth = 2 / scale;
    context.strokeStyle = '#ffffff';
    context.beginPath();
    trace();
    context.stroke();
    context.restore();
  }

  /**
   * Loud "you can attack here" marker for every region/sea zone the dragged
   * unit may legally attack: a fast pulsing orange glow + ring, a tinted
   * fill, and a crosshair reticle centered on the target. Deliberately a
   * different color/shape from drawBattleHighlight (an already-open battle).
   * `trace` adds the outline path (rect/arc) to the context.
   */
  private drawAttackTargetHighlight(
    context: CanvasRenderingContext2D,
    scale: number,
    now: number,
    centerX: number,
    centerY: number,
    trace: () => void,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(now / 140);

    context.save();
    context.beginPath();
    trace();
    context.fillStyle = `rgba(255, 106, 0, ${0.18 + 0.18 * pulse})`;
    context.fill();
    context.shadowColor = `rgba(255, 106, 0, ${0.7 + 0.3 * pulse})`;
    context.shadowBlur = 16 + 16 * pulse;
    context.lineWidth = 4.5 / scale;
    context.strokeStyle = `rgba(255, 140, 0, ${0.7 + 0.3 * pulse})`;
    context.stroke();
    context.restore();

    // Crosshair reticle.
    const outer = (14 + 3 * pulse) / scale;
    const inner = 5 / scale;
    context.save();
    context.lineCap = 'round';
    for (const [color, width] of [
      ['rgba(0, 0, 0, 0.75)', 5],
      ['#ffd27a', 2.5],
    ] as const) {
      context.strokeStyle = color;
      context.lineWidth = width / scale;
      context.beginPath();
      context.arc(centerX, centerY, outer * 0.6, 0, Math.PI * 2);
      context.moveTo(centerX - outer, centerY);
      context.lineTo(centerX - inner, centerY);
      context.moveTo(centerX + inner, centerY);
      context.lineTo(centerX + outer, centerY);
      context.moveTo(centerX, centerY - outer);
      context.lineTo(centerX, centerY - inner);
      context.moveTo(centerX, centerY + inner);
      context.lineTo(centerX, centerY + outer);
      context.stroke();
    }
    context.restore();
  }

  /**
   * "You can move/place here": a breathing green glow and ring, expanding
   * ripple rings from the center and a bobbing down-arrow marking the drop
   * spot. Calmer than drawAttackTargetHighlight (slower, green) so the two
   * kinds of target are never confused. `trace` adds the outline path.
   */
  private drawMoveTargetHighlight(
    context: CanvasRenderingContext2D,
    scale: number,
    now: number,
    centerX: number,
    centerY: number,
    trace: () => void,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(now / 260);

    context.save();
    context.beginPath();
    trace();
    context.fillStyle = `rgba(76, 217, 100, ${0.14 + 0.14 * pulse})`;
    context.fill();
    context.shadowColor = `rgba(76, 217, 100, ${0.6 + 0.4 * pulse})`;
    context.shadowBlur = 12 + 12 * pulse;
    context.lineWidth = 4 / scale;
    context.strokeStyle = `rgba(110, 235, 130, ${0.65 + 0.35 * pulse})`;
    context.stroke();
    context.restore();

    // Two ripples, half a cycle apart, expanding and fading out.
    context.save();
    for (const offset of [0, 0.5]) {
      const t = ((now / 1600) + offset) % 1;
      context.beginPath();
      context.arc(centerX, centerY, (6 + 22 * t) / scale, 0, Math.PI * 2);
      context.lineWidth = 2.5 / scale;
      context.strokeStyle = `rgba(150, 255, 170, ${0.8 * (1 - t)})`;
      context.stroke();
    }
    context.restore();

    // Down-arrow "drop here" marker, bobbing gently.
    const bob = Math.sin(now / 200) * 3;
    const tipY = centerY + (bob + 4) / scale;
    context.save();
    context.beginPath();
    context.moveTo(centerX, tipY);
    context.lineTo(centerX - 9 / scale, tipY - 14 / scale);
    context.lineTo(centerX + 9 / scale, tipY - 14 / scale);
    context.closePath();
    context.fillStyle = '#4cd964';
    context.fill();
    context.lineWidth = 2 / scale;
    context.lineJoin = 'round';
    context.strokeStyle = '#ffffff';
    context.stroke();
    context.restore();
  }

  private drawHotspot(
    context: CanvasRenderingContext2D,
    region: Region,
    box: MapRect,
    asCard: boolean,
    flagPath: string,
    getFlagImage: (path: string) => HTMLImageElement,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
    flagTransition: ActiveFlagTransition | null,
    ambientAnimationEnabled: boolean,
    flags: {
      isSelected: boolean;
      isNeighbor: boolean;
      isHovered: boolean;
      isLegalDropTarget: boolean;
      isAttackDropTarget: boolean;
      isContested: boolean;
    },
  ): void {
    const { x: left, y: top, width: boxWidth, height: boxHeight } = box;
    const cx = left + boxWidth / 2;
    const cy = top + boxHeight / 2;

    // A legal drop target while dragging: green for a plain move, red for a
    // declared attack (so drag-to-attack reads clearly as hostile).
    const dropStroke = flags.isAttackDropTarget ? '#c0392b' : '#5cb85c';
    const dropFill = flags.isAttackDropTarget ? 'rgba(192, 57, 43, 0.25)' : 'rgba(92, 184, 92, 0.22)';

    // Draw the owner's actual flag image over the flag icon baked into the
    // map background. Redrawn every time regionFlagPaths() changes, so a
    // captured region visibly shows its new owner's flag — crossfading from
    // the previous owner's flag for FLAG_TRANSITION_DURATION_MS right after
    // a capture, instead of swapping instantly.
    // The card is wider than the square flag pictures.
    const pictureOf = (path: string, image: HTMLImageElement): HTMLImageElement | HTMLCanvasElement =>
      asCard ? wideFlagOf(path, image, boxWidth / boxHeight) : image;
    const elapsed = flagTransition ? now - flagTransition.startedAt : Infinity;
    if (flagTransition && elapsed >= 0 && elapsed < FLAG_TRANSITION_DURATION_MS) {
      const t = elapsed / FLAG_TRANSITION_DURATION_MS;
      const previousPath = getOwnerFlagPath(flagTransition.previousOwnerId);
      const previousImage = getFlagImage(previousPath);
      const currentImage = getFlagImage(flagPath);
      if (previousImage.complete && previousImage.naturalWidth > 0) {
        drawWavingFlag(
          context,
          pictureOf(previousPath, previousImage),
          left,
          top,
          boxWidth,
          boxHeight,
          now,
          region.id,
          1 - t,
          ambientAnimationEnabled,
        );
      }
      if (currentImage.complete && currentImage.naturalWidth > 0) {
        drawWavingFlag(
          context,
          pictureOf(flagPath, currentImage),
          left,
          top,
          boxWidth,
          boxHeight,
          now,
          region.id,
          t,
          ambientAnimationEnabled,
        );
      }
    } else if (asCard && region.ownerId === null) {
      context.fillStyle = UNIT_DISPLAY_COLORS.neutralFlag;
      context.fillRect(left, top, boxWidth, boxHeight);
    } else {
      const flagImage = getFlagImage(flagPath);
      if (flagImage.complete && flagImage.naturalWidth > 0) {
        drawWavingFlag(
          context,
          pictureOf(flagPath, flagImage),
          left,
          top,
          boxWidth,
          boxHeight,
          now,
          region.id,
          1,
          ambientAnimationEnabled,
        );
      } else {
        context.fillStyle = '#111319';
        context.fillRect(left, top, boxWidth, boxHeight);
      }
    }

    context.lineWidth = (flags.isSelected || flags.isLegalDropTarget ? 3 : flags.isNeighbor ? 2 : 1) / scale;
    context.strokeStyle = flags.isSelected
      ? '#4fb8e0'
      : flags.isLegalDropTarget
        ? dropStroke
        : flags.isNeighbor
          ? '#8fb4e0'
          : '#0b0e14';
    context.strokeRect(left, top, boxWidth, boxHeight);

    if (flags.isLegalDropTarget) {
      context.fillStyle = dropFill;
      context.fillRect(left, top, boxWidth, boxHeight);
    }

    if (flags.isHovered) {
      context.fillStyle = 'rgba(255, 255, 255, 0.25)';
      context.fillRect(left, top, boxWidth, boxHeight);
    }

    // A pending Attack Phase battle (PROJECT_RULES.md sections 9-14): a
    // dashed danger-red ring on top of everything else, so the player can
    // spot which regions still need combat resolved at a glance. The dashes
    // "march" (animated offset driven by `now`) so a contested region reads
    // as urgent/ongoing rather than a static decoration.
    if (flags.isContested) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 220);
      context.fillStyle = `rgba(255, 59, 48, ${0.22 + 0.2 * pulse})`;
      context.fillRect(left, top, boxWidth, boxHeight);
      this.drawBattleHighlight(context, scale, now, () => {
        context.rect(left, top, boxWidth, boxHeight);
      });
    }

    if (flags.isAttackDropTarget) {
      this.drawAttackTargetHighlight(context, scale, now, cx, cy, () => {
        context.rect(left, top, boxWidth, boxHeight);
      });
    } else if (flags.isLegalDropTarget) {
      this.drawMoveTargetHighlight(context, scale, now, cx, cy, () => {
        context.rect(left, top, boxWidth, boxHeight);
      });
    }

    // A contested region's name is on its battle badge, which would cover this one.
    if (!flags.isContested && (flags.isSelected || flags.isHovered || flags.isNeighbor || flags.isLegalDropTarget)) {
      // The printed values are too small to read until the map is zoomed in.
      const showValues = (flags.isHovered || flags.isSelected) && unitDetailAt(scale) === 'token';
      const label = showValues ? `${region.name} (income ${region.value}, factory ${region.factory})` : region.name;
      context.font = `${11 / scale}px Segoe UI, Roboto, sans-serif`;
      context.textAlign = 'center';
      // Regions along the top edge have no room above their flag.
      const isAtTop = top < 16 / scale;
      context.textBaseline = isAtTop ? 'top' : 'bottom';
      const halfWidth = context.measureText(label).width / 2 + 4 / scale;
      const labelX = clamp(cx, halfWidth, this.config.mapViewBoxWidth - halfWidth);
      const labelY = isAtTop ? top + boxHeight + 3 / scale : top - 3 / scale;
      context.lineJoin = 'round';
      context.lineWidth = 3 / scale;
      context.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      context.strokeText(label, labelX, labelY);
      context.fillStyle = '#e6e9f0';
      context.fillText(label, labelX, labelY);
    }

    drawInfluenceTokens(context, region, left + boxWidth, cy, factions, scale);
  }

  /**
   * An animated arrow from where a unit attacked from to the region/sea zone
   * it hit (Attack Moves/Attack phases): red for a pending battle, gold when
   * the unit simply walked in and captured the region. Dashes flow toward the
   * target so the direction reads even before looking at the arrowhead.
   */
  private drawAttackTrajectory(
    context: CanvasRenderingContext2D,
    fromPoint: RegionPoint,
    toPoint: RegionPoint,
    scale: number,
    now: number,
    captured: boolean,
  ): void {
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    const fromX = fromPoint.x * w;
    const fromY = fromPoint.y * h;
    const toX = toPoint.x * w;
    const toY = toPoint.y * h;
    const color = captured ? '#ffc933' : '#ff4d3d';
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const arrowLength = 20 / scale;
    // Stop the shaft inside the arrowhead so the dashes don't poke through its tip.
    const shaftEndX = toX - arrowLength * 0.7 * Math.cos(angle);
    const shaftEndY = toY - arrowLength * 0.7 * Math.sin(angle);

    context.save();
    context.lineCap = 'round';
    context.setLineDash([]);
    context.lineWidth = 7 / scale;
    context.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(shaftEndX, shaftEndY);
    context.stroke();

    const dash = 12 / scale;
    const gap = 8 / scale;
    context.setLineDash([dash, gap]);
    context.lineDashOffset = -((now / 22) % (dash + gap));
    context.lineWidth = 4 / scale;
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(shaftEndX, shaftEndY);
    context.stroke();
    context.restore();

    context.save();
    context.beginPath();
    context.arc(fromX, fromY, 6 / scale, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
    context.lineWidth = 2 / scale;
    context.strokeStyle = '#ffffff';
    context.stroke();

    context.beginPath();
    context.moveTo(toX, toY);
    context.lineTo(toX - arrowLength * Math.cos(angle - Math.PI / 7), toY - arrowLength * Math.sin(angle - Math.PI / 7));
    context.lineTo(toX - arrowLength * 0.65 * Math.cos(angle), toY - arrowLength * 0.65 * Math.sin(angle));
    context.lineTo(toX - arrowLength * Math.cos(angle + Math.PI / 7), toY - arrowLength * Math.sin(angle + Math.PI / 7));
    context.closePath();
    context.fillStyle = color;
    context.fill();
    context.lineWidth = 2 / scale;
    context.strokeStyle = '#ffffff';
    context.lineJoin = 'round';
    context.stroke();
    context.restore();
  }
}

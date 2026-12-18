import { GameConfig } from '../../../config/game.config';
import { Faction } from '../../../models/faction.model';
import { Region, RegionPoint } from '../../../models/region.model';
import { SeaZone } from '../../../models/sea-zone.model';
import { UnitInstance } from '../../../models/unit-instance.model';
import { MapGeometry } from '../interaction/map-geometry';
import { MapPoint, UnitDragState, ViewTransform } from '../../../interfaces/map-types';
import { DRAG_GHOST_ICON_SIZE_PX } from './unit-icon-config';
import { UnitIconLookup, drawUnitCluster, drawUnitIcon } from './unit-icon-renderer';
import { drawInfluenceTokens } from './influence-token-renderer';
import { ActiveMapEffect, drawMapEffects } from './effects-renderer';
import { ActiveProjectile, drawProjectiles } from './projectile-renderer';
import { ActiveUnitMove, unitMovePosition } from './unit-move-renderer';
import { ActiveFlagTransition, FLAG_TRANSITION_DURATION_MS } from './flag-transition';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { drawAmbientClouds, drawWavingFlag } from './ambient-map-animation';
import { drawMapBuildings, MapBuildingImageLookup } from './map-building-renderer';

export interface MapDrawParams {
  readonly context: CanvasRenderingContext2D;
  readonly view: ViewTransform;
  readonly mapImage: HTMLImageElement | null;
  readonly mapImageLoaded: boolean;
  readonly regions: readonly Region[];
  readonly regionsById: Readonly<Record<string, Region>>;
  readonly flagPaths: Readonly<Record<string, string>>;
  readonly selectedId: string | null;
  readonly neighborIds: readonly string[];
  readonly hoveredId: string | null;
  readonly seaZones: readonly SeaZone[];
  readonly seaZonesById: Readonly<Record<string, SeaZone>>;
  readonly unitsByRegion: Readonly<Record<string, readonly UnitInstance[]>>;
  readonly unitPanelsVisible: boolean;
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
  /** Declared-but-unfired Rocket System missile strikes (PROJECT_RULES.md section 15), launcher region -> target region, drawn as a trajectory line. */
  readonly missileStrikePreviews: readonly { readonly launcherRegionId: string; readonly targetRegionId: string }[];
  /** This turn's Attack Moves attacks as from -> to routes, drawn as animated arrows (see MapUiStore.attackTrajectories). */
  readonly attackTrajectories: readonly {
    readonly fromRegionId: string;
    readonly toRegionId: string;
    readonly captured: boolean;
  }[];
  /** Currently-animating attack/casualty/cyber/deploy bursts (WorldMapComponent's local effect queue, spawned from GameStore.mapEffectEvents). */
  readonly activeEffects: readonly ActiveMapEffect[];
  /** Missiles currently in flight (FireMissileCommand), timed to land with a matching entry in activeEffects. */
  readonly activeProjectiles: readonly ActiveProjectile[];
  /** Units currently sliding from their previous region/sea-zone to their new one instead of popping instantly. */
  readonly activeUnitMoves: readonly ActiveUnitMove[];
  /** Regions currently crossfading from their previous owner's flag to the current one. */
  readonly activeFlagTransitions: Readonly<Record<string, ActiveFlagTransition>>;
  readonly ambientAnimationEnabled: boolean;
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
  constructor(
    private readonly config: GameConfig,
    private readonly geometry: MapGeometry,
  ) {}

  draw(params: MapDrawParams): void {
    const { context, view } = params;
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    context.clearRect(0, 0, w, h);

    context.save();
    context.translate(view.panX, view.panY);
    context.scale(view.scale, view.scale);

    if (params.mapImageLoaded && params.mapImage) {
      context.drawImage(params.mapImage, 0, 0, w, h);
    } else {
      context.fillStyle = '#0b0e14';
      context.fillRect(0, 0, w, h);
    }

    if (params.ambientAnimationEnabled) {
      drawAmbientClouds(context, w, h, params.now);
    }

    drawMapBuildings(
      context,
      params.regionsById,
      w,
      h,
      params.getMapBuildingImage,
    );

    // A unit currently sliding between regions (activeUnitMoves) is drawn
    // separately as a traveling ghost below — omit it from its destination's
    // cluster here so it doesn't pop in there before the slide finishes.
    const movingUnitIds = new Set(params.activeUnitMoves.map((move) => move.unitInstanceId));

    const moveTargets = params.draggingUnit?.moveDestinations ?? [];
    const attackTargets = params.draggingUnit?.attackTargets ?? [];
    for (const region of params.regions) {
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

      const units = params.unitsByRegion[region.id];
      if (params.unitPanelsVisible && units && units.length > 0) {
        const visibleUnits = movingUnitIds.size > 0 ? units.filter((unit) => !movingUnitIds.has(unit.id)) : units;
        const anchor = this.geometry.iconAnchorFor(region.id, params.regionsById, params.seaZonesById, view.scale);
        if (anchor && visibleUnits.length > 0) {
          drawUnitCluster(
            context,
            anchor.x,
            anchor.y,
            visibleUnits,
            params.factions,
            view.scale,
            params.getUnitIcon,
            params.movableUnitIds,
          );
        }
      }
    }

    const loadTargets = params.draggingUnit?.loadTargets;
    for (const seaZone of params.seaZones) {
      const isLoadTarget = loadTargets?.has(seaZone.id) ?? false;
      const isAttackDropTarget = attackTargets.includes(seaZone.id);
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

      const units = params.unitsByRegion[seaZone.id];
      if (params.unitPanelsVisible && units && units.length > 0) {
        const visibleUnits = movingUnitIds.size > 0 ? units.filter((unit) => !movingUnitIds.has(unit.id)) : units;
        const anchor = this.geometry.iconAnchorFor(seaZone.id, params.regionsById, params.seaZonesById, view.scale);
        if (anchor && visibleUnits.length > 0) {
          drawUnitCluster(
            context,
            anchor.x,
            anchor.y,
            visibleUnits,
            params.factions,
            view.scale,
            params.getUnitIcon,
            params.movableUnitIds,
          );
        }
      }
    }

    for (const preview of params.missileStrikePreviews) {
      const from = params.regionsById[preview.launcherRegionId];
      const to = params.regionsById[preview.targetRegionId];
      if (from && to) {
        this.drawMissileTrajectory(context, from.position, to.position, view.scale);
      }
    }

    for (const route of params.attackTrajectories) {
      const from = params.regionsById[route.fromRegionId]?.position ?? params.seaZonesById[route.fromRegionId]?.position;
      const to = params.regionsById[route.toRegionId]?.position ?? params.seaZonesById[route.toRegionId]?.position;
      if (from && to) {
        this.drawAttackTrajectory(context, from, to, view.scale, params.now, route.captured);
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
    for (const move of params.unitPanelsVisible ? params.activeUnitMoves : []) {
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

    context.restore();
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
      this.drawBattleHighlight(context, scale, now, cx + radius * 0.75, cy - radius * 0.75, () => {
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
   * Eye-catching pending-battle marker shared by land regions and sea zones:
   * a pulsing red glow + solid ring, the marching-ants dashes on top, and a
   * crossed-swords badge at the given corner. `trace` adds the outline path
   * (rect/arc) to the context.
   */
  private drawBattleHighlight(
    context: CanvasRenderingContext2D,
    scale: number,
    now: number,
    badgeX: number,
    badgeY: number,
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

    const badgeRadius = 11 / scale;
    context.save();
    context.beginPath();
    context.arc(badgeX, badgeY, badgeRadius, 0, Math.PI * 2);
    context.fillStyle = `rgba(200, 40, 35, ${0.85 + 0.15 * pulse})`;
    context.fill();
    context.lineWidth = 1.5 / scale;
    context.strokeStyle = '#ffffff';
    context.stroke();
    context.fillStyle = '#ffffff';
    context.font = `${13 / scale}px Segoe UI Symbol, Segoe UI, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('⚔', badgeX, badgeY + 0.5 / scale);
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
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    const cx = region.position.x * w;
    const cy = region.position.y * h;
    const boxWidth = this.config.hotspot.widthFraction * w;
    const boxHeight = this.config.hotspot.heightFraction * h;
    const left = cx - boxWidth / 2;
    const top = cy - boxHeight / 2;

    // A legal drop target while dragging: green for a plain move, red for a
    // declared attack (so drag-to-attack reads clearly as hostile).
    const dropStroke = flags.isAttackDropTarget ? '#c0392b' : '#5cb85c';
    const dropFill = flags.isAttackDropTarget ? 'rgba(192, 57, 43, 0.25)' : 'rgba(92, 184, 92, 0.22)';

    // Draw the owner's actual flag image over the flag icon baked into the
    // map background. Redrawn every time regionFlagPaths() changes, so a
    // captured region visibly shows its new owner's flag — crossfading from
    // the previous owner's flag for FLAG_TRANSITION_DURATION_MS right after
    // a capture, instead of swapping instantly.
    const elapsed = flagTransition ? now - flagTransition.startedAt : Infinity;
    if (flagTransition && elapsed >= 0 && elapsed < FLAG_TRANSITION_DURATION_MS) {
      const t = elapsed / FLAG_TRANSITION_DURATION_MS;
      const previousPath = getOwnerFlagPath(flagTransition.previousOwnerId);
      const previousImage = getFlagImage(previousPath);
      const currentImage = getFlagImage(flagPath);
      if (previousImage.complete && previousImage.naturalWidth > 0) {
        drawWavingFlag(
          context,
          previousImage,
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
          currentImage,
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
    } else {
      const flagImage = getFlagImage(flagPath);
      if (flagImage.complete && flagImage.naturalWidth > 0) {
        drawWavingFlag(
          context,
          flagImage,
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
      this.drawBattleHighlight(context, scale, now, left + boxWidth, top, () => {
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

    if (flags.isSelected || flags.isHovered || flags.isNeighbor || flags.isLegalDropTarget || flags.isContested) {
      context.fillStyle = '#e6e9f0';
      context.font = `${11 / scale}px Segoe UI, Roboto, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'bottom';
      context.fillText(region.name, cx, top - 3 / scale);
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

  /**
   * A dashed orange line + arrowhead from a Rocket System's region to the
   * region it declared a missile strike on (PROJECT_RULES.md section 15) —
   * the launcher itself never moves, so this is the only visible sign of
   * the pending strike until its battle opens in the Attack Phase.
   */
  private drawMissileTrajectory(
    context: CanvasRenderingContext2D,
    fromPoint: RegionPoint,
    toPoint: RegionPoint,
    scale: number,
  ): void {
    const w = this.config.mapViewBoxWidth;
    const h = this.config.mapViewBoxHeight;
    const fromX = fromPoint.x * w;
    const fromY = fromPoint.y * h;
    const toX = toPoint.x * w;
    const toY = toPoint.y * h;
    const color = '#4fb8e0';

    context.save();
    context.setLineDash([8 / scale, 6 / scale]);
    context.lineWidth = 2 / scale;
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(toX, toY);
    context.stroke();
    context.restore();

    const angle = Math.atan2(toY - fromY, toX - fromX);
    const arrowLength = 12 / scale;
    context.save();
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(toX, toY);
    context.lineTo(
      toX - arrowLength * Math.cos(angle - Math.PI / 6),
      toY - arrowLength * Math.sin(angle - Math.PI / 6),
    );
    context.lineTo(
      toX - arrowLength * 0.6 * Math.cos(angle),
      toY - arrowLength * 0.6 * Math.sin(angle),
    );
    context.lineTo(
      toX - arrowLength * Math.cos(angle + Math.PI / 6),
      toY - arrowLength * Math.sin(angle + Math.PI / 6),
    );
    context.closePath();
    context.fill();
    context.restore();
  }
}

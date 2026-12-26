import { MapPoint } from '../../../../interfaces/map-types';
import { FigureKind } from '../../../../interfaces/unit-figure';
import { Faction } from '../../../../models/faction.model';
import { randomUnit } from '../../../../core/utils/random-unit.util';
import { createPuff } from '../ambience/ambience-images';
import { BattleFront } from './battle-front.util';
import { MarchingFigure, columnSize } from './column-renderer';
import { FIGURE_COLORS, FIGURE_KIND_BY_UNIT } from './figure.constants';
import { FigureUnit } from './figure-groups.util';
import { FigurePainter } from './figure-painter';
import {
  BATTLE_FRONT,
  FIREFIGHT_COLORS,
  FLIGHT_MS,
  IMPACT_MS,
  MAX_DEFENDERS_SHOWN,
  MUZZLE_FLASH_MS,
  TRACERS_PER_BURST,
  TRACER_GAP_MS,
  WEAPONS,
} from './firefight.constants';

interface Shooter {
  readonly kind: FigureKind;
  readonly muzzle: MapPoint;
}

/** The fight at the end of an attack arrow while its battle is still to be decided: both sides shooting at each other. */
export class FirefightRenderer {
  private readonly flash = createPuff(FIREFIGHT_COLORS.flash);
  private readonly blast = createPuff(FIREFIGHT_COLORS.blast);
  private readonly smoke = createPuff(FIREFIGHT_COLORS.smoke);
  private readonly trail = createPuff(FIREFIGHT_COLORS.trail);

  constructor(private readonly painter: FigurePainter) {}

  /** `seed` keeps several battles from firing in step. */
  draw(
    context: CanvasRenderingContext2D,
    attackers: readonly MarchingFigure[],
    defenders: readonly FigureUnit[],
    front: BattleFront,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
    seed: number,
  ): void {
    const facing = Math.atan2(front.attackers.y - front.defenders.y, front.attackers.x - front.defenders.x);
    const line = this.drawDefenders(context, defenders, front.defenders, facing, factions, scale, now);
    const charge = attackers
      .filter(({ ahead }) => ahead < BATTLE_FRONT.range)
      .map(({ kind, pose }): Shooter => ({ kind, muzzle: muzzleOf(kind, pose, pose.heading, scale) }));

    context.save();
    this.drawBattleSmoke(context, front, scale, now, seed);
    line.forEach((shooter, index) => this.drawFire(context, shooter, front.attackers, scale, now, seed + index * 7));
    charge.forEach((shooter, index) => this.drawFire(context, shooter, front.defenders, scale, now, seed + 50 + index * 7));
    context.restore();
  }

  private drawDefenders(
    context: CanvasRenderingContext2D,
    units: readonly FigureUnit[],
    middle: MapPoint,
    facing: number,
    factions: Readonly<Record<string, Faction>>,
    scale: number,
    now: number,
  ): readonly Shooter[] {
    return shownDefenders(units).flatMap(({ unitId, ownerId }, index, shown): Shooter[] => {
      const kind = FIGURE_KIND_BY_UNIT[unitId];
      if (!kind) {
        return [];
      }
      const aside = ((index - (shown.length - 1) / 2) * BATTLE_FRONT.spacing) / scale;
      const pose = { x: middle.x - Math.sin(facing) * aside, y: middle.y + Math.cos(facing) * aside, heading: facing };
      const color = factions[ownerId]?.color ?? FIGURE_COLORS.neutral;
      this.painter.draw(context, { kind, color }, pose, columnSize(kind, scale), 1, now, index, false);
      return [{ kind, muzzle: muzzleOf(kind, pose, facing, scale) }];
    });
  }

  private drawBattleSmoke(context: CanvasRenderingContext2D, front: BattleFront, scale: number, now: number, seed: number): void {
    const middle = { x: (front.attackers.x + front.defenders.x) / 2, y: (front.attackers.y + front.defenders.y) / 2 };
    for (let index = 0; index < 5; index += 1) {
      const cycle = now / 2600 + index / 5 + seed * 0.31;
      const age = cycle % 1;
      const place = seed + index * 13 + Math.floor(cycle) * 3;
      const x = middle.x + ((randomUnit(place) - 0.5) * 38 + age * 9) / scale;
      const y = middle.y + ((randomUnit(place + 1) - 0.5) * 26 - age * 15) / scale;
      this.drawPuff(context, this.smoke, x, y, (9 + age * 16) / scale, Math.min(1, age * 5) * (1 - age) * 0.75);
    }
  }

  private drawFire(context: CanvasRenderingContext2D, { kind, muzzle }: Shooter, aim: MapPoint, scale: number, now: number, seed: number): void {
    const weapon = WEAPONS[kind];
    const cycle = now / weapon.everyMs + randomUnit(seed);
    const elapsed = (cycle % 1) * weapon.everyMs;
    const shot = seed + Math.floor(cycle) * 5;
    const target = {
      x: aim.x + ((randomUnit(shot) - 0.5) * 34) / scale,
      y: aim.y + ((randomUnit(shot + 1) - 0.5) * 26) / scale,
    };
    const isHeavy = weapon.kind !== 'burst';
    const flight = FLIGHT_MS[weapon.kind];

    const sinceFlash = isHeavy ? elapsed : elapsed % TRACER_GAP_MS;
    if (elapsed < (isHeavy ? MUZZLE_FLASH_MS : TRACERS_PER_BURST * TRACER_GAP_MS)) {
      context.globalCompositeOperation = 'lighter';
      this.drawPuff(context, this.flash, muzzle.x, muzzle.y, (isHeavy ? 14 : 7) / scale, 1 - (0.6 * sinceFlash) / MUZZLE_FLASH_MS);
      context.globalCompositeOperation = 'source-over';
    }
    if (weapon.kind === 'burst') {
      for (let tracer = 0; tracer < TRACERS_PER_BURST; tracer += 1) {
        const share = (elapsed - tracer * TRACER_GAP_MS) / flight;
        if (share > 0 && share < 1) {
          drawStreak(context, muzzle, target, share, 0.3, 2 / scale);
        }
      }
      return;
    }
    const share = elapsed / flight;
    if (share < 1) {
      if (weapon.kind === 'rocket') {
        this.drawTrail(context, muzzle, target, share, scale);
      }
      drawStreak(context, muzzle, target, share, 0.16, 3 / scale);
    } else if (elapsed < flight + IMPACT_MS) {
      this.drawImpact(context, target, (elapsed - flight) / IMPACT_MS, scale);
    }
  }

  private drawTrail(context: CanvasRenderingContext2D, from: MapPoint, to: MapPoint, share: number, scale: number): void {
    for (let puff = 0; puff < 7; puff += 1) {
      const at = share * (puff / 7);
      this.drawPuff(context, this.trail, from.x + (to.x - from.x) * at, from.y + (to.y - from.y) * at, (3 + (1 - puff / 7) * 3) / scale, 0.5 * (puff / 7));
    }
  }

  private drawImpact(context: CanvasRenderingContext2D, { x, y }: MapPoint, age: number, scale: number): void {
    this.drawPuff(context, this.smoke, x, y - (age * 7) / scale, (9 + age * 13) / scale, (1 - age) * 0.85);
    context.globalCompositeOperation = 'lighter';
    this.drawPuff(context, this.blast, x, y, (10 + age * 13) / scale, (1 - age) ** 2);
    this.drawPuff(context, this.flash, x, y, (7 + age * 5) / scale, Math.max(0, 1 - age * 2.5));
    context.globalCompositeOperation = 'source-over';
  }

  private drawPuff(context: CanvasRenderingContext2D, puff: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number): void {
    context.globalAlpha = alpha;
    context.drawImage(puff, x - radius, y - radius, radius * 2, radius * 2);
  }
}

/** The defenders drawn at the front, one of every kind before a second of any. */
export function shownDefenders<T extends FigureUnit>(units: readonly T[]): readonly T[] {
  const firsts = units.filter((unit, index) => units.findIndex(({ unitId }) => unitId === unit.unitId) === index);
  return [...firsts, ...units.filter((unit) => !firsts.includes(unit))].slice(0, MAX_DEFENDERS_SHOWN);
}

function muzzleOf(kind: FigureKind, { x, y }: MapPoint, heading: number, scale: number): MapPoint {
  const size = columnSize(kind, scale);
  const reach = size * (kind === 'soldier' ? 0.3 : 0.48);
  // A soldier's position is at the feet, the rifle is higher up.
  return { x: x + Math.cos(heading) * reach, y: y + Math.sin(heading) * reach - (kind === 'soldier' ? size * 0.5 : 0) };
}

function drawStreak(context: CanvasRenderingContext2D, from: MapPoint, to: MapPoint, share: number, length: number, width: number): void {
  const tail = Math.max(0, share - length);
  context.globalAlpha = 1;
  context.strokeStyle = FIREFIGHT_COLORS.tracer;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail);
  context.lineTo(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);
  context.stroke();
}

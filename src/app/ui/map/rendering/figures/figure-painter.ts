import { FigureLook, FigurePose } from '../../../../interfaces/unit-figure';
import { createPuff } from '../ambience/ambience-images';
import {
  CAMERA_TILT,
  DUST_TRAIL,
  FIGURE_COLORS,
  FIGURE_TRAITS,
  FOAM_TRAIL,
  ROTOR,
  SOLDIER_FEET,
  TRAIL_FROM_PIXELS,
  Trail,
  WALK_FRAME_MS,
  sheetOf,
} from './figure.constants';
import { FigureSprite, FigureSprites } from './figure-sprites';
import { foreshortening } from './figure-view.util';

/** Draws one miniature with everything that moves around it: dust, wakes, contrails, rotors and shadows. */
export class FigurePainter {
  private readonly sprites = new FigureSprites();

  /** Call once the map is shown: figures then appear one by one instead of holding up a frame. */
  paintGradually(): void {
    this.sprites.paintGradually();
  }

  /** Whether a figure drawn since then had to be left out or shown in another size. */
  missedSince(time: number): boolean {
    return this.sprites.missedSince(time);
  }
  private readonly dust = createPuff(FIGURE_COLORS.dust);
  private readonly foam = createPuff(FIGURE_COLORS.foam);

  /** `size` is the miniature's length in map units; `seed` keeps neighbors from marching in lockstep. Standing still, it raises no dust. */
  draw(context: CanvasRenderingContext2D, look: FigureLook, pose: FigurePose, size: number, alpha: number, now: number, seed: number, isMoving = true): void {
    const { a, b } = context.getTransform();
    const pixels = size * Math.hypot(a, b);
    const { steps } = sheetOf(look.kind);
    const sprite = this.sprites.get(look, pixels, pose.heading, isMoving ? Math.floor(now / WALK_FRAME_MS + seed * 3) % steps : 0);
    if (!sprite) {
      return;
    }
    const { medium } = FIGURE_TRAITS[look.kind];
    context.save();
    context.globalAlpha = alpha;
    context.imageSmoothingQuality = 'high';
    context.translate(pose.x, pose.y);
    if (look.kind === 'soldier') {
      // Stands on the track; there are too few views to notice the rest of the turn.
      context.translate(0, -size * SOLDIER_FEET);
      drawSprite(context, look, { ...sprite, turn: 0 }, size);
      context.restore();
      return;
    }
    if (medium === 'air') {
      this.drawFlightShadow(context, look, pose, size, pixels, alpha);
      // Hovering in the air.
      context.translate(0, Math.sin(now / 620 + seed) * size * 0.05);
    }
    if (isMoving) {
      this.drawTraces(context, look, pose, size, pixels, alpha, now, seed);
    }
    drawSprite(context, look, sprite, size);
    if (look.kind === 'helicopter') {
      drawRotor(context, size, alpha, now + seed * 100);
    }
    context.restore();
  }

  private drawTraces(context: CanvasRenderingContext2D, look: FigureLook, pose: FigurePose, size: number, pixels: number, alpha: number, now: number, seed: number): void {
    const { medium } = FIGURE_TRAITS[look.kind];
    context.save();
    context.rotate(pose.heading);
    context.scale(foreshortening(pose.heading), 1);
    if (medium === 'sea') {
      drawBowWave(context, size, alpha);
    }
    if (medium !== 'air' && pixels >= TRAIL_FROM_PIXELS) {
      const [puff, trail] = medium === 'sea' ? [this.foam, FOAM_TRAIL] : [this.dust, DUST_TRAIL];
      drawTrail(context, puff, trail, size, alpha, now, seed);
    }
    if (look.kind === 'jet') {
      drawContrails(context, size, alpha);
    }
    context.restore();
  }

  private drawFlightShadow(context: CanvasRenderingContext2D, look: FigureLook, pose: FigurePose, size: number, pixels: number, alpha: number): void {
    const shadow = this.sprites.getShadow(look, pixels, pose.heading);
    if (shadow) {
      context.save();
      context.globalAlpha = alpha * 0.36;
      context.translate(size * 0.42, size * 0.5);
      drawSprite(context, look, shadow, size * 0.92);
      context.restore();
    }
  }
}

function drawSprite(context: CanvasRenderingContext2D, look: FigureLook, { sheet, x, y, side, turn }: FigureSprite, size: number): void {
  const { frame, length } = sheetOf(look.kind);
  const width = (size * frame) / length;
  context.save();
  context.rotate(turn);
  context.drawImage(sheet, x, y, side, side, -width / 2, -width / 2, width, width);
  context.restore();
}

/** Every puff stays about where it was left, spreading out and fading as the figure moves on. */
function drawTrail(context: CanvasRenderingContext2D, puff: HTMLCanvasElement, trail: Trail, size: number, alpha: number, now: number, seed: number): void {
  for (let index = 0; index < trail.puffs; index += 1) {
    const age = (now / trail.lifeMs + index / trail.puffs + seed * 0.37) % 1;
    const width = size * (trail.width + age * trail.growth);
    const sway = Math.sin(index * 2.4 + seed) * size * 0.05;
    context.globalAlpha = alpha * trail.strength * (1 - age) * Math.min(1, age * 8);
    context.drawImage(puff, -size * (trail.from + age * trail.reach) - width / 2, sway - width / 2, width, width);
  }
  context.globalAlpha = alpha;
}

/** The two crests spreading from the bow. */
function drawBowWave(context: CanvasRenderingContext2D, size: number, alpha: number): void {
  const fade = context.createLinearGradient(size * 0.45, 0, -size * 0.95, 0);
  fade.addColorStop(0, `${FIGURE_COLORS.foam}cc`);
  fade.addColorStop(0.5, `${FIGURE_COLORS.foam}55`);
  fade.addColorStop(1, `${FIGURE_COLORS.foam}00`);
  context.globalAlpha = alpha * 0.75;
  context.fillStyle = fade;
  context.beginPath();
  for (const side of [-1, 1]) {
    context.moveTo(size * 0.46, 0);
    context.quadraticCurveTo(size * 0.1, side * size * 0.17, -size * 0.95, side * size * 0.42);
    context.quadraticCurveTo(0, side * size * 0.12, size * 0.46, 0);
  }
  context.fill();
  context.globalAlpha = alpha;
}

function drawContrails(context: CanvasRenderingContext2D, size: number, alpha: number): void {
  const start = -size * 0.46;
  const length = size * 1.9;
  const fade = context.createLinearGradient(start, 0, start - length, 0);
  fade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  fade.addColorStop(0.12, 'rgba(255, 255, 255, 0.6)');
  fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.globalAlpha = alpha * 0.8;
  context.fillStyle = fade;
  context.beginPath();
  for (const side of [-1, 1]) {
    context.moveTo(start, side * size * 0.03);
    context.lineTo(start - length, side * size * 0.03);
    context.lineTo(start - length, side * size * 0.12);
    context.lineTo(start, side * size * 0.045);
  }
  context.fill();
  context.globalAlpha = alpha;
}

/** Lies flat above the cabin, so the tilted camera sees it as an oval. */
function drawRotor(context: CanvasRenderingContext2D, size: number, alpha: number, now: number): void {
  const reach = size * ROTOR.reach;
  context.translate(0, -size * ROTOR.height);
  context.scale(1, CAMERA_TILT);
  context.globalAlpha = alpha * 0.08;
  context.fillStyle = FIGURE_COLORS.rotorBlur;
  context.beginPath();
  context.arc(0, 0, reach, 0, Math.PI * 2);
  context.fill();
  context.rotate(now / ROTOR.turnMs);
  context.fillStyle = FIGURE_COLORS.rotor;
  for (let blade = 0; blade < ROTOR.blades; blade += 1) {
    context.rotate((Math.PI * 2) / ROTOR.blades);
    // The blade itself and the blur it drags along.
    context.globalAlpha = alpha * 0.13;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, reach, -0.38, 0);
    context.fill();
    context.globalAlpha = alpha * 0.85;
    context.fillRect(0, -size * 0.014, reach, size * 0.028);
  }
}

import { rollDie } from '../../../../engine/random';
import { BattlePoint } from '../../../../interfaces/battle-fx';
import { GROUND_LOOKS, GROUND_SHADE, GroundLook, RANDOM_STEPS, SCAR_PICTURE_SCALE } from './battle-fx.constants';

/** A crater (or patch of foam at sea) left by an explosion, stored relative to the canvas so it survives a resize. */
export interface BattleScar extends BattlePoint {
  readonly radius: number;
}

const pictures = new Map<string, HTMLImageElement>();

/** Paints the ground between the two armies: an aerial view of churned earth, or of open sea. */
export function drawBattleGround(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  naval: boolean,
  key: string,
  scars: readonly BattleScar[],
): void {
  const look = lookOf(naval);
  ctx.fillStyle = look.color;
  ctx.fillRect(0, 0, width, height);
  const picture = pictureOf(look.picture);
  if (isReady(picture)) {
    drawCover(ctx, picture, width, height, key);
  }
  for (const scar of scars) {
    drawScar(ctx, scar.x * width, scar.y * height, scar.radius, naval);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, GROUND_SHADE.edge);
  shade.addColorStop(0.5, GROUND_SHADE.middle);
  shade.addColorStop(1, GROUND_SHADE.edge);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
}

export function drawScar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, naval: boolean): void {
  const look = lookOf(naval);
  const picture = pictureOf(look.scars[Math.floor(x) % look.scars.length] ?? '');
  if (!isReady(picture)) {
    return;
  }
  const size = radius * SCAR_PICTURE_SCALE;
  ctx.save();
  ctx.globalAlpha = look.scarAlpha;
  ctx.drawImage(picture, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

/** Resolves once every picture of this ground can be drawn. One that fails to load leaves the plain color. */
export async function loadBattleGround(naval: boolean): Promise<void> {
  const look = lookOf(naval);
  await Promise.allSettled([look.picture, ...look.scars].map((path) => pictureOf(path).decode()));
}

function lookOf(naval: boolean): GroundLook {
  return naval ? GROUND_LOOKS.sea : GROUND_LOOKS.land;
}

function pictureOf(path: string): HTMLImageElement {
  const cached = pictures.get(path);
  if (cached) {
    return cached;
  }
  const picture = new Image();
  picture.src = path;
  pictures.set(path, picture);
  return picture;
}

function isReady(picture: HTMLImageElement): boolean {
  return picture.complete && picture.naturalWidth > 0;
}

/** Fills the field with one stretch of the picture. Each region always gets the same one, sometimes mirrored. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  picture: HTMLImageElement,
  width: number,
  height: number,
  key: string,
): void {
  const seed = [...key].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 7);
  const place = rollDie(seed, RANDOM_STEPS);
  const mirror = rollDie(place.nextSeed, 2).result === 1;
  const scale = Math.max(width / picture.naturalWidth, height / picture.naturalHeight);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  const sourceX = ((picture.naturalWidth - sourceWidth) * place.result) / RANDOM_STEPS;
  const sourceY = (picture.naturalHeight - sourceHeight) / 2;
  ctx.save();
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(picture, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
  ctx.restore();
}

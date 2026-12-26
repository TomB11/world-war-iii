import { BattlePoint, BattleShot } from '../../../../interfaces/battle-fx';
import { FX_COLORS, INTERCEPT_AT, MAX_PARTICLES, WEAPON_LOOKS, WeaponLook } from './battle-fx.constants';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  readonly life: number;
  readonly size: number;
  /** Size at the end of its life, as a multiple of `size`. */
  readonly growth: number;
  readonly gravity: number;
  readonly drag: number;
  readonly color: string;
  readonly alpha: number;
  readonly shape: 'puff' | 'spark' | 'ring';
  /** Glowing particles brighten whatever is behind them. */
  readonly glow: boolean;
}

interface Projectile {
  readonly shot: BattleShot;
  readonly look: WeaponLook;
  /** Negative until it leaves the barrel. */
  age: number;
  launched: boolean;
  interceptorSent: boolean;
}

export interface BattleImpact extends BattlePoint {
  readonly radius: number;
}

/**
 * Particle simulation behind the combat board's battlefield: shots, muzzle
 * flashes, explosions and drifting smoke. Purely cosmetic: it never reads or
 * changes game state and uses Math.random, not the game's seeded dice.
 */
export class BattleFxEngine {
  private particles: Particle[] = [];
  private projectiles: Projectile[] = [];
  private readonly puffs = new Map<string, HTMLCanvasElement>();
  private ambientTimer = 0;

  constructor(private readonly onImpact: (impact: BattleImpact) => void) {}

  naval = false;

  /** Whether every shot has landed. Smoke may still be drifting. */
  get isQuiet(): boolean {
    return this.projectiles.length === 0;
  }

  clear(): void {
    this.particles = [];
    this.projectiles = [];
  }

  fire(shot: BattleShot): void {
    const look = WEAPON_LOOKS[shot.weapon];
    for (let index = 0; index < look.burst; index += 1) {
      const scatter = look.burst > 1 ? 9 : 0;
      this.projectiles.push({
        shot: { ...shot, to: { x: shot.to.x + spread(scatter), y: shot.to.y + spread(scatter) } },
        look,
        age: -shot.delayMs - index * look.burstGapMs,
        launched: false,
        interceptorSent: false,
      });
    }
  }

  /** A unit is destroyed: a bigger blast with debris and lingering smoke. */
  destroy(at: BattlePoint): void {
    this.explode(at, 58, true);
    for (let index = 0; index < 9; index += 1) {
      this.add({ ...drift(at, 14), life: 1500 + Math.random() * 1500, size: 13, growth: 2.6, gravity: -16, color: FX_COLORS.darkSmoke, alpha: 0.6 });
    }
  }

  update(deltaMs: number, width: number, height: number): void {
    const seconds = deltaMs / 1000;
    this.projectiles = this.projectiles.filter((projectile) => this.advance(projectile, deltaMs));
    for (const particle of this.particles) {
      particle.age += deltaMs;
      const slow = Math.max(0, 1 - particle.drag * seconds);
      particle.vx *= slow;
      particle.vy = particle.vy * slow + particle.gravity * seconds;
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
    }
    this.particles = this.particles.filter((particle) => particle.age < particle.life).slice(-MAX_PARTICLES);
    this.drift(deltaMs, width, height);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // Fire goes over smoke, whichever was created first.
    for (const glow of [false, true]) {
      ctx.globalCompositeOperation = glow ? 'lighter' : 'source-over';
      for (const particle of this.particles) {
        if (particle.glow === glow) {
          this.drawParticle(ctx, particle);
        }
      }
    }
    for (const projectile of this.projectiles) {
      this.drawProjectile(ctx, projectile);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private advance(projectile: Projectile, deltaMs: number): boolean {
    const { shot, look } = projectile;
    projectile.age += deltaMs;
    if (projectile.age < 0) {
      return true;
    }
    if (!projectile.launched) {
      projectile.launched = true;
      this.muzzleFlash(shot.from, shot.to, look);
    }
    const progress = projectile.age / look.flightMs;
    if (look.smokeTrail) {
      const at = positionOf(projectile, progress);
      this.add({ ...drift(at, 6), life: 500 + look.width * 90, size: look.width * 1.1, growth: 3, color: this.isUnderwater(shot) ? FX_COLORS.spray : FX_COLORS.smoke, alpha: 0.45 });
    }
    if (!shot.interceptedFrom) {
      if (progress >= 1) {
        this.explode(shot.to, look.blast, shot.hit);
        return false;
      }
      return true;
    }
    const meetsAt = positionOf(projectile, INTERCEPT_AT);
    if (!projectile.interceptorSent && progress > INTERCEPT_AT - 0.3) {
      projectile.interceptorSent = true;
      this.muzzleFlash(shot.interceptedFrom, meetsAt, look);
    }
    if (projectile.interceptorSent) {
      const reach = Math.min(1, (progress - INTERCEPT_AT + 0.3) / 0.3);
      const { x, y } = lerp(shot.interceptedFrom, meetsAt, reach);
      this.add({ x, y, vx: 0, vy: 0, life: 260, size: 5, growth: 0.3, color: FX_COLORS.interceptor, alpha: 0.9, glow: true });
    }
    if (progress >= INTERCEPT_AT) {
      this.explode(meetsAt, look.blast * 0.7, true, false);
      return false;
    }
    return true;
  }

  private isUnderwater(shot: BattleShot): boolean {
    return shot.weapon === 'torpedo';
  }

  private muzzleFlash(from: BattlePoint, to: BattlePoint, look: WeaponLook): void {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    this.add({ ...from, vx: 0, vy: 0, life: 110, size: 9 + look.width * 4, growth: 0.4, color: FX_COLORS.flash, alpha: 0.95, glow: true });
    for (let index = 0; index < 2 + look.width; index += 1) {
      const speed = 40 + Math.random() * 90;
      this.add({ ...from, vx: Math.cos(angle + spread(0.5)) * speed, vy: Math.sin(angle + spread(0.5)) * speed, life: 420, size: 5, growth: 2.4, drag: 3, color: FX_COLORS.smoke, alpha: 0.35 });
    }
  }

  /** `scars` is off for a blast in mid-air, which leaves the ground alone. */
  private explode(at: BattlePoint, radius: number, fiery: boolean, scars = true): void {
    const dirt = this.naval ? FX_COLORS.spray : FX_COLORS.dirt;
    if (fiery) {
      this.add({ ...at, vx: 0, vy: 0, life: 170, size: radius * 1.5, growth: 0.6, color: FX_COLORS.flash, alpha: 1, glow: true });
      for (let index = 0; index < 7 + radius / 4; index += 1) {
        this.add({ ...drift(at, radius * 2.4), life: 340 + Math.random() * 380, size: radius * 0.62, growth: 0.35, drag: 3, color: index % 2 ? FX_COLORS.fire : FX_COLORS.ember, alpha: 0.85, glow: true });
      }
      this.add({ ...at, vx: 0, vy: 0, life: 380, size: radius * 0.5, growth: 3.4, color: FX_COLORS.flash, alpha: 0.28, shape: 'ring' });
    }
    const debris = Math.round(3 + radius * (fiery ? 0.35 : 0.6));
    for (let index = 0; index < debris; index += 1) {
      const angle = -Math.PI / 2 + spread(fiery ? Math.PI : 0.8);
      const speed = radius * (2 + Math.random() * 5);
      this.add({ ...at, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 380 + Math.random() * 420, size: 1.6, growth: 0.6, gravity: 260, color: fiery && index % 2 ? FX_COLORS.tracer : dirt, alpha: 0.95, shape: 'spark' });
    }
    for (let index = 0; index < 2 + radius / 9; index += 1) {
      this.add({ ...drift(at, radius), life: 700 + Math.random() * 800, size: radius * 0.5, growth: 2.3, gravity: -14, drag: 1.4, color: fiery ? FX_COLORS.smoke : dirt, alpha: 0.4 });
    }
    if (scars) {
      this.onImpact({ ...at, radius });
    }
  }

  /** Thin smoke rolling over no man's land, so the field is never completely still. */
  private drift(deltaMs: number, width: number, height: number): void {
    this.ambientTimer -= deltaMs;
    if (this.ambientTimer > 0) {
      return;
    }
    this.ambientTimer = 420;
    this.add({
      x: Math.random() * width,
      y: height * (0.36 + Math.random() * 0.28),
      vx: 10 + Math.random() * 16,
      vy: 0,
      life: 5200,
      size: 46,
      growth: 2,
      drag: 0,
      color: this.naval ? FX_COLORS.spray : FX_COLORS.smoke,
      alpha: this.naval ? 0.06 : 0.13,
    });
  }

  private add(
    particle: Pick<Particle, 'x' | 'y' | 'vx' | 'vy' | 'life' | 'size' | 'growth' | 'color' | 'alpha'> & Partial<Particle>,
  ): void {
    this.particles.push({ age: 0, gravity: 0, drag: 0.8, shape: 'puff', glow: false, ...particle });
  }

  private drawParticle(ctx: CanvasRenderingContext2D, particle: Particle): void {
    const progress = particle.age / particle.life;
    const size = particle.size * (1 + (particle.growth - 1) * progress);
    // Long-lived smoke fades in as well, so it never pops into view.
    const fadeIn = particle.life > 2000 ? Math.min(1, progress * 5) : 1;
    ctx.globalAlpha = particle.alpha * (1 - progress) * fadeIn;
    if (particle.shape === 'ring') {
      ctx.strokeStyle = particle.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(particle.x, particle.y, size, size * 0.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (particle.shape === 'spark') {
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - size, particle.y - size, size * 2, size * 2);
    } else {
      ctx.drawImage(this.puffOf(particle.color), particle.x - size, particle.y - size, size * 2, size * 2);
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, projectile: Projectile): void {
    if (projectile.age < 0) {
      return;
    }
    const { look } = projectile;
    const progress = projectile.age / look.flightMs;
    const head = positionOf(projectile, progress);
    const behind = positionOf(projectile, Math.max(0, progress - 0.04));
    const angle = Math.atan2(head.y - behind.y, head.x - behind.x);
    const tail = { x: head.x - Math.cos(angle) * look.streak, y: head.y - Math.sin(angle) * look.streak };
    const streak = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    streak.addColorStop(0, 'transparent');
    streak.addColorStop(1, FX_COLORS.tracer);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = streak;
    ctx.lineWidth = look.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    const glow = look.width * 3.2;
    ctx.drawImage(this.puffOf(FX_COLORS.fire), head.x - glow, head.y - glow, glow * 2, glow * 2);
  }

  /** Soft round sprite in one color, painted once and reused for every particle. */
  private puffOf(color: string): HTMLCanvasElement {
    const cached = this.puffs.get(color);
    if (cached) {
      return cached;
    }
    const sprite = document.createElement('canvas');
    sprite.width = 64;
    sprite.height = 64;
    const ctx = sprite.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, color);
      gradient.addColorStop(0.45, `${color}99`);
      gradient.addColorStop(1, `${color}00`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
    }
    this.puffs.set(color, sprite);
    return sprite;
  }
}

function spread(amount: number): number {
  return (Math.random() - 0.5) * 2 * amount;
}

function drift(at: BattlePoint, speed: number): BattlePoint & { vx: number; vy: number } {
  return { x: at.x + spread(3), y: at.y + spread(3), vx: spread(speed), vy: spread(speed) };
}

function lerp(from: BattlePoint, to: BattlePoint, progress: number): BattlePoint {
  return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
}

/** Where a projectile is on its way; an arcing one swings out sideways and comes back. */
function positionOf(projectile: Projectile, progress: number): BattlePoint {
  const { from, to } = projectile.shot;
  const { x, y } = lerp(from, to, progress);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const side = to.x >= from.x ? 1 : -1;
  return { x: x + Math.sin(progress * Math.PI) * distance * projectile.look.arc * side, y };
}

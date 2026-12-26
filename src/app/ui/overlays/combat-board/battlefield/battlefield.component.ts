import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { BattlePoint, BattleShot } from '../../../../interfaces/battle-fx';
import { prefersReducedMotion } from '../../../../core/utils/reduced-motion.util';
import { BattleFxEngine, BattleImpact } from './battle-fx-engine';
import { MAX_PIXEL_RATIO, MAX_SCARS } from './battle-fx.constants';
import { BattleScar, drawBattleGround, drawScar, loadBattleGround } from './battle-ground';

/**
 * The battlefield under and over the combat board: one canvas with the ground
 * (earth or sea, scarred by every explosion of this battle) behind the units,
 * and one with shots, blasts and smoke in front of them. It fills its nearest
 * positioned ancestor and never takes pointer events.
 */
@Component({
  selector: 'wwiii-battlefield',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './battlefield.component.html',
  styleUrl: './battlefield.component.scss',
})
export class BattlefieldComponent {
  readonly regionId = input.required<string>();
  /** Open sea instead of earth. */
  readonly naval = input<boolean>(false);
  /** An explosion touched the ground; the value is its radius. */
  readonly impact = output<number>();

  private readonly zone = inject(NgZone);
  private readonly ground = viewChild.required<ElementRef<HTMLCanvasElement>>('ground');
  private readonly fx = viewChild.required<ElementRef<HTMLCanvasElement>>('fx');
  private readonly engine = new BattleFxEngine((impact) => this.leaveScar(impact));
  private scars: readonly BattleScar[] = [];
  private frame = 0;
  private lastFrameAt = 0;

  constructor() {
    const resizeObserver = new ResizeObserver(() => this.resize());
    inject(DestroyRef).onDestroy(() => {
      resizeObserver.disconnect();
      cancelAnimationFrame(this.frame);
    });
    afterNextRender(() => {
      resizeObserver.observe(this.ground().nativeElement);
      if (!prefersReducedMotion()) {
        this.zone.runOutsideAngular(() => (this.frame = requestAnimationFrame((time) => this.tick(time))));
      }
    });
    effect(() => {
      this.regionId();
      const naval = this.naval();
      this.engine.naval = naval;
      this.engine.clear();
      this.scars = [];
      this.paintGround();
      void loadBattleGround(naval).then(() => this.paintGround());
    });
  }

  fire(shots: readonly BattleShot[]): void {
    shots.forEach((shot) => this.engine.fire(shot));
  }

  destroyAt(point: BattlePoint): void {
    this.engine.destroy(point);
  }

  /** Whether every shot has landed. */
  get isQuiet(): boolean {
    return this.engine.isQuiet;
  }

  /** Center of an element on the board, in this battlefield's coordinates. */
  pointOf(element: Element): BattlePoint {
    const origin = this.fx().nativeElement.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2 - origin.left, y: box.top + box.height / 2 - origin.top };
  }

  get size(): { readonly width: number; readonly height: number } {
    const canvas = this.fx().nativeElement;
    return { width: canvas.clientWidth, height: canvas.clientHeight };
  }

  private leaveScar(impact: BattleImpact): void {
    const { width, height } = this.size;
    if (width > 0 && height > 0 && impact.radius > 10) {
      const scar: BattleScar = { x: impact.x / width, y: impact.y / height, radius: impact.radius * 0.55 };
      this.scars = [...this.scars, scar].slice(-MAX_SCARS);
      const ctx = this.ground().nativeElement.getContext('2d');
      if (ctx) {
        drawScar(ctx, impact.x, impact.y, scar.radius, this.naval());
      }
    }
    this.impact.emit(impact.radius);
  }

  private resize(): void {
    const ratio = this.pixelRatio();
    const { width, height } = this.size;
    for (const canvas of [this.ground().nativeElement, this.fx().nativeElement]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    this.paintGround();
  }

  private paintGround(): void {
    const { width, height } = this.size;
    const ctx = this.ground().nativeElement.getContext('2d');
    if (!ctx || width === 0) {
      return;
    }
    const ratio = this.pixelRatio();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawBattleGround(ctx, width, height, this.naval(), this.regionId(), this.scars);
  }

  private tick(time: number): void {
    // A tab left in the background comes back with a huge gap: never simulate it in one jump.
    const delta = Math.min(50, time - (this.lastFrameAt || time));
    this.lastFrameAt = time;
    const { width, height } = this.size;
    const ctx = this.fx().nativeElement.getContext('2d');
    if (ctx) {
      const ratio = this.pixelRatio();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      this.engine.update(delta, width, height);
      this.engine.draw(ctx);
    }
    this.frame = requestAnimationFrame((next) => this.tick(next));
  }

  private pixelRatio(): number {
    return Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  }
}

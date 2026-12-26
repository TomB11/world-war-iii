import { BattleAftermath, MapPoint } from '../../../../interfaces/map-types';
import { FIRES_WHILE_BURNING, FIRES_WHILE_SMOLDERING } from './ambience.constants';
import { BURNING_SMOKE, SMOLDERING_SMOKE } from './fire.constants';
import { FirePainter } from './fire-painter';
import { pickFireSpots } from './fire-spots.util';
import { WaterLookup } from './water-lookup';

/** Scorched ground, small fires and drifting smoke where a battle was fought recently. */
export class AftermathRenderer {
  constructor(
    private readonly water: WaterLookup,
    private readonly painter: FirePainter,
  ) {}

  /** `center` is the battle's flag or sea zone marker, in map units. */
  draw(context: CanvasRenderingContext2D, aftermath: BattleAftermath, center: MapPoint, atSea: boolean, now: number): void {
    if (this.water.isWater(center) === null) {
      return;
    }
    const burning = aftermath.stage === 'burning';
    const count = burning ? FIRES_WHILE_BURNING : FIRES_WHILE_SMOLDERING;
    const spots = pickFireSpots(center, atSea, count, (point) => this.water.isWater(point) === true);
    context.save();
    spots.forEach((spot, index) => {
      const seed = center.x + index * 17;
      this.painter.drawScorch(context, spot, burning ? 0.7 : 0.5);
      this.painter.drawSmoke(context, spot, burning ? BURNING_SMOKE : SMOLDERING_SMOKE, seed, now);
      if (burning) {
        this.painter.drawFire(context, spot, 1, seed, now);
      }
    });
    context.restore();
  }
}

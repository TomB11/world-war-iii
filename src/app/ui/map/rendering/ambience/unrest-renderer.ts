import { CapitalUnrest } from '../../../../interfaces/map-types';
import { Region } from '../../../../models/region.model';
import { cityCenter } from '../landmark.util';
import { MAP_BUILDINGS } from '../map-building-catalog';
import { FirePainter } from './fire-painter';
import {
  CAPITAL_LANDMARKS,
  STREET_FIRES,
  STREET_FIRE_SIZE,
  UNREST_FIRES,
  UNREST_SMOKE,
  UNREST_SMOKE_COLUMNS,
} from './fire.constants';

/** Fires in the streets of an unhappy faction's capital and dark smoke above it, worse with every rebellion level. */
export class UnrestRenderer {
  constructor(
    private readonly mapWidth: number,
    private readonly mapHeight: number,
    private readonly painter: FirePainter,
  ) {}

  draw(context: CanvasRenderingContext2D, { level }: CapitalUnrest, capital: Region, now: number): void {
    const landmark = MAP_BUILDINGS.find(({ imagePath }) => imagePath === CAPITAL_LANDMARKS[capital.id]);
    if (!landmark) {
      return;
    }
    const center = cityCenter(capital, landmark, this.mapWidth, this.mapHeight);
    const spots = STREET_FIRES.slice(0, UNREST_FIRES[level - 1]).map(({ x, y }) => ({ x: center.x + x, y: center.y + y }));
    context.save();
    spots.slice(0, UNREST_SMOKE_COLUMNS[level - 1]).forEach((spot, index) => {
      this.painter.drawSmoke(context, spot, UNREST_SMOKE, center.x + index * 29, now);
    });
    spots.forEach((spot, index) => this.painter.drawFire(context, spot, STREET_FIRE_SIZE, center.y + index * 13, now));
    context.restore();
  }
}

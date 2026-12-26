import { AttackTrajectory } from '../../../../interfaces/map-types';
import { UnitInstance } from '../../../../models/unit-instance.model';
import { ActiveUnitMove } from '../unit-move-renderer';

/** Units on their one-time way from one place to another. */
export interface March {
  readonly fromRegionId: string;
  readonly toRegionId: string;
  readonly units: readonly UnitInstance[];
  readonly startedAt: number;
}

type UnitsByLocation = Readonly<Record<string, readonly UnitInstance[]>>;

export const MARCH_MS = 1900;
/** Units sent the same way within this time walk in one column. */
const SAME_MARCH_MS = 150;

/** Turns single moves into columns. Cargo is left out while its ship sails, and so are the units in `except`. */
export function marchesOf(moves: readonly ActiveUnitMove[], unitsByLocation: UnitsByLocation, except: ReadonlySet<string>): readonly March[] {
  const marches: March[] = [];
  for (const { unitInstanceId, fromRegionId, toRegionId, startedAt } of moves) {
    const unit = unitsByLocation[toRegionId]?.find(({ id }) => id === unitInstanceId);
    if (!unit || unit.transportedBy !== null || except.has(unitInstanceId)) {
      continue;
    }
    const index = marches.findIndex(
      (march) => march.fromRegionId === fromRegionId && march.toRegionId === toRegionId && startedAt - march.startedAt < SAME_MARCH_MS,
    );
    const march = marches[index] ?? { fromRegionId, toRegionId, units: [], startedAt };
    marches[index === -1 ? marches.length : index] = { ...march, units: [...march.units, unit] };
  }
  return marches;
}

/** Notices when a battle was won, and lets the attackers who are left march in. */
export class VictoryMarches {
  private battles = new Map<string, AttackTrajectory>();
  private marches: readonly March[] = [];

  /** While the battle window covers the map, a victory is kept for later, so it is not missed. */
  update(routes: readonly AttackTrajectory[], unitsByLocation: UnitsByLocation, covered: boolean, now: number): readonly March[] {
    this.marches = this.marches.filter(({ startedAt }) => now - startedAt < MARCH_MS);
    const open = new Map(routes.map((route) => [`${route.fromRegionId}>${route.toRegionId}`, route]));
    for (const [key, battle] of covered ? [] : this.battles) {
      if (open.has(key)) {
        continue;
      }
      this.battles.delete(key);
      const units = battle.units.filter(({ id }) => unitsByLocation[battle.toRegionId]?.some((unit) => unit.id === id));
      if (units.length > 0) {
        this.marches = [...this.marches, { fromRegionId: battle.fromRegionId, toRegionId: battle.toRegionId, units, startedAt: now }];
      }
    }
    for (const [key, route] of open) {
      if (route.defenders.length > 0) {
        this.battles.set(key, route);
      }
    }
    return this.marches;
  }
}

import { FigureKind } from '../../../../interfaces/unit-figure';
import { COLUMN, COLUMN_ORDER, FIGURE_KIND_BY_UNIT, FIGURE_TRAITS } from './figure.constants';

/** What a miniature needs to know about the unit it stands for. */
export interface FigureUnit {
  readonly unitId: string;
  readonly ownerId: string;
}

export interface FigureGroup {
  readonly kind: FigureKind;
  readonly ownerId: string;
  readonly units: number;
}

/** One miniature in a column and how far behind the front it walks, in screen pixels. */
export interface ColumnMember {
  readonly kind: FigureKind;
  readonly ownerId: string;
  readonly behind: number;
}

/** Units that look the same and belong together, in marching order. */
export function groupFigures(units: readonly FigureUnit[]): readonly FigureGroup[] {
  const groups = new Map<string, FigureGroup>();
  for (const { unitId, ownerId } of units) {
    const kind = FIGURE_KIND_BY_UNIT[unitId];
    if (kind) {
      const key = `${ownerId}:${kind}`;
      groups.set(key, { kind, ownerId, units: (groups.get(key)?.units ?? 0) + 1 });
    }
  }
  return [...groups.values()].sort(
    (a, b) => COLUMN_ORDER.indexOf(a.kind) - COLUMN_ORDER.indexOf(b.kind) || a.ownerId.localeCompare(b.ownerId),
  );
}

/** Lines the units up one behind another; `length` is how much of the arrow the whole column takes up. */
export function buildColumn(units: readonly FigureUnit[]): { readonly members: readonly ColumnMember[]; readonly length: number } {
  const members: ColumnMember[] = [];
  let behind = 0;
  for (const group of groupFigures(units)) {
    const { size, spacing, perUnit } = FIGURE_TRAITS[group.kind];
    for (let unit = 0; unit < group.units; unit += 1) {
      for (let figure = 0; figure < perUnit && members.length < COLUMN.maxFigures; figure += 1) {
        members.push({ kind: group.kind, ownerId: group.ownerId, behind });
        behind += size * COLUMN.sizePerUnit * spacing;
      }
      behind += COLUMN.unitGap;
    }
  }
  return { members, length: behind };
}

/** One declared missile strike as the map draws it. */
export interface MissileStrikePreview {
  readonly launcherRegionId: string;
  readonly targetRegionId: string;
  /** 0 for the first missile on this route, 1 for the second... so their arcs do not cover each other. */
  readonly lane: number;
}

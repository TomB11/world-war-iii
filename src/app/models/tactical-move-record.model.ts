/** A Tactical Moves action that can be reversed before leaving the phase. */
export interface TacticalMoveRecord {
  readonly unitInstanceId: string;
  readonly fromRegionId: string;
  readonly toRegionId: string;
  readonly movesBefore: number;
}

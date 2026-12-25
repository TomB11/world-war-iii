/** Who has met a win condition (PROJECT_RULES.txt section 2): `winnerId` is a player id for a solo win, a team id for a team win. */
export interface VictoryStatus {
  readonly winnerId: string;
  readonly type: 'solo' | 'team';
  readonly starCount: number;
}

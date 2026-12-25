/** Resolution of the AI's judgement errors (see misjudgement). */
export const NOISE_STEPS = 1000;

/** BattleOdds drops the oldest half of its cache once it grows past this, so a long session cannot leak memory. */
export const MAX_CACHED_FORECASTS = 20000;

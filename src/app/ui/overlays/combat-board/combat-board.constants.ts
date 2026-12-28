/** Attack/Defense values a unit can have (PROJECT_RULES.md sections 9-14) — the fixed 5 columns of the combat board. */
export const COMBAT_COLUMNS: readonly number[] = [1, 2, 3, 4, 5];

/** How long a die tumbles through random faces before it lands. */
export const TUMBLE_DURATION_MS = 650;

/** Time for the shots of one volley to cross the field and land, once the dice are down. */
export const VOLLEY_DURATION_MS = 850;

/** Units of one volley open fire spread over this long instead of all at once. */
export const VOLLEY_SPREAD_MS = 320;

/** From launching a missile until its result appears. */
export const MISSILE_FLIGHT_MS = 1250;

/** Pause after the last unit falls, so its explosion is seen before the battle report. */
export const FINAL_BLOW_MS = 900;

/** Pause before a defender nobody commands gives up a unit, so each loss can be followed. */
export const AUTOMATIC_CASUALTY_MS = 700;

/** The same pause after a missile hit: long enough to read its dice, which disappear with the casualty. */
export const AUTOMATIC_MISSILE_CASUALTY_MS = 2000;

/** How long the result of a finished missile strike stays up before the board returns to the battle. */
export const MISSILE_RESULT_MS = 4500;

/** Marks the armed missile's slot, where unit slots carry their unit instance id. */
export const ARMED_MISSILE_SLOT_ID = 'armed-missile';
/** If shots are still in the air when the board is due to go on, how often and how many times to check again. */
export const HOLD_RECHECK_MS = 100;
export const HOLD_MAX_RECHECKS = 15;

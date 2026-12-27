/** One moment of an AI turn the player gets to watch: where the camera looks, what the caption says and for how long. */
export interface AiBeat {
  readonly playerId: string;
  readonly caption: string;
  /** Region or sea zone to fly to, or 'world' for the whole map; without it the camera stays where it is. */
  readonly lookAt?: string;
  readonly holdMs: number;
}

/** A piece of an AI turn that pauses at every beat; once run to its end the turn is played, watched or not. */
export type AiScript<T = void> = Generator<AiBeat, T, void>;

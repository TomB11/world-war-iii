/** One choice on the solo setup screen (an AI doctrine or a difficulty). */
export interface SoloSetupOption<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly description: string;
}

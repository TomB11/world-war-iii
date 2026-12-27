/** One full-screen page of the prologue story. */
export interface PrologueChapter {
  readonly title: string;
  readonly image: string;
  /** Sentence set apart above the story text. */
  readonly lead?: string;
  readonly paragraphs: readonly string[];
  /** What the page shows besides its text. */
  readonly extra?: 'factions' | 'comparison' | 'orders';
}

/** One side of the alliance comparison page. */
export interface PrologueAlliance {
  readonly side: 'west' | 'east';
  readonly name: string;
  readonly motto: string;
  readonly strengths: readonly PrologueStrength[];
  readonly factions: readonly PrologueFaction[];
}

export interface PrologueStrength {
  readonly name: string;
  readonly text: string;
}

export interface PrologueFaction {
  readonly id: string;
  readonly name: string;
  readonly headquarters: string;
}

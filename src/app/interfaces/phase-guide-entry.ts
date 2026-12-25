/** One picture card in a phase guide: a game screenshot with a short caption. */
export interface PhaseGuideStep {
  /** Path of a 16:10 screenshot in assets/guide. */
  readonly image: string;
  readonly alt: string;
  readonly title: string;
  readonly text: string;
}

export interface PhaseGuideEntry {
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly PhaseGuideStep[];
  readonly tip: string;
}

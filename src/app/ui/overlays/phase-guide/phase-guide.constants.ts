import { GamePhase } from '../../../models/game-state.model';

export interface PhaseGuideEntry {
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly tip: string;
}

/** Plain-language "how to play this phase" copy, one entry per phase (PROJECT_RULES.txt sections 4-19). */
export const PHASE_GUIDES: Readonly<Record<GamePhase, PhaseGuideEntry>> = {
  buyUnits: {
    title: 'Buy Units',
    summary: 'Spend your treasury on forces. Nothing you buy lands on the map yet — it waits in your Reserve.',
    steps: [
      'Check your treasury in the Economy window. Drag it by its title bar, or close it, to see the map.',
      'Buy the units or missiles you want — they go to your Reserve.',
      'Optionally spend money to raise Citizen Satisfaction (1 money = 1 point).',
      'Press "Advance Phase" when you are done.',
    ],
    tip: 'Money can never go negative, so you can only buy what you can afford.',
  },
  cyberAttack: {
    title: 'Cyber Attack',
    summary: 'You get ONE cyber action per turn. The fee is paid even if the roll fails.',
    steps: [
      'Open the Cyber Attack panel.',
      'Pick Hack (steal money from an enemy), Political Influence (win over a neutral region) or Upgrade Hack Level.',
      'Choose a target if asked, then confirm.',
      'Press "Advance Phase" to continue.',
    ],
    tip: 'This phase is optional — you can skip it by advancing right away.',
  },
  attackMoves: {
    title: 'Attack Moves',
    summary: 'Move units into enemy or neutral regions to start fights. Only attacks are allowed in this phase.',
    steps: [
      'Units outlined in gold can reach an enemy target.',
      'Drag a unit onto a red-highlighted region to attack it.',
      'Repeat for every attack you want to make.',
      'Press "Advance Phase" when you are done.',
    ],
    tip: 'Moving within your own territory happens later, in Tactical Moves.',
  },
  attack: {
    title: 'Attack',
    summary: 'The attacks you declared are resolved now.',
    steps: [
      'Missile strikes are resolved first.',
      'An undefended region is captured immediately.',
      'A defended region is contested — open its combat board and roll the dice.',
      'Press "Advance Phase" once every battle is finished — until then it takes you to one that is still open.',
    ],
    tip: 'Capturing by force lowers Citizen Satisfaction; political takeover does not.',
  },
  tacticalMoves: {
    title: 'Tactical Moves',
    summary: 'Reposition units that did NOT fight this turn, inside territory you already own.',
    steps: [
      'Units outlined in gold are free to move.',
      'Drag them to a friendly region within reach.',
      'Enemy and neutral regions are off limits here.',
      'Press "Advance Phase" when you are done.',
    ],
    tip: 'Units that fought this turn cannot move in this phase.',
  },
  placeNewUnits: {
    title: 'Place New Units',
    summary: 'Units bought this turn leave your Reserve and are deployed onto the map.',
    steps: [
      'Pick a purchased unit in the side panel.',
      'Click a highlighted factory region you control to place it.',
      'Repeat until everything is placed.',
      'Press "Advance Phase" when you are done.',
    ],
    tip: "A region's production capacity limits how many units can be placed there.",
  },
  collectIncome: {
    title: 'Collect Income',
    summary: 'Nothing to do — income is added to your treasury automatically.',
    steps: [
      'Income is the total value of the regions you control.',
      'Citizen Satisfaction and rebellion can modify it.',
      'Press "Advance Phase" to receive it and pass the turn to the next faction.',
    ],
    tip: 'You cannot miss or forget this step.',
  },
};

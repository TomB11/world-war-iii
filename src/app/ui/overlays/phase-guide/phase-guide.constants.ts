import { PhaseGuideEntry } from '../../../interfaces/phase-guide-entry';
import { GamePhase } from '../../../models/game-state.model';

/**
 * Picture-first "how to play this phase" copy, one entry per phase
 * (PROJECT_RULES.txt sections 4-19). Each step is a real game screenshot with
 * a short caption: retake the matching file in assets/guide when the part of
 * the game it shows changes.
 */
export const PHASE_GUIDES: Readonly<Record<GamePhase, PhaseGuideEntry>> = {
  buyUnits: {
    title: 'Buy Units',
    summary: 'Spend your treasury on forces. Everything you buy waits in your Reserve until Place New Units.',
    steps: [
      {
        image: 'assets/guide/buy-units-treasury.jpg',
        alt: 'Flag, treasury and income in the top bar',
        title: 'Check your money',
        text: 'The top bar shows your treasury and, after the plus, your income per turn.',
      },
      {
        image: 'assets/guide/buy-units-shop.jpg',
        alt: 'Unit shop with the Tank card selected and a Buy button',
        title: 'Buy units',
        text: 'Pick a card, set the amount and press Buy.',
      },
      {
        image: 'assets/guide/buy-units-missiles.jpg',
        alt: 'Missile Type A and Missile Type B shop cards',
        title: 'Stock up on missiles',
        text: 'Each strike uses one. You also need a Rocket System or a Destroyer to launch it.',
      },
      {
        image: 'assets/guide/buy-units-satisfaction.jpg',
        alt: 'Amount to spend and the Raise satisfaction button',
        title: 'Keep citizens happy',
        text: 'Satisfaction drops every turn. Spend money here to raise it.',
      },
    ],
    tip: 'Hide the shop with the button next to Next phase to see the whole map.',
  },
  cyberAttack: {
    title: 'Cyber Attack',
    summary: 'You get one cyber action per turn. The fee is paid even if the roll fails.',
    steps: [
      {
        image: 'assets/guide/cyber-attack-actions.jpg',
        alt: 'Cyber attack panel with Hack, Influence and Raise hack level',
        title: 'Pick one action',
        text: 'Hack, Influence or Raise hack level. The price is on the right.',
      },
      {
        image: 'assets/guide/cyber-attack-hack.jpg',
        alt: 'Enemy region marked green as a hacking target',
        title: 'Hack an enemy',
        text: 'Click a green enemy region. Roll your own hack level or less, then two more dice decide how much you steal. Raising your level makes every later hack easier.',
      },
      {
        image: 'assets/guide/cyber-attack-influence.jpg',
        alt: 'Neutral region marked green as an influence target',
        title: 'Win over a neutral',
        text: 'Click a green neutral region and roll the number shown on the button. Enough influence tokens make it yours without a fight.',
      },
    ],
    tip: 'This phase is optional. You can skip it by advancing right away.',
  },
  attackMoves: {
    title: 'Attack Moves',
    summary: 'Declare your attacks. The battles themselves are fought in the next phase.',
    steps: [
      {
        image: 'assets/guide/attack-moves-targets.jpg',
        alt: 'Enemy regions marked with orange crosshairs while a tank is dragged',
        title: 'Drag a unit',
        text: 'Regions it can attack light up with an orange crosshair. On a touch screen, tap the unit, then its target.',
      },
      {
        image: 'assets/guide/attack-moves-arrow.jpg',
        alt: 'Red dashed arrow from East Europe to C. West Russia',
        title: 'Drop it on a target',
        text: 'A red arrow marks the attack. Send more units to make it stronger.',
      },
      {
        image: 'assets/guide/attack-moves-missile.jpg',
        alt: 'Blue missile arc from East Europe to S. West Russia',
        title: 'Launch a missile strike',
        text: 'Drag a Rocket System or Destroyer onto a defended target. Several can strike the same region.',
      },
      {
        image: 'assets/guide/attack-moves-aircraft.jpg',
        alt: 'Red attack arrow from land to enemy ships in a sea zone',
        title: 'Bomb enemy ships',
        text: 'Fighters and Helicopters can attack ships. They fly back after a win.',
      },
      {
        image: 'assets/guide/attack-moves-landing.jpg',
        alt: 'Red attack arrow from a transport at sea to a coastal region',
        title: 'Land from the sea',
        text: 'Drag a unit from a transport onto an enemy coast. Your units can also board and land from the ships of your allies.',
      },
      {
        image: 'assets/guide/attack-moves-cancel.jpg',
        alt: 'List of attacks this turn with a Cancel button',
        title: 'Change your mind',
        text: 'Every declared attack, ship move and boarding can be cancelled in the list on the map.',
      },
    ],
    tip: 'Missiles work alone or alongside an attack. Each destroys one unit at most, and missiles alone never capture a region.',
  },
  attack: {
    title: 'Attack',
    summary: 'Resolve every battle you declared. Undefended regions are captured right away.',
    steps: [
      {
        image: 'assets/guide/attack-battles.jpg',
        alt: 'Map with two battle markers',
        title: 'Open a battle',
        text: 'Click a region with a crossed-swords marker.',
      },
      {
        image: 'assets/guide/attack-missile.jpg',
        alt: 'Combat board with an armed missile and the Roll missile dice button',
        title: 'Missiles go first',
        text: 'Choose a missile and roll, once per launcher. Each hit destroys one defender.',
      },
      {
        image: 'assets/guide/attack-roll.jpg',
        alt: 'Combat board with the Roll attacker dice button',
        title: 'Roll the dice',
        text: 'Each unit rolls one die and hits on its column number or less.',
      },
      {
        image: 'assets/guide/attack-casualties.jpg',
        alt: 'Combat board asking to remove the casualties',
        title: 'Remove casualties',
        text: 'Each hit costs one unit. Click the ones you lose; computer and neutral defenders choose their own.',
      },
      {
        image: 'assets/guide/attack-result.jpg',
        alt: 'Victory report saying the region was captured',
        title: 'Win the region',
        text: 'Beat every defender with a ground unit left to capture the region. A region taken from a teammate goes back to that teammate.',
      },
      {
        image: 'assets/guide/attack-advance.jpg',
        alt: 'Battles left to resolve next to the Next phase button',
        title: 'Finish every battle',
        text: 'The bottom bar shows how many battles are left.',
      },
    ],
    tip: 'Capturing a neutral region by force lowers your Citizen Satisfaction. So does losing a region of your own.',
  },
  tacticalMoves: {
    title: 'Tactical Moves',
    summary: 'Move units that did not fight or sail this turn. No attacks in this phase.',
    steps: [
      {
        image: 'assets/guide/tactical-moves-units.jpg',
        alt: 'Friendly units with light blue outlines on the map',
        title: 'Find free units',
        text: 'Units with a light blue outline can still move.',
      },
      {
        image: 'assets/guide/tactical-moves-drag.jpg',
        alt: 'Friendly regions marked green while a tank is dragged',
        title: 'Drag to a green region',
        text: 'Green marks every friendly region within reach. On a touch screen, tap the unit, then the region.',
      },
      {
        image: 'assets/guide/tactical-moves-transport.jpg',
        alt: 'Tank dragged from Norway Sweden towards a transport in sea zone 14',
        title: 'Load a transport',
        text: 'Drag a unit onto a transport waiting off its coast. Fighters and Helicopters can also fly out to a ship within their range.',
      },
      {
        image: 'assets/guide/tactical-moves-cancel.jpg',
        alt: 'List of tactical moves this turn with a Cancel button',
        title: 'Take a move back',
        text: 'Every move can be cancelled in the list on the map. Drag the list by its title bar if it is in your way.',
      },
    ],
    tip: 'Use this phase to guard your border and your capital before the enemy turn.',
  },
  placeNewUnits: {
    title: 'Place New Units',
    summary: 'Bring the units from your Reserve onto the map.',
    steps: [
      {
        image: 'assets/guide/place-new-units-reserve.jpg',
        alt: 'Deploy units panel with the Tank card selected',
        title: 'Pick a unit',
        text: 'Choose one from your Reserve below the map.',
      },
      {
        image: 'assets/guide/place-new-units-regions.jpg',
        alt: 'Friendly factory regions marked green on the map',
        title: 'Click a green region',
        text: 'Those are your factories that can still produce this turn.',
      },
      {
        image: 'assets/guide/place-new-units-capacity.jpg',
        alt: 'Region flag with the gear number highlighted',
        title: 'Watch the capacity',
        text: 'The gear shows how many units a region can produce per turn.',
      },
      {
        image: 'assets/guide/place-new-units-ships.jpg',
        alt: 'Sea zone next to a friendly coast marked green',
        title: 'Ships go to sea',
        text: 'Place them in a green sea zone next to one of your factories.',
      },
    ],
    tip: 'A region captured this turn cannot produce units yet. Missiles stay in your Reserve.',
  },
  collectIncome: {
    title: 'Collect Income',
    summary: 'Nothing to do here. Your income is added automatically when you end the turn.',
    steps: [
      {
        image: 'assets/guide/collect-income-value.jpg',
        alt: 'Region flag with the coin number highlighted',
        title: 'Regions earn money',
        text: 'The coin shows how much a region pays each turn.',
      },
      {
        image: 'assets/guide/collect-income-satisfaction.jpg',
        alt: 'Satisfaction gauge highlighted in the top bar',
        title: 'Satisfaction matters',
        text: 'The gold zone adds bonus income. The red zone brings rebellion.',
      },
      {
        image: 'assets/guide/collect-income-stats.jpg',
        alt: 'Treasury and income in the top bar',
        title: 'See your total',
        text: 'The number after the plus is what you are about to receive.',
      },
      {
        image: 'assets/guide/collect-income-end-turn.jpg',
        alt: 'End turn button',
        title: 'End your turn',
        text: 'You get paid and the next faction plays.',
      },
    ],
    tip: 'More regions mean more income, so protect the ones with the highest coin value.',
  },
};

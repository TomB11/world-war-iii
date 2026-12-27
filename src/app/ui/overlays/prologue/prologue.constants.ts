import { PrologueAlliance, PrologueChapter } from '../../../interfaces/prologue-chapter';

/** The story in reading order. */
export const PROLOGUE_CHAPTERS: readonly PrologueChapter[] = [
  {
    title: 'The fall of the old world',
    image: 'assets/menu/prologue/old-world.webp',
    lead: 'Year 2100.',
    paragraphs: [
      'Humanity entered its final century of the old world. Climate disasters, economic collapse, cyber warfare and political division pushed every nation to the edge.',
      'Governments failed. Alliances weakened. Trust disappeared.',
    ],
  },
  {
    title: 'The age of crisis',
    image: 'assets/menu/prologue/crisis.webp',
    paragraphs: [
      'Decades of crises reshaped civilization. Global trade collapsed. Entire economies disappeared overnight.',
      'Artificial intelligence became the most valuable weapon on Earth. Whoever controlled information controlled nations.',
    ],
  },
  {
    title: 'The Arctic awakens',
    image: 'assets/menu/prologue/arctic.webp',
    paragraphs: [
      'As the Arctic ice melted, unimaginable reserves of oil, gas, rare earth metals and fresh water became accessible.',
      'The Arctic became the richest battlefield in human history.',
    ],
  },
  {
    title: 'A new balance of power',
    image: 'assets/menu/prologue/balance.webp',
    paragraphs: ['Six powers remained, and they split the world into two alliances.'],
    extra: 'factions',
  },
  {
    title: 'Two alliances, two visions',
    image: 'assets/menu/bck5.jpg',
    paragraphs: [],
    extra: 'comparison',
  },
  {
    title: 'The cyber war',
    image: 'assets/menu/prologue/cyber-war.webp',
    paragraphs: [
      'Wars were no longer fought only with bullets. Cyber attacks disabled power grids. Satellites vanished. Governments collapsed without a single shot being fired.',
      'Influence became more powerful than invasion.',
    ],
  },
  {
    title: 'The first shot',
    image: 'assets/menu/prologue/first-shot.webp',
    paragraphs: [
      'Then someone launched the first missile.',
      'No nation admitted responsibility. Every nation blamed the other.',
      'Within days, the Third World War had begun.',
    ],
  },
  {
    title: 'The world burns',
    image: 'assets/menu/prologue/world-burns.webp',
    paragraphs: [
      'Every continent became a battlefield. Neutral countries were invaded, persuaded or bought through political influence.',
      'Resources became more valuable than lives.',
    ],
  },
  {
    title: 'Your command',
    image: 'assets/menu/prologue/command.webp',
    lead: 'The future is now in your hands.',
    paragraphs: ['Lead your alliance to victory, or watch civilization collapse forever.'],
    extra: 'orders',
  },
];

export const PROLOGUE_ORDERS: readonly string[] = [
  'Command your faction',
  'Build your army',
  'Hack your enemies',
  'Capture strategic regions',
  'Protect your citizens',
  "Control the world's resources",
];

export const PROLOGUE_ALLIANCES: readonly PrologueAlliance[] = [
  {
    side: 'west',
    name: 'Western Allies',
    motto: 'Freedom. Unity. Technology. Progress.',
    strengths: [
      { name: 'Naval superiority', text: 'Advanced fleets and aircraft carriers control the seas.' },
      { name: 'Economy', text: 'Global trade and financial power fuel innovation and growth.' },
      { name: 'Air power', text: 'Fifth-generation fighters and stealth bombers shape the battlefield.' },
      { name: 'Global reach', text: 'Bases on every continent give unmatched logistics and rapid response.' },
      { name: 'Democracy', text: 'Freedom, individual rights and unity bring resilience.' },
    ],
    factions: [
      { id: 'usa', name: 'USA', headquarters: 'The Pentagon' },
      { id: 'euto', name: 'EUTO', headquarters: 'NATO Headquarters' },
      { id: 'seato', name: 'SEATO', headquarters: 'New Delhi' },
    ],
  },
  {
    side: 'east',
    name: 'Eurasian Pact',
    motto: 'Strength. Honor. Tradition. Control.',
    strengths: [
      { name: 'Land dominance', text: 'Massive armored forces overwhelm any opposition.' },
      { name: 'Missile power', text: 'Thousands of missiles and hypersonic weapons ensure strategic advantage.' },
      { name: 'Resources', text: 'Vast natural resources and energy reserves guarantee long-term strength.' },
      { name: 'Cyber warfare', text: 'Electronic warfare disrupts and dominates the enemy.' },
      { name: 'Population', text: 'A large population and strict discipline provide endless manpower.' },
    ],
    factions: [
      { id: 'russia', name: 'Russia', headquarters: 'Kremlin' },
      { id: 'china', name: 'China', headquarters: 'Beijing' },
      { id: 'arabia-league', name: 'Arabia League', headquarters: 'Dubai' },
    ],
  },
];

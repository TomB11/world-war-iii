# World War III 2100

A turn-based grand strategy game (Axis & Allies-inspired) built with Angular 20.
Two modern alliances fight over the world map: command your faction's economy,
armies, navies, missiles and cyber warfare capability across a full turn
cycle, and win by capturing enough white-star victory regions.

## Getting started

```bash
npm install
npm start
```

Then open http://localhost:4200.

## Deploy under `/root/`

Build the production app with `/root/` as its base URL:

```bash
npm run build:root
```

Deploy the contents of `dist/world-war-iii/browser` at the server's `/root/`
path. Configure the web server to serve `index.html` for app routes under
`/root/` (for example, `/root/game`) so Angular routing also works on refresh.

## Deploy to GitHub Pages

Every push to `main` builds and publishes the game through
`.github/workflows/deploy-pages.yml`. One-time setup: in the repository go to
**Settings → Pages → Build and deployment → Source** and choose
**GitHub Actions**. The game is then served at
https://tomb11.github.io/world-war-iii/.

## The game

- **Setting**: a near-future (2100) world split into two alliances —
  the **Western Allies** (EUTO, United States, SEATO) and the
  **Eurasian Pact** (Russian Federation, China, Arabia League). Each of the
  6 factions has its own capital, treasury, Reserve of purchasable units,
  Citizen Satisfaction level and Hack Level.
- **Victory**: capture regions marked with a white star. A single faction
  wins solo by capturing 9 white-star regions on its own; a whole alliance
  wins together by jointly capturing 15. After a solo win the player can end
  the game or play on until an alliance wins.
- **Turn cycle**: every player's turn cycles through Buy Units → Cyber
  Attack → Attack Moves → Attack → Tactical Moves → Place New Units →
  Collect Income, before play passes to the next non-eliminated faction.
- **Economy**: treasury funds unit purchases and Public Spending (raising
  Citizen Satisfaction, which decays every turn and swings income bonuses,
  victory points, or open rebellion depending on which band it's in).
- **Units**: a 12-entry catalog across land, air, naval, support and missile
  categories (Infantry, Tank, Helicopter, Fighter, Submarine, Stealth Boat,
  Destroyer, Aircraft Carrier, Rocket System, Land Transport, Missile A/B),
  each with its own cost/attack/defense/movement and special rules (naval
  transport & amphibious assault, submerge, missile strikes declared without
  moving, alone or in support of an attack, etc.).
- **Combat**: contested regions and sea zones open a round-by-round combat
  board (dice rolls, casualty selection, missile interception) until one
  side is destroyed or the attack fails.
- **Stack movement**: dragging a stack of the same unit type onto a legal
  destination opens a quantity picker, so the player can move or attack with
  any selected subset instead of always committing the entire stack.
- **Cyber warfare**: Hacking (steal treasury from a rival), Political
  Influence (peacefully flip a neutral region), and Hack Level upgrades —
  one Cyber Attack Phase action per turn. Teammates can never be hacked,
  sabotaged, or attacked — alliances are a real non-aggression pact, not
  just a shared victory count.
- **Illustrated phase guide**: the "i" button (or the start of a phase)
  opens picture cards with real game screenshots and short captions
  (`src/assets/guide`, copy in `phase-guide.constants.ts`).
- **Living map landmarks**: 46 normalized landmark illustrations identify
  their associated regions without affecting gameplay, unit placement, or
  deterministic state.
- **End of the war**: a skippable camera tour with fireworks over the
  victor's cities, then a summary of every faction's final place, regions, money and losses and
  the largest battle (`GameState.warRecord`).
- **Unit sounds**: clicking or dragging a unit type plays its sound
  (`src/assets/sounds/units/<unit id>.mp3`), with its own on/off button.

## Game modes

- **Hotseat (local pass-and-play)**: every one of the 6 factions is
  human-controlled, taking turns on the same machine. Picking this mode
  starts the game immediately, with no alliance selection or AI setup.
- **Solo Command Mode**: pick which alliance you play (Western Allies or
  Eurasian Pact), then choose all or any subset of that alliance's factions
  to command. Every unselected faction from your alliance and all 3 factions
  in the opposing alliance are driven by an AI opponent. Before the game
  starts, choose:
  - an **AI Doctrine** for the AI factions — Aggressor (attacks more often
    and at lower odds), Fortress (stronger garrisons, attacks only when
    fairly sure), or Cyber State (values cyber operations and neutral
    influence more). Doctrines weigh the same decisions differently; see
    PROJECT_RULES.txt section 42 for how the AI decides.
  - an **AI Difficulty** — Easy (AI starts with -5 money and misjudges its
    chances more), Normal (standard rules), Hard (+3 money/turn), or
    Nightmare (+5 money/turn, a free bonus cyber attack every other turn, and
    the only level with the Threat Track and Sabotage).

  The AI plays through its factions' full turns automatically (buying units,
  choosing its Cyber/Political action, attacking, launching missile strikes,
  resolving combat, moving,
  deploying reinforcements). The human watches it on the map: the camera flies
  to every attack, battle and cyber operation with a caption underneath.
  Playback has three speeds, and one faction or all of them (Esc) can be
  skipped without changing what they do. The AI then hands control back with a
  single dismissable summary of everything it just did (with an icon per
  action, the units involved and the flags of the factions it hit), rather than
  interrupting with individual toasts for each action.

## Architecture

- Pure TypeScript Game Engine (`src/app/engine`), zero Angular/DOM
  dependencies: one Command class per gameplay action, a `RulesEngine` for
  shared read-only queries (legal moves, income, contested regions, ...),
  and a deterministic mulberry32 RNG seeded from `GameState.randomSeed`.
- Signal Store layer (`src/app/state`, built on `@ngrx/signals`) split into
  one small feature store per gameplay concern — core state/dispatch, map
  UI, combat, movement, economy, cyber attacks, and Solo Command Mode AI —
  the only bridge between UI and Engine.
- All gameplay numbers live in `src/app/data/*.json` (countries, factions,
  units, economy, straits, sea zones, starting deployment) — never
  hardcoded in TypeScript.
- HTML5 Canvas world map renderer with region/sea-zone selection, drag-drop
  unit movement, animated combat/missile/capture effects, and per-faction
  unit iconography.

## Project documents

- `PROJECT_RULES.txt` — gameplay rules (the ultimate source of truth)
- `CODING_STANDARTS.txt` — TypeScript/Angular conventions
- `PROJECT_STRUCTURE.md` — folder/module architecture
- `IMPLEMENTATION_PLAN.txt` — phased build order, what's intentionally not built yet
- `CLAUDE.md` — architecture guide for AI coding assistants working in this repo

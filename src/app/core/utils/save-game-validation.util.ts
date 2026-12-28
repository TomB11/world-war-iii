import { InitialGameData } from '../../services/data-loader.service';
import { GameState } from '../../models/game-state.model';
import { TURN_PHASE_ORDER } from '../constants/game.constants';

type Check = (value: unknown) => boolean;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isString: Check = (value) => typeof value === 'string';
const isNumber: Check = (value) => typeof value === 'number' && Number.isFinite(value);
const isStringOrNull: Check = (value) => value === null || isString(value);
const isListOf = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
const isMapOf = (check: Check): Check => (value) => isRecord(value) && Object.values(value).every(check);
const has = (checks: Readonly<Record<string, Check>>): Check => (value) =>
  isRecord(value) && Object.entries(checks).every(([key, check]) => check(value[key]));

const isRegion = has({
  id: isString,
  name: isString,
  ownerId: isStringOrNull,
  value: isNumber,
  factory: isNumber,
  neighbors: isListOf(isString),
  position: has({ x: isNumber, y: isNumber }),
});

const isPlayer = has({
  id: isString,
  factionId: isString,
  displayName: isString,
  treasury: isNumber,
  hackLevel: isNumber,
  citizenSatisfaction: isNumber,
  reserve: isListOf(has({ unitId: isString, quantity: isNumber })),
});

const isUnit = has({
  id: isString,
  unitId: isString,
  ownerId: isString,
  regionId: isString,
  movesRemaining: isNumber,
  transportedBy: isStringOrNull,
});

const isCombat = has({
  regionId: isString,
  round: isNumber,
  step: isString,
  pendingDefenderCasualties: isNumber,
  pendingAttackerCasualties: isNumber,
});

const isAiConfig = has({ doctrine: isString, difficulty: isString, threatLevel: isNumber });

const hasGameStateFields = has({
  regions: isMapOf(isRegion),
  seaZones: isMapOf(has({ id: isString, neighbors: isListOf(isString), adjacentRegionIds: isListOf(isString) })),
  straits: Array.isArray,
  players: isListOf(isPlayer),
  units: isListOf(isUnit),
  activePlayerId: isString,
  phase: (value) => TURN_PHASE_ORDER.some((phase) => phase === value),
  turnNumber: isNumber,
  randomSeed: isNumber,
  nextUnitInstanceId: isNumber,
  combats: isMapOf(isCombat),
  // Older saves hold a single launcher id instead of a list.
  missileDeclarations: isMapOf((value) => isString(value) || isListOf(isString)(value)),
  unitsDeployedThisTurn: isMapOf(isNumber),
  sabotagedRegionIds: isListOf(isString),
  // Older hotseat saves lack it.
  aiConfig: (value) => value === null || value === undefined || isAiConfig(value),
});

/**
 * Whether a parsed save holds everything the engine relies on
 * (PROJECT_RULES.txt section 40), with every unit standing somewhere and
 * the active player among the players. Fields that saves gained later are
 * not required; SaveGameService fills those in.
 */
export function isGameState(value: unknown): value is GameState {
  if (!hasGameStateFields(value)) {
    return false;
  }
  const { regions, seaZones, players, units, activePlayerId, combats } = value as GameState;
  const isLocation = (id: string): boolean => Object.hasOwn(regions, id) || Object.hasOwn(seaZones, id);
  return (
    players.some(({ id }) => id === activePlayerId) &&
    units.every(({ regionId }) => isLocation(regionId)) &&
    new Set(units.map(({ id }) => id)).size === units.length &&
    Object.keys(combats).every(isLocation)
  );
}

/** Whether the save is about the world of today's game data: its regions, factions and unit types. */
export function fitsGameData(state: GameState, data: InitialGameData): boolean {
  const factionIds = new Set(data.factions.map(({ id }) => id));
  const regionIds = Object.keys(data.gameState.regions);
  return (
    regionIds.length === Object.keys(state.regions).length &&
    regionIds.every((id) => Object.hasOwn(state.regions, id)) &&
    state.players.every(({ factionId }) => factionIds.has(factionId)) &&
    [...state.units, ...state.players.flatMap(({ reserve }) => reserve)].every(({ unitId }) =>
      Object.hasOwn(data.units, unitId),
    )
  );
}

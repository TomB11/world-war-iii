import { VictoryStatus } from '../models/victory-status.model';
import { EconomyConfig } from '../models/economy-config.model';
import { GameState } from '../models/game-state.model';
import { PlayerState } from '../models/player.model';
import { Region } from '../models/region.model';
import { UnitDefinition } from '../models/unit.model';
import { UnitInstance } from '../models/unit-instance.model';
import { AttackRecord } from '../models/attack-record.model';
import { TacticalMoveRecord } from '../models/tactical-move-record.model';
import { RegionCombat } from '../models/region-combat.model';
import { Faction } from '../models/faction.model';
import { MOVEMENT_PHASES } from '../core/constants/game.constants';
import { NEUTRAL_ARMY_OWNER_ID } from '../core/constants/synthetic-owner-ids.constants';

/**
 * Read-only gameplay rule queries. The Rules Engine never mutates state;
 * it answers questions the Game Engine and commands rely on (e.g. "is this
 * a legal region?", "who are the neighbors?"). Combat/movement/economy
 * rule sets are added here in their respective phases.
 */
export class RulesEngine {
  getRegion(state: GameState, regionId: string): Region | null {
    return state.regions[regionId] ?? null;
  }

  getNeighborRegions(state: GameState, regionId: string): readonly Region[] {
    const region = state.regions[regionId];
    if (!region) {
      return [];
    }
    return region.neighbors
      .map((neighborId) => state.regions[neighborId])
      .filter((neighbor): neighbor is Region => neighbor !== undefined);
  }

  getPlayer(state: GameState, playerId: string): PlayerState | null {
    return state.players.find((player) => player.id === playerId) ?? null;
  }

  /** Whether a person decides for this owner: a real player not driven by the AI, so never the neutral armies or the rebels. */
  isHumanControlled(state: GameState, ownerId: string, factions: Readonly<Record<string, Faction>>): boolean {
    return this.getPlayer(state, ownerId) !== null && !this.isAiControlled(state, ownerId, factions);
  }

  /** Whether this player is driven by the AI in Solo Command Mode. */
  isAiControlled(state: GameState, playerId: string, factions: Readonly<Record<string, Faction>>): boolean {
    if (!state.aiConfig) {
      return false;
    }
    if (state.aiConfig.aiFactionIds?.includes(playerId)) {
      return true;
    }
    const legacyAiTeamId = state.aiConfig.aiTeamId;
    if (!legacyAiTeamId) {
      return false;
    }
    const player = this.getPlayer(state, playerId);
    if (!player) {
      return false;
    }
    return factions[player.factionId]?.teamId === legacyAiTeamId;
  }

  /**
   * Whether two owners are on the same team (PROJECT_RULES.md section 2's
   * team-victory grouping is also a standing non-aggression pact between
   * teammates — see isHostileRegion/isHostileSeaZone below): the same player
   * always counts as allied with themselves, otherwise their factions'
   * Faction.teamId must match. An unresolvable player/faction id (neither
   * should normally happen) is treated as NOT allied, so an unknown owner
   * still reads as hostile rather than silently exempted.
   */
  private isAllied(
    state: GameState,
    ownerIdA: string,
    ownerIdB: string,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    if (ownerIdA === ownerIdB) {
      return true;
    }
    const playerA = this.getPlayer(state, ownerIdA);
    const playerB = this.getPlayer(state, ownerIdB);
    const teamA = playerA ? factions[playerA.factionId]?.teamId : undefined;
    const teamB = playerB ? factions[playerB.factionId]?.teamId : undefined;
    return teamA !== undefined && teamA === teamB;
  }

  /** Public inverse of isAllied, for commands that need to filter defenders/targets down to true hostiles (never a teammate) themselves. */
  isHostileTo(
    state: GameState,
    ownerIdA: string,
    ownerIdB: string,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    return !this.isAllied(state, ownerIdA, ownerIdB, factions);
  }

  /** Sum of region.value across every region currently owned by the given player (PROJECT_RULES.md section 4). */
  calculateIncome(state: GameState, playerId: string): number {
    let total = 0;
    for (const region of Object.values(state.regions)) {
      if (region.ownerId === playerId) {
        total += region.value;
      }
    }
    return total;
  }

  getUnitInstance(state: GameState, unitInstanceId: string): UnitInstance | null {
    return state.units.find((unit) => unit.id === unitInstanceId) ?? null;
  }

  getUnitsInRegion(state: GameState, regionId: string): readonly UnitInstance[] {
    return state.units.filter((unit) => unit.regionId === regionId);
  }

  /** The units fighting against `attackerId` at a region or sea zone. A teammate sharing the zone and embarked cargo take no part. */
  getDefenders(
    state: GameState,
    locationId: string,
    attackerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): readonly UnitInstance[] {
    return this.getUnitsInRegion(state, locationId).filter(
      (unit) =>
        this.isHostileTo(state, unit.ownerId, attackerId, factions) && this.isCombatParticipant(unit, unitCatalog),
    );
  }

  /**
   * Everyone hostile to `playerId` at a region or sea zone: the region's owner
   * first (an unowned region counts as the neutral owner), then the owners of
   * any hostile units standing there, e.g. rebels. Each id appears once.
   */
  getHostileOwnerIds(
    state: GameState,
    locationId: string,
    playerId: string,
    factions: Readonly<Record<string, Faction>>,
  ): readonly string[] {
    const region = state.regions[locationId];
    const ownerIds = new Set<string>(region ? [region.ownerId ?? NEUTRAL_ARMY_OWNER_ID] : []);
    for (const unit of this.getUnitsInRegion(state, locationId)) {
      ownerIds.add(unit.ownerId);
    }
    return [...ownerIds].filter((ownerId) => this.isHostileTo(state, ownerId, playerId, factions));
  }

  /**
   * Whether this unit's most recent Attack Moves Phase attack can still be
   * undone (see CancelAttackCommand), as the record to undo or the reason it
   * can't. Only the LAST attack of a unit is ever cancellable, so a Tank's
   * capture-through chain unwinds in reverse order. Shared by the command and
   * the UI so a "Cancel" button is only offered when the command would accept.
   */
  checkCancelAttack(
    state: GameState,
    unitInstanceId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): { readonly record: AttackRecord; readonly reason: null } | { readonly record: null; readonly reason: string } {
    const refuse = (reason: string) => ({ record: null, reason }) as const;
    if (state.phase !== 'attackMoves') {
      return refuse('Attacks can only be cancelled during the Attack Moves phase');
    }
    const record = [...state.attackRecords].reverse().find((entry) => entry.unitInstanceId === unitInstanceId);
    const unit = this.getUnitInstance(state, unitInstanceId);
    if (!record || !unit) {
      return refuse('This unit has no attack to cancel');
    }
    const target = record.toRegionId;
    if (state.combats[target]) {
      return refuse('This battle has already started');
    }

    if (record.kind === 'missile') {
      return state.missileDeclarations[target]?.includes(unitInstanceId)
        ? { record, reason: null }
        : refuse('This missile strike is no longer declared');
    }

    if (unit.regionId !== target) {
      return refuse('This unit is no longer where it attacked');
    }
    const othersOfSameOwner = state.units.filter(
      (candidate) =>
        candidate.regionId === target &&
        candidate.ownerId === unit.ownerId &&
        candidate.id !== unitInstanceId &&
        candidate.transportedBy !== unitInstanceId,
    );
    if (this.hasBoardedSince(state, unitInstanceId, state.tacticalMoveRecords.filter((move) => move.toRegionId === target))) {
      return refuse('Units boarded this ship after it attacked — cancel their boarding first');
    }
    if (this.hasAttackedFromShipAt(state, unitInstanceId, target)) {
      return refuse('Attacks were launched from this ship after it attacked — cancel them first');
    }
    if (record.kind === 'capture' && othersOfSameOwner.length > 0) {
      return refuse('Other units of yours moved into the captured region — move them out first');
    }
    const noWayBack = this.whyCannotReturnAboard(state, unit, record.launchedFromTransportId, unitCatalog);
    return noWayBack === null ? { record, reason: null } : refuse(noWayBack);
  }

  /**
   * Whether this unit's latest move, boarding or peaceful landing can still be undone (see
   * CancelMoveCommand), as the record to undo or the reason it can't. Shared
   * by the command and the UI, like checkCancelAttack.
   */
  checkCancelMove(
    state: GameState,
    unitInstanceId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): { readonly record: TacticalMoveRecord; readonly reason: null } | { readonly record: null; readonly reason: string } {
    const refuse = (reason: string) => ({ record: null, reason }) as const;
    if (!MOVEMENT_PHASES.includes(state.phase)) {
      return refuse('Moves can only be cancelled during the phase they were made in');
    }
    const records = state.tacticalMoveRecords ?? [];
    const index = records.map((entry) => entry.unitInstanceId).lastIndexOf(unitInstanceId);
    const unit = this.getUnitInstance(state, unitInstanceId);
    if (index === -1 || !unit) {
      return refuse('This unit has no move to cancel');
    }
    const record = records[index];
    if (record.boardedTransportId !== undefined && unit.transportedBy !== record.boardedTransportId) {
      return refuse('This unit has already left the ship');
    }
    if (unit.regionId !== record.toRegionId) {
      return refuse(
        record.boardedTransportId !== undefined
          ? 'The ship has sailed since this unit boarded — bring it back first'
          : 'This unit has moved again or is no longer at its destination',
      );
    }
    if (this.hasBoardedSince(state, unitInstanceId, records.slice(index + 1))) {
      return refuse('Units boarded this ship after it moved — cancel their boarding first');
    }
    if (records.slice(index + 1).some((later) => later.leftTransportId === unitInstanceId)) {
      return refuse('Units landed from this ship after it moved — cancel their landing first');
    }
    if (this.hasAttackedFromShipAt(state, unitInstanceId, record.toRegionId)) {
      return refuse('Attacks were launched from this ship after it moved — cancel them first');
    }
    const noWayBack = this.whyCannotReturnAboard(state, unit, record.leftTransportId, unitCatalog);
    return noWayBack === null ? { record, reason: null } : refuse(noWayBack);
  }

  /** Why a unit cannot go back onto the ship it left, or null when it can (or never left one). */
  private whyCannotReturnAboard(
    state: GameState,
    unit: UnitInstance,
    shipId: string | undefined,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): string | null {
    if (shipId === undefined) {
      return null;
    }
    const ship = this.getUnitInstance(state, shipId);
    if (!ship) {
      return 'The ship this unit left is gone';
    }
    return this.canLoadUnitOntoTransport(state, unit, ship, unitCatalog)
      ? null
      : 'Another unit has taken this unit\'s place on the ship';
  }

  /**
   * Whether this ship or anyone aboard attacked out of this sea zone: an
   * assault, an aircraft strike or a declared missile. Taking the ship back
   * would then have brought them there for free.
   */
  private hasAttackedFromShipAt(state: GameState, shipId: string, seaZoneId: string): boolean {
    return state.attackRecords.some(
      (record) =>
        record.fromRegionId === seaZoneId &&
        (record.unitInstanceId === shipId ||
          record.launchedFromTransportId === shipId ||
          this.getUnitInstance(state, record.unitInstanceId)?.transportedBy === shipId),
    );
  }

  /** Whether any of these later records put a passenger on this ship who is still aboard: taking the ship back would carry them along for free. */
  private hasBoardedSince(state: GameState, shipId: string, laterRecords: readonly TacticalMoveRecord[]): boolean {
    return laterRecords.some(
      (record) =>
        record.boardedTransportId === shipId &&
        this.getUnitInstance(state, record.unitInstanceId)?.transportedBy === shipId,
    );
  }

  /**
   * Transports this unit could board right now (PROJECT_RULES.md section 30):
   * friendly transports sitting in a sea zone the unit can board in (see
   * getBoardingCosts) and still have a free slot of the right type
   * (air units need air slots, land/support units need land slots). Returns
   * the sea zone + transport id for each, so the UI can offer/drag-to-load.
   */
  getLoadableTransportTargets(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): readonly { seaZoneId: string; transportId: string }[] {
    if (unit.transportedBy !== null || unit.hasFoughtThisTurn) {
      return [];
    }
    const unitDef = unitCatalog[unit.unitId];
    if (!unitDef || unitDef.transportCapacity > 0) {
      return []; // transports can't be loaded onto other transports
    }
    const isAir = unitDef.category === 'air';
    const isLand = unitDef.category === 'land' || unitDef.category === 'support';
    if (!isAir && !isLand) {
      return [];
    }

    const boardingCosts = this.getBoardingCosts(state, unit, unitCatalog);
    const targets: { seaZoneId: string; transportId: string }[] = [];
    for (const seaZone of Object.values(state.seaZones)) {
      if (!boardingCosts.has(seaZone.id)) {
        continue;
      }
      const transport = this.boardableShipsIn(state, seaZone.id, unit.ownerId, factions).find((candidate) =>
        this.canLoadUnitOntoTransport(state, unit, candidate, unitCatalog),
      );
      if (transport) {
        targets.push({ seaZoneId: seaZone.id, transportId: transport.id });
      }
    }
    return targets;
  }

  /**
   * Sea zones where this unit could board a ship, sea zone id -> movement
   * points it costs (PROJECT_RULES.md section 30). Boarding from the bordering
   * coast is free for everyone; aircraft also fly out to a ship further away,
   * paying the distance flown.
   */
  getBoardingCosts(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): ReadonlyMap<string, number> {
    const costs = new Map<string, number>();
    if (unitCatalog[unit.unitId]?.category === 'air') {
      // Aircraft fly over everyone, so who is allied with whom plays no part in the distance.
      for (const [id, hops] of this.computeReach(state, unit, unitCatalog, {}).distance) {
        if (id in state.seaZones) {
          costs.set(id, hops);
        }
      }
    }
    for (const seaZone of Object.values(state.seaZones)) {
      if (seaZone.id === unit.regionId || seaZone.adjacentRegionIds.includes(unit.regionId)) {
        costs.set(seaZone.id, 0);
      }
    }
    return costs;
  }

  /** Units in a sea zone whose ships would take this player's troops (PROJECT_RULES.md section 30): the player's own first, then teammates'. */
  boardableShipsIn(
    state: GameState,
    seaZoneId: string,
    playerId: string,
    factions: Readonly<Record<string, Faction>>,
  ): readonly UnitInstance[] {
    const here = state.units.filter((unit) => unit.regionId === seaZoneId);
    return [
      ...here.filter((unit) => unit.ownerId === playerId),
      ...here.filter((unit) => unit.ownerId !== playerId && this.isAllied(state, unit.ownerId, playerId, factions)),
    ];
  }

  /** Whether one exact passenger can use a free, correctly typed slot on this transport. */
  canLoadUnitOntoTransport(
    state: GameState,
    passenger: UnitInstance,
    transport: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): boolean {
    const passengerDef = unitCatalog[passenger.unitId];
    const transportDef = unitCatalog[transport.unitId];
    if (!passengerDef || !transportDef || transportDef.transportCapacity <= 0 || passengerDef.transportCapacity > 0) {
      return false;
    }
    if (
      transportDef.transportAllowedUnitIds &&
      !transportDef.transportAllowedUnitIds.includes(passenger.unitId)
    ) {
      return false;
    }
    const isAirPassenger = passengerDef.category === 'air';
    if (!isAirPassenger && passengerDef.category !== 'land' && passengerDef.category !== 'support') {
      return false;
    }
    if (isAirPassenger && passengerDef.requiresCarrier && !transportDef.transportAcceptsFighters) {
      return false;
    }
    return this.transportHasFreeSlotForUnit(state, transport, passenger, isAirPassenger, unitCatalog);
  }

  /** An own (or else a teammate's) naval unit at a sea-zone drop location, used to turn even invalid load drops into an informative command rejection. */
  getTransportDropTarget(
    state: GameState,
    passenger: UnitInstance,
    seaZoneId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): string | null {
    if (!state.seaZones[seaZoneId]) {
      return null;
    }
    const passengerDef = unitCatalog[passenger.unitId];
    if (
      !passengerDef ||
      passengerDef.category === 'naval' ||
      passengerDef.category === 'missile' ||
      passengerDef.transportCapacity > 0
    ) {
      return null;
    }
    const navalUnits = this.boardableShipsIn(state, seaZoneId, passenger.ownerId, factions).filter(
      (candidate) => unitCatalog[candidate.unitId]?.category === 'naval',
    );
    const transport =
      navalUnits.find((candidate) => (unitCatalog[candidate.unitId]?.transportCapacity ?? 0) > 0) ??
      navalUnits[0];
    return transport?.id ?? null;
  }

  /**
   * Regions an embarked unit could leave its transport for (PROJECT_RULES.md
   * section 30), region id -> movement points it costs. Land/support units
   * land on a coast bordering the transport's sea zone for 1 point; aircraft
   * take off and fly their full remaining movement, exactly as if they
   * started in that sea zone. This is phase-dependent:
   * - Attack Moves: HOSTILE regions only — an amphibious assault (the
   *   disembark IS the attack, section 7).
   * - Tactical Moves (or anything else): friendly-owned or empty regions only
   *   — a peaceful landing.
   */
  getReachableUnloads(
    state: GameState,
    embarkedUnit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): ReadonlyMap<string, number> {
    const seaZone = state.seaZones[embarkedUnit.regionId];
    if (embarkedUnit.transportedBy === null || !seaZone || embarkedUnit.movesRemaining <= 0) {
      return new Map();
    }
    const amphibiousAssault = state.phase === 'attackMoves';
    if (unitCatalog[embarkedUnit.unitId]?.category === 'air') {
      const reach = this.computeReach(state, embarkedUnit, unitCatalog, factions);
      return amphibiousAssault ? reach.attacks : reach.moves;
    }
    const landings = seaZone.adjacentRegionIds.filter((regionId) => {
      const region = state.regions[regionId];
      if (!region) {
        return false;
      }
      if (amphibiousAssault) {
        return this.isHostileRegion(state, regionId, embarkedUnit.ownerId, factions);
      }
      if (region.ownerId === embarkedUnit.ownerId) {
        return true;
      }
      return region.ownerId === null && !this.isDefendedByHostiles(state, regionId, embarkedUnit.ownerId, factions);
    });
    return new Map(landings.map((regionId) => [regionId, 1]));
  }

  private transportHasFreeSlotForUnit(
    state: GameState,
    transport: UnitInstance,
    passenger: UnitInstance,
    isAirPassenger: boolean,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): boolean {
    const transportDef = unitCatalog[transport.unitId];
    if (!transportDef) {
      return false;
    }
    const capacity = isAirPassenger
      ? transportDef.transportAirCapacity ?? 0
      : transportDef.transportLandCapacity ?? 0;
    const required = transportDef.transportPassengerSlotCosts?.[passenger.unitId] ?? 1;
    const occupied = state.units
      .filter((candidate) => {
        if (candidate.transportedBy !== transport.id) {
          return false;
        }
        const embarkedIsAir = unitCatalog[candidate.unitId]?.category === 'air';
        return isAirPassenger ? embarkedIsAir : !embarkedIsAir;
      })
      .reduce(
        (total, candidate) => total + (transportDef.transportPassengerSlotCosts?.[candidate.unitId] ?? 1),
        0,
      );
    return capacity - occupied >= required;
  }

  /** Count of white-star regions (PROJECT_RULES.md section 2) currently owned by the given player. */
  getVictoryStarCount(state: GameState, playerId: string): number {
    let total = 0;
    for (const region of Object.values(state.regions)) {
      if (region.isVictoryStar && region.ownerId === playerId) {
        total += 1;
      }
    }
    return total;
  }

  /** Victory stars held jointly by a whole team. */
  getTeamVictoryStarCount(state: GameState, teamId: string, factions: Readonly<Record<string, Faction>>): number {
    return state.players
      .filter((player) => factions[player.factionId]?.teamId === teamId)
      .reduce((total, player) => total + this.getVictoryStarCount(state, player.id), 0);
  }

  /**
   * The met win condition, if any (PROJECT_RULES.txt section 2). Team is
   * checked first because it is final, whereas the player may choose to play
   * on past a solo win (GameState.teamVictoryOnly).
   */
  getVictoryStatus(
    state: GameState,
    economyConfig: EconomyConfig,
    factions: Readonly<Record<string, Faction>>,
  ): VictoryStatus | null {
    for (const teamId of new Set(state.players.map((player) => factions[player.factionId]?.teamId))) {
      const starCount = teamId ? this.getTeamVictoryStarCount(state, teamId, factions) : 0;
      if (teamId && starCount >= economyConfig.teamVictoryStarCount) {
        return { winnerId: teamId, type: 'team', starCount };
      }
    }
    if (state.teamVictoryOnly) {
      return null;
    }
    for (const player of state.players) {
      const starCount = this.getVictoryStarCount(state, player.id);
      if (starCount >= economyConfig.soloVictoryStarCount) {
        return { winnerId: player.id, type: 'solo', starCount };
      }
    }
    return null;
  }

  /**
   * Whether `region` is currently a usable factory anchor for `playerId`:
   * owned, has production capacity, and hasn't changed hands to them this
   * very turn — a region needs to be held through a full round before its
   * factory can produce (PROJECT_RULES.md section 18). Doesn't check
   * remaining per-turn deploy capacity — see getRemainingFactoryCapacity.
   */
  isFriendlyFactoryRegion(state: GameState, playerId: string, region: Region | undefined): region is Region {
    return (
      region !== undefined &&
      region.ownerId === playerId &&
      region.factory > 0 &&
      region.capturedOnTurn !== state.turnNumber
    );
  }

  /** How many more units `region`'s factory can produce this Place New Units phase before hitting its capacity (region.factory, PROJECT_RULES.md section 18). */
  getRemainingFactoryCapacity(state: GameState, region: Region): number {
    return Math.max(0, region.factory - (state.unitsDeployedThisTurn[region.id] ?? 0));
  }

  /**
   * Regions (or, for naval units, sea zones adjacent to a qualifying region)
   * where `unitId` could be deployed right now (PROJECT_RULES.md section
   * 18) — used both to validate DeployUnitCommand and to highlight legal
   * drop targets on the map. Always empty for missiles (never deployed to
   * the map, PROJECT_RULES.md section 15).
   */
  getDeployDestinations(
    state: GameState,
    playerId: string,
    unitId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): readonly string[] {
    const unitDef = unitCatalog[unitId];
    if (!unitDef || unitDef.category === 'missile') {
      return [];
    }
    const hasCapacity = (region: Region): boolean =>
      this.isFriendlyFactoryRegion(state, playerId, region) && this.getRemainingFactoryCapacity(state, region) > 0;

    if (unitDef.category === 'naval') {
      return Object.values(state.seaZones)
        .filter((zone) => zone.adjacentRegionIds.some((id) => hasCapacity(state.regions[id])))
        .map((zone) => zone.id);
    }
    return Object.values(state.regions)
      .filter((region) => hasCapacity(region))
      .map((region) => region.id);
  }

  /** Regions where playerId's units co-locate with at least one hostile (non-allied) owner's units — an unresolved Attack Phase battle (PROJECT_RULES.md sections 7/8/31). Teammates sharing a region/sea zone (e.g. two allies' ships in the same zone) never count as contested. */
  getContestedRegionIds(
    state: GameState,
    playerId: string,
    factions: Readonly<Record<string, Faction>>,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): readonly string[] {
    const ownersByRegion = new Map<string, Set<string>>();
    for (const unit of state.units) {
      let owners = ownersByRegion.get(unit.regionId);
      if (!owners) {
        owners = new Set();
        ownersByRegion.set(unit.regionId, owners);
      }
      owners.add(unit.ownerId);
    }
    const contested: string[] = [];
    // A missile strike on its own is a battle too, even though the launcher never enters the region.
    for (const [regionId, owners] of ownersByRegion) {
      if (!owners.has(playerId) && this.isStandaloneStrikePending(state, regionId, playerId, unitCatalog, factions)) {
        contested.push(regionId);
        continue;
      }
      if (!owners.has(playerId)) {
        continue;
      }
      if (
        state.seaZones[regionId] &&
        // A battle already under way stays contested even once the unit that opened it has fallen.
        !state.combats[regionId] &&
        !state.attackRecords.some((record) => {
          if (record.toRegionId !== regionId || record.kind !== 'contest') {
            return false;
          }
          return this.getUnitInstance(state, record.unitInstanceId)?.ownerId === playerId;
        })
      ) {
        continue;
      }
      const hasHostileOwner = [...owners].some(
        (ownerId) => ownerId !== playerId && !this.isAllied(state, ownerId, playerId, factions),
      );
      if (hasHostileOwner) {
        contested.push(regionId);
      }
    }
    return contested;
  }

  /**
   * Whether a missile is still waiting to be fired at this region
   * (PROJECT_RULES.md section 15): a launcher of this player's declared a
   * strike there that was not fired yet (GameState.missileDeclarations — the
   * launcher itself never physically enters), and their Reserve holds a
   * missile for it. Decides both whether a battle opens with the missile
   * sub-phase and whether that sub-phase repeats for the next launcher.
   */
  hasPendingMissileStrike(
    state: GameState,
    regionId: string,
    playerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): boolean {
    const hasLauncher = (state.missileDeclarations[regionId] ?? []).some(
      (launcherId) => this.getUnitInstance(state, launcherId)?.ownerId === playerId,
    );
    return hasLauncher && this.hasAnyMissileInReserve(state, playerId, unitCatalog);
  }

  /**
   * Whether this player still has to resolve a missile strike on a region none
   * of their units entered (PROJECT_RULES.md section 15): declared and not
   * opened yet, or already under way.
   */
  isStandaloneStrikePending(
    state: GameState,
    regionId: string,
    playerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    const unitsThere = this.getUnitsInRegion(state, regionId);
    return (
      !unitsThere.some((unit) => unit.ownerId === playerId) &&
      unitsThere.some((unit) => !this.isAllied(state, unit.ownerId, playerId, factions)) &&
      state.missileDeclarations[regionId] !== undefined &&
      (state.combats[regionId] !== undefined || this.hasPendingMissileStrike(state, regionId, playerId, unitCatalog))
    );
  }

  /** How many strikes this player declared and has not fired yet, over all regions. */
  countDeclaredStrikes(state: GameState, playerId: string): number {
    return Object.values(state.missileDeclarations)
      .flat()
      .filter((launcherId) => this.getUnitInstance(state, launcherId)?.ownerId === playerId).length;
  }

  /** How many missiles of any type this player's Reserve holds (PROJECT_RULES.md section 15 — every declared strike needs one). */
  countMissilesInReserve(
    state: GameState,
    playerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): number {
    return (this.getPlayer(state, playerId)?.reserve ?? [])
      .filter((entry) => unitCatalog[entry.unitId]?.category === 'missile')
      .reduce((total, entry) => total + entry.quantity, 0);
  }

  /** Whether this player's Reserve holds at least one missile of any type. */
  hasAnyMissileInReserve(
    state: GameState,
    playerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
  ): boolean {
    return this.countMissilesInReserve(state, playerId, unitCatalog) > 0;
  }

  /** A fresh RegionCombat for a newly-opened battle. */
  createInitialCombat(
    state: GameState,
    regionId: string,
    playerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>> = {},
  ): RegionCombat {
    const hasSubmarineSurprise = this.hasPendingSubmarineSurprise(state, regionId, playerId, unitCatalog, factions);
    return {
      regionId,
      round: 1,
      step: this.hasPendingMissileStrike(state, regionId, playerId, unitCatalog)
        ? 'missileChoice'
        : hasSubmarineSurprise
          ? 'submarineSurpriseRoll'
          : 'attackerRoll',
      pendingDefenderCasualties: 0,
      pendingAttackerCasualties: 0,
      lastAttackerRolls: [],
      lastDefenderRolls: [],
      attackerCasualties: [],
      defenderCasualties: [],
      armedMissileUnitId: null,
      missileResult: null,
    };
  }

  /** Whether a submarine declared this naval attack and the defending force does not contain a blocking warship. */
  hasPendingSubmarineSurprise(
    state: GameState,
    regionId: string,
    playerId: string,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>> = {},
  ): boolean {
    if (!state.seaZones[regionId]) {
      return false;
    }
    const attackingSubmarine = [...state.attackRecords].reverse().find((record) => {
      if (record.toRegionId !== regionId || record.kind !== 'contest') {
        return false;
      }
      const unit = this.getUnitInstance(state, record.unitInstanceId);
      return (
        unit !== null &&
        unit.ownerId === playerId &&
        unit.regionId === regionId &&
        unitCatalog[unit.unitId]?.submarineSurpriseAttack === true
      );
    });
    if (!attackingSubmarine) {
      return false;
    }
    const attacker = this.getUnitInstance(state, attackingSubmarine.unitInstanceId);
    const blockedUnitIds = attacker ? unitCatalog[attacker.unitId]?.navalBypassBlockedUnitIds ?? [] : [];
    return !state.units.some(
      (unit) =>
        unit.regionId === regionId &&
        this.isHostileTo(state, unit.ownerId, playerId, factions) &&
        blockedUnitIds.includes(unit.unitId),
    );
  }

  /**
   * Standable regions this unit can reach this turn, region id -> the number
   * of movement points it costs to get there (its distance in hops from the
   * unit's current location, BFS up to movesRemaining). "Standable" = a
   * region the unit could legally END on: friendly-owned, truly empty, or
   * any sea zone for naval. Air units path over anything (they only ignore
   * terrain, not distance — a Fighter with movement 4 reaches up to 4
   * regions away); land units path only through friendly/empty territory.
   */
  getReachableMoves(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): ReadonlyMap<string, number> {
    return this.computeReach(state, unit, unitCatalog, factions).moves;
  }

  /**
   * Regions/sea zones holding hostile units (enemy-owned, or a neutral
   * garrison — PROJECT_RULES.md section 2) this unit can reach and attack
   * this turn, id -> movement-point cost to enter. Land units must path
   * through friendly/empty territory and enter the hostile region on the
   * final hop; air units fly over anything within their movement range, and
   * those with canAttackShips may also target sea zones holding hostile ships;
   * naval units path sea-zone to sea-zone and can attack any reachable sea
   * zone holding a hostile ship (PROJECT_RULES.md section 30 extension —
   * ship-to-ship combat resolves exactly like a land battle, see
   * AttackCommand's naval branch and RulesEngine.isCombatParticipant).
   */
  getReachableAttacks(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): ReadonlyMap<string, number> {
    return this.computeReach(state, unit, unitCatalog, factions).attacks;
  }

  /**
   * Regions a missile-capable launcher may declare a strike on this turn
   * (PROJECT_RULES.md section 15/16) — missiles fly over any terrain, so the
   * path may cross enemy/neutral regions, and the hop cap isn't the
   * launcher's own movesRemaining
   * (it never moves) — it's the longest range among missiles currently in
   * the declaring player's Reserve: 1 hop normally, 2 if they hold a Missile
   * B (UnitDefinition.missileRange), data-driven rather than hardcoded.
   */
  getMissileStrikeTargets(
    state: GameState,
    launcher: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): ReadonlyMap<string, number> {
    const player = this.getPlayer(state, launcher.ownerId);
    const range = (player?.reserve ?? []).reduce((best, entry) => {
      const def = unitCatalog[entry.unitId];
      if (entry.quantity <= 0 || def?.category !== 'missile') {
        return best;
      }
      return Math.max(best, def.missileRange ?? 1);
    }, 1);
    // Missiles fly: they cross enemy/neutral territory by hop count alone, like air units.
    const { attacks } = this.computeReach(state, launcher, unitCatalog, factions, range, 'air');
    // A strike needs something to hit: an empty enemy region is no target.
    return new Map([...attacks].filter(([id]) => this.isDefendedByHostiles(state, id, launcher.ownerId, factions)));
  }

  /**
   * Plain-move destinations (PROJECT_RULES.md section 17): reachable
   * regions the mover ALREADY owns — no neutral/empty expansion here, that
   * belongs to Attack Moves. Naval units keep full sea-zone mobility
   * (sea zones have no owner), which is also how MoveUnitCommand lets a
   * transport reposition during Attack Moves (section 7) — this query
   * itself has no phase concept, callers gate which phases it applies to.
   */
  getTacticalMoveDestinations(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): readonly string[] {
    const category = unitCatalog[unit.unitId]?.category;
    const reachable = this.computeReach(state, unit, unitCatalog, factions).moves;
    if (category === 'naval') {
      return [...reachable.keys()];
    }
    return [...reachable.keys()].filter((regionId) => state.regions[regionId]?.ownerId === unit.ownerId);
  }

  /**
   * Attack Moves targets (PROJECT_RULES.md sections 7/8): reachable hostile
   * regions. A Rocket System only attacks by missile, so its targets come
   * from getMissileStrikeTargets instead (whatever range its Reserve currently
   * supports). A Destroyer keeps its normal naval attack targets as well as
   * missile targets.
   */
  getLegalAttackTargets(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): readonly string[] {
    if (!this.canAttackAgain(state, unit, unitCatalog, factions)) {
      return [];
    }
    const unitDef = unitCatalog[unit.unitId];
    if (unitDef?.canDeclareMissile && unitDef.category !== 'naval') {
      return [...this.getMissileStrikeTargets(state, unit, unitCatalog, factions).keys()];
    }
    const targets = new Set(this.computeReach(state, unit, unitCatalog, factions).attacks.keys());
    if (unitDef?.canDeclareMissile) {
      for (const target of this.getMissileStrikeTargets(state, unit, unitCatalog, factions).keys()) {
        targets.add(target);
      }
    }
    return [...targets];
  }

  /**
   * Whether having attacked already leaves this unit free to attack: only a
   * unit with captureThrough (Tank, PROJECT_RULES.md section 21) continues, and
   * only from a region it took without a fight, never from one still contested.
   */
  canAttackAgain(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    return (
      !unit.hasFoughtThisTurn ||
      (unitCatalog[unit.unitId]?.captureThrough === true &&
        !state.units.some(
          (candidate) =>
            candidate.regionId === unit.regionId && this.isHostileTo(state, candidate.ownerId, unit.ownerId, factions),
        ))
    );
  }

  /** Whether any unit not allied with `ownerId` (a different team, PROJECT_RULES.md section 2) currently sits in `regionId` — enemy defenders, or a neutral garrison. A teammate's units never count, even under a different player id. */
  private isDefendedByHostiles(
    state: GameState,
    regionId: string,
    ownerId: string,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    return state.units.some(
      (candidate) => candidate.regionId === regionId && !this.isAllied(state, candidate.ownerId, ownerId, factions),
    );
  }

  private isHostileRegion(
    state: GameState,
    regionId: string,
    ownerId: string,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    const region = state.regions[regionId];
    if (!region) {
      return false; // sea zones aren't Regions at all — see isHostileSeaZone for naval attack targeting
    }
    if (region.ownerId !== null && !this.isAllied(state, region.ownerId, ownerId, factions)) {
      return true;
    }
    return this.isDefendedByHostiles(state, regionId, ownerId, factions);
  }

  /**
   * A sea zone counts as a naval attack target if any hostile (non-allied)
   * unit (a ship, or that ship's embarked cargo — always the same owner as
   * the ship, since a transport can only carry its own side's units) is
   * sitting there. Sea zones have no owner, so unlike isHostileRegion there's
   * no ownership-based branch — pure presence (of a non-teammate) is the
   * whole rule; two allies' ships may freely share a zone.
   */
  private isHostileSeaZone(
    state: GameState,
    seaZoneId: string,
    ownerId: string,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    return state.units.some(
      (candidate) => candidate.regionId === seaZoneId && !this.isAllied(state, candidate.ownerId, ownerId, factions),
    );
  }

  /**
   * Whether this unit actually fights in a naval battle (PROJECT_RULES.md
   * section 8, naval extension): a unit not currently embarked always
   * fights (this covers every land-region battle, and every ship in a sea
   * zone). A unit that IS embarked (transportedBy set) only fights if it's
   * an air unit (a carried Fighter/Helicopter still flies combat air
   * patrol) — embarked land/support cargo (Infantry, Tank, Rocket System...)
   * rides along but never rolls dice or can be chosen as a casualty; if its
   * transport is sunk, it goes down with it (RemoveCasualtyCommand).
   */
  isCombatParticipant(unit: UnitInstance, unitCatalog: Readonly<Record<string, UnitDefinition>>): boolean {
    if (unit.transportedBy === null) {
      return true;
    }
    return unitCatalog[unit.unitId]?.category === 'air';
  }

  /** Can a path pass THROUGH this location? Submarines ignore every hostile ship except unit ids listed in their data. */
  private isTraversable(
    state: GameState,
    id: string,
    ownerId: string,
    category: string | undefined,
    unitDef: UnitDefinition | undefined,
    factions: Readonly<Record<string, Faction>>,
  ): boolean {
    if (category === 'naval') {
      if (!(id in state.seaZones)) {
        return false;
      }
      const blockedUnitIds = unitDef?.navalBypassBlockedUnitIds;
      if (!blockedUnitIds) {
        return !this.isHostileSeaZone(state, id, ownerId, factions);
      }
      return !state.units.some(
        (unit) =>
          unit.regionId === id &&
          !this.isAllied(state, unit.ownerId, ownerId, factions) &&
          blockedUnitIds.includes(unit.unitId),
      );
    }
    if (category === 'air') {
      return id in state.regions || id in state.seaZones;
    }
    const region = state.regions[id];
    if (!region) {
      return false;
    }
    if (region.ownerId === ownerId) {
      return true;
    }
    return region.ownerId === null && !this.isDefendedByHostiles(state, id, ownerId, factions);
  }

  /** Can the unit END its move here? Friendly-owned, truly empty, or any sea zone for naval. */
  private isStandable(state: GameState, id: string, ownerId: string, category: string | undefined): boolean {
    if (category === 'naval') {
      return id in state.seaZones;
    }
    const region = state.regions[id];
    if (!region) {
      return false;
    }
    if (region.ownerId === ownerId) {
      return true;
    }
    return region.ownerId === null && !state.units.some((u) => u.regionId === id);
  }

  /** Owned, and not only taken this very turn: a strait bridge opens the turn after its far side falls. */
  private isHeldSinceEarlierTurn(state: GameState, regionId: string, ownerId: string): boolean {
    const region = state.regions[regionId];
    return region?.ownerId === ownerId && region.capturedOnTurn !== state.turnNumber;
  }

  /** Category-specific one-hop neighbours of a location for path-finding (straits and sea-zone links included per land/air rules). */
  private oneHopNeighbours(
    state: GameState,
    unit: UnitInstance,
    fromId: string,
    category: string | undefined,
  ): readonly string[] {
    if (category === 'naval') {
      const seaZone = state.seaZones[fromId];
      return seaZone ? seaZone.neighbors.filter((id) => id in state.seaZones) : [];
    }
    if (category === 'air') {
      const seaZone = state.seaZones[fromId];
      if (seaZone) {
        return [
          ...seaZone.neighbors.filter((id) => id in state.seaZones),
          ...seaZone.adjacentRegionIds.filter((id) => id in state.regions),
        ];
      }
      const region = state.regions[fromId];
      if (!region) {
        return [];
      }
      const adjacentSeaZones = Object.values(state.seaZones)
        .filter((candidate) => candidate.adjacentRegionIds.includes(fromId))
        .map((candidate) => candidate.id);
      const straitLandings = state.straits.flatMap((strait) =>
        strait.regionA === fromId ? [strait.regionB] : strait.regionB === fromId ? [strait.regionA] : [],
      );
      return [...region.neighbors, ...straitLandings, ...adjacentSeaZones];
    }
    const region = state.regions[fromId];
    if (!region) {
      return [];
    }
    const result: string[] = [...region.neighbors];
    for (const strait of state.straits.filter(({ aircraftOnly }) => !aircraftOnly)) {
      const otherSide =
        strait.regionA === fromId ? strait.regionB : strait.regionB === fromId ? strait.regionA : null;
      if (!otherSide) {
        continue;
      }
      if ([strait.regionA, strait.regionB].every((id) => this.isHeldSinceEarlierTurn(state, id, unit.ownerId))) {
        result.push(otherSide);
      }
    }
    return result;
  }

  /**
   * Breadth-first movement reachability up to the unit's movesRemaining.
   * Produces three maps keyed by region/sea-zone id: `moves` (standable
   * locations the unit can reach, id -> hop cost), `attacks` (hostile
   * regions it can enter, id -> hop cost of the entering move) and `distance`
   * (every location it can pass, whether or not it may stop there). Shared by
   * every movement/attack query so legality and movement-point cost can
   * never drift apart.
   */
  private computeReach(
    state: GameState,
    unit: UnitInstance,
    unitCatalog: Readonly<Record<string, UnitDefinition>>,
    factions: Readonly<Record<string, Faction>>,
    maxMovesOverride?: number,
    categoryOverride?: string,
  ): { moves: Map<string, number>; attacks: Map<string, number>; distance: Map<string, number> } {
    const category = categoryOverride ?? unitCatalog[unit.unitId]?.category;
    const unitDef = unitCatalog[unit.unitId];
    const maxMoves = maxMovesOverride ?? unit.movesRemaining;
    const distance = new Map<string, number>([[unit.regionId, 0]]);
    const moves = new Map<string, number>();
    const attacks = new Map<string, number>();
    const queue: string[] = [unit.regionId];

    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined) {
        break;
      }
      const currentDistance = distance.get(current);
      if (currentDistance === undefined || currentDistance >= maxMoves) {
        continue;
      }
      const nextDistance = currentDistance + 1;
      for (const neighbour of this.oneHopNeighbours(state, unit, current, category)) {
        const targetsShips =
          category === 'naval' ||
          (category === 'air' && unitDef?.canAttackShips === true && neighbour in state.seaZones);
        const isHostileTarget =
          targetsShips
            ? this.isHostileSeaZone(state, neighbour, unit.ownerId, factions)
            : this.isHostileRegion(state, neighbour, unit.ownerId, factions);
        if (isHostileTarget) {
          const existing = attacks.get(neighbour);
          if (existing === undefined || nextDistance < existing) {
            attacks.set(neighbour, nextDistance);
          }
        }
        if (this.isTraversable(state, neighbour, unit.ownerId, category, unitDef, factions)) {
          const existing = distance.get(neighbour);
          if (existing === undefined || nextDistance < existing) {
            distance.set(neighbour, nextDistance);
            queue.push(neighbour);
            if (this.isStandable(state, neighbour, unit.ownerId, category)) {
              const existingMove = moves.get(neighbour);
              if (existingMove === undefined || nextDistance < existingMove) {
                moves.set(neighbour, nextDistance);
              }
            }
          }
        }
      }
    }
    return { moves, attacks, distance };
  }
}

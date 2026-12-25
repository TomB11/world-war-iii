import { GameState } from '../../models/game-state.model';
import { RulesEngine } from '../rules-engine';
import { faction, player, region, testState, TEST_ECONOMY_CONFIG } from '../test-fixtures';
import { ContinueToTeamVictoryCommand } from './continue-to-team-victory.command';

describe('ContinueToTeamVictoryCommand', () => {
  const rules = new RulesEngine();
  const factions = {
    p1: faction({ id: 'p1', teamId: 'team-east' }),
    p2: faction({ id: 'p2', teamId: 'team-east' }),
  };
  const command = new ContinueToTeamVictoryCommand(TEST_ECONOMY_CONFIG, factions);

  function stateWithStars(p1Stars: number, p2Stars: number): GameState {
    const owners = [...Array<string>(p1Stars).fill('p1'), ...Array<string>(p2Stars).fill('p2')];
    return testState({
      players: [player({ id: 'p1' }), player({ id: 'p2' })],
      regions: Object.fromEntries(
        owners.map((ownerId, index) => [`r${index}`, region({ id: `r${index}`, ownerId, isVictoryStar: true })]),
      ),
    });
  }

  const statusOf = (state: GameState) => rules.getVictoryStatus(state, TEST_ECONOMY_CONFIG, factions);

  it('clears a solo win so the game can go on', () => {
    const state = stateWithStars(TEST_ECONOMY_CONFIG.soloVictoryStarCount, 0);
    expect(statusOf(state)).toEqual({ winnerId: 'p1', type: 'solo', starCount: TEST_ECONOMY_CONFIG.soloVictoryStarCount });

    expect(statusOf(command.execute(state).state)).toBeNull();
  });

  it('still ends the game on a team victory afterwards', () => {
    const solo = TEST_ECONOMY_CONFIG.soloVictoryStarCount;
    const team = TEST_ECONOMY_CONFIG.teamVictoryStarCount;
    const continued: GameState = { ...stateWithStars(solo, team - solo), teamVictoryOnly: true };

    expect(statusOf(continued)).toEqual({ winnerId: 'team-east', type: 'team', starCount: team });
  });

  it('reports the team victory when both thresholds are met, and refuses to continue past it', () => {
    const solo = TEST_ECONOMY_CONFIG.soloVictoryStarCount;
    const state = stateWithStars(solo, TEST_ECONOMY_CONFIG.teamVictoryStarCount - solo);

    expect(statusOf(state)?.type).toBe('team');
    expect(command.execute(state).state).toBe(state);
  });

  it('does nothing when nobody has won', () => {
    const state = stateWithStars(1, 1);
    expect(command.execute(state).state).toBe(state);
  });
});

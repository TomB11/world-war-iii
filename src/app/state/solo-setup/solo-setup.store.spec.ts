import { TestBed } from '@angular/core/testing';
import { SoloSetupStore } from './solo-setup.store';

describe('SoloSetupStore', () => {
  function setup(): InstanceType<typeof SoloSetupStore> {
    TestBed.configureTestingModule({});
    return TestBed.inject(SoloSetupStore);
  }

  it('starts with no human team and no selection (today\'s full hotseat default)', () => {
    const store = setup();
    expect(store.mode()).toBeNull();
    expect(store.humanTeamId()).toBeNull();
    expect(store.humanFactionIds()).toEqual([]);
    expect(store.selection()).toBeNull();
  });

  it('setMode records the player\'s choice from GameModeComponent', () => {
    const store = setup();
    store.setMode('solo-ai');
    expect(store.mode()).toBe('solo-ai');
  });

  it('setHumanFactionSelection records the alliance and selected factions', () => {
    const store = setup();
    store.setHumanFactionSelection('team-west', ['euto', 'usa']);
    expect(store.humanTeamId()).toBe('team-west');
    expect(store.humanFactionIds()).toEqual(['euto', 'usa']);
  });

  it('setSelection records the full Solo Command Mode selection from SoloSetupComponent', () => {
    const store = setup();
    store.setHumanFactionSelection('team-west', ['euto', 'usa']);
    store.setSelection({
      humanTeamId: 'team-west',
      humanFactionIds: ['euto', 'usa'],
      doctrine: 'aggressor',
      difficulty: 'hard',
    });
    expect(store.selection()).toEqual({
      humanTeamId: 'team-west',
      humanFactionIds: ['euto', 'usa'],
      doctrine: 'aggressor',
      difficulty: 'hard',
    });
  });

  it('setSelection(null) preserves the "skip" (full hotseat) path', () => {
    const store = setup();
    store.setSelection({
      humanTeamId: 'team-east',
      humanFactionIds: ['russia'],
      doctrine: 'fortress',
      difficulty: 'normal',
    });
    store.setSelection(null);
    expect(store.selection()).toBeNull();
  });
});

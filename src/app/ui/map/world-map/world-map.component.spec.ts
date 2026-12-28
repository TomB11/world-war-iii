import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DataLoaderService, InitialGameData } from '../../../services/data-loader.service';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MapUiStore } from '../../../state/map/map-ui.store';
import { MovementStore } from '../../../state/movement/movement.store';
import { faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../../../engine/test-fixtures';
import { MapRenderer } from '../rendering/map-renderer';
import { WorldMapComponent } from './world-map.component';

/** A unit dragged from its card over the map: `forward`, the only region it can go to, lies in the middle. */
describe('WorldMapComponent', () => {
  let fixture: ComponentFixture<WorldMapComponent>;
  let panel: HTMLElement | null = null;

  beforeEach(async () => {
    const data: InitialGameData = {
      gameState: testState({
        phase: 'tacticalMoves',
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['forward'], position: { x: 0.2, y: 0.5 } }),
          forward: region({ id: 'forward', ownerId: 'p1', neighbors: ['home'], position: { x: 0.5, y: 0.5 } }),
          beside: region({ id: 'beside', ownerId: 'p1', neighbors: [], position: { x: 0.47, y: 0.5 } }),
        },
        units: [unitInstance({ id: 'u1', unitId: 'infantry', ownerId: 'p1', regionId: 'home' })],
      }),
      factions: [faction({ id: 'p1', teamId: 'west' }), faction({ id: 'p2', teamId: 'east' })],
      units: { infantry: unitDef({ id: 'infantry' }), transport: unitDef({ id: 'transport', category: 'naval' }) },
      economyConfig: TEST_ECONOMY_CONFIG,
      aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
      aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
      aiDifficulty: { presets: {} },
      aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    await TestBed.inject(GameCoreStore).initialize();
    // Painting needs every region of the real world; these tests are about the pointer.
    spyOn(MapRenderer.prototype, 'draw');
    fixture = TestBed.createComponent(WorldMapComponent);
    Object.assign((fixture.nativeElement as HTMLElement).style, { position: 'fixed', inset: '0', width: '800px', height: '400px' });
    fixture.detectChanges();
    TestBed.inject(MovementStore).startExternalUnitDrag('u1');
    fixture.detectChanges();
  });

  afterEach(() => {
    panel?.remove();
    panel = null;
    fixture.destroy();
  });

  function release(type: 'pointerup' | 'pointercancel' = 'pointerup', isPrimary = true): void {
    const { left, top, width, height } = (fixture.nativeElement as HTMLElement).getBoundingClientRect();
    window.dispatchEvent(
      new PointerEvent(type, { clientX: left + width / 2, clientY: top + height / 2, isPrimary }),
    );
  }
  const unitLocation = (): string | undefined => TestBed.inject(GameCoreStore).state()?.units[0].regionId;
  const isDragging = (): boolean => TestBed.inject(MapUiStore).externalDrag() !== null;

  it('moves a unit dropped on the map', () => {
    release();
    expect(unitLocation()).toBe('forward');
    expect(isDragging()).toBeFalse();
  });

  it('leaves the unit where it was when it is dropped on a panel over the map', () => {
    panel = document.createElement('div');
    Object.assign(panel.style, { position: 'fixed', inset: '0', zIndex: '9999' });
    document.body.append(panel);
    release();
    expect(unitLocation()).toBe('home');
    expect(isDragging()).toBeFalse();
  });

  it('leaves the unit where it was when the browser cancels the pointer', () => {
    release('pointercancel');
    expect(unitLocation()).toBe('home');
    expect(isDragging()).toBeFalse();
  });

  it('ignores a second finger while the unit is being dragged', () => {
    release('pointerup', false);
    expect(unitLocation()).toBe('home');
    expect(isDragging()).toBeTrue();
  });

  it("lands a ship's cargo dragged by its icon at sea", async () => {
    release('pointercancel');
    const gameCoreStore = TestBed.inject(GameCoreStore);
    const state = gameCoreStore.state();
    if (!state) {
      throw new Error('expected a loaded game');
    }
    await gameCoreStore.loadGame({
      ...state,
      seaZones: {
        sea: { id: 'sea', label: '1', position: { x: 0.4, y: 0.7 }, neighbors: [], adjacentRegionIds: ['forward'] },
      },
      units: [
        unitInstance({ id: 'cargo', unitId: 'infantry', ownerId: 'p1', regionId: 'sea', transportedBy: 'ship' }),
        // Out of moves, so the only icon there to grab is the cargo.
        unitInstance({ id: 'ship', unitId: 'transport', ownerId: 'p1', regionId: 'sea', movesRemaining: 0 }),
      ],
    });
    TestBed.inject(MapUiStore).selectRegion('sea');
    fixture.detectChanges();

    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas') as HTMLCanvasElement;
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const mouse = (type: string, x: number, y: number): boolean =>
      canvas.dispatchEvent(
        new PointerEvent(type, { clientX: left + x, clientY: top + y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }),
      );
    const isHeld = (): boolean => canvas.classList.contains('unit-dragging');
    for (let y = height / 2; y < height && !isHeld(); y += 5) {
      for (let x = 0; x < width / 2 && !isHeld(); x += 5) {
        mouse('pointerdown', x, y);
        if (!isHeld()) {
          mouse('pointercancel', x, y);
        }
      }
    }
    expect(isHeld()).toBeTrue();
    mouse('pointerup', width / 2, height / 2);

    const cargo = gameCoreStore.state()?.units.find(({ id }) => id === 'cargo');
    expect(cargo?.regionId).toBe('forward');
    expect(cargo?.transportedBy).toBeNull();
  });

  describe('on a touch screen', () => {
    /** A tap on the canvas, `offsetX` pixels from its middle, with the click the browser makes of it. */
    function tapMap(offsetX = 0, start = true): void {
      const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas') as HTMLCanvasElement;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const at = { clientX: left + width / 2 + offsetX, clientY: top + height / 2, pointerId: 7, pointerType: 'touch', isPrimary: true };
      if (start) {
        canvas.dispatchEvent(new PointerEvent('pointerdown', at));
        canvas.dispatchEvent(new PointerEvent('pointerup', at));
      }
      canvas.dispatchEvent(new MouseEvent('click', at));
    }
    const carriedId = (): string | undefined => TestBed.inject(MapUiStore).carriedUnit()?.unitInstanceId;

    beforeEach(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: 1, clientY: 1, pointerType: 'touch', isPrimary: true }));
      fixture.detectChanges();
    });

    it('picks a unit up with a tap on its card and moves it with a tap near the target', () => {
      expect(isDragging()).toBeFalse();
      expect(carriedId()).toBe('u1');
      // The rest of the tap on the card, which reaches the map once the card is gone.
      tapMap(0, false);
      expect(carriedId()).toBe('u1');

      tapMap(20);
      expect(unitLocation()).toBe('forward');
      expect(carriedId()).toBeUndefined();
    });

    it('puts the unit back with a tap on another place right next to the target', () => {
      tapMap(-20);
      expect(unitLocation()).toBe('home');
      expect(carriedId()).toBeUndefined();
    });

    it('puts the unit back with a tap anywhere else', () => {
      tapMap(150);
      expect(unitLocation()).toBe('home');
      expect(carriedId()).toBeUndefined();
    });
  });
});

import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { PHASE_GUIDE_AUTO_SHOW_STORAGE_KEY } from './phase-guide.constants';

interface PhaseGuideSlice {
  readonly isOpen: boolean;
  readonly autoShowEnabled: boolean;
}

function readAutoShowPreference(): boolean {
  try {
    return localStorage.getItem(PHASE_GUIDE_AUTO_SHOW_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** UI-only state of the "how to play this phase" overlay (CODING_STANDARDS.md section 10) — no gameplay logic. */
export const PhaseGuideStore = signalStore(
  { providedIn: 'root' },
  withState<PhaseGuideSlice>({ isOpen: false, autoShowEnabled: readAutoShowPreference() }),
  withMethods((store) => ({
    open(): void {
      patchState(store, { isOpen: true });
    },
    close(): void {
      patchState(store, { isOpen: false });
    },
    setAutoShow(enabled: boolean): void {
      patchState(store, { autoShowEnabled: enabled });
      try {
        localStorage.setItem(PHASE_GUIDE_AUTO_SHOW_STORAGE_KEY, String(enabled));
      } catch {
        // Storage unavailable: the preference just lasts for this session.
      }
    },
  })),
);

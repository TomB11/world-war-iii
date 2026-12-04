import { REBEL_OWNER_ID } from '../constants/synthetic-owner-ids.constants';

export function getOwnerFlagPath(ownerId: string | null): string {
  if (ownerId === null) {
    return 'assets/flags/neutral.png';
  }
  if (ownerId === REBEL_OWNER_ID) {
    return 'assets/flags/rebels.svg';
  }
  return `assets/flags/${ownerId}.png`;
}

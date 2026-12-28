import { getCount } from './selectors.js';

export const GUEST_MODE_KEY = 'liftlings.guestMode';

export function hasSaveProgress(save) {
  return Boolean(getCount(save) || save.pet != null || Number(save.petXp || save.xp) > 0
    || save.roster?.length || Object.keys(save.drafts || {}).length || save.customRegions?.length
    || save.customExercises?.length || Object.keys(save.badges || {}).length || save.hearts
    || save.stickers?.length || save.campDecor?.owned?.length || save.trainerName && save.trainerName !== 'Trainer');
}

export function shouldShowWelcome({ user, guestMode, save }) {
  return !user && !guestMode && !hasSaveProgress(save);
}

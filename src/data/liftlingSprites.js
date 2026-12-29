import manifest from './liftlingsManifest.json' with { type: 'json' };

export const LIFTLINGS_MANIFEST = manifest;
export const LIFTLING_SPECIES_IDS = Object.keys(manifest.species);

export function getLiftlingSpriteMeta(speciesId) {
  if (speciesId && Object.hasOwn(manifest.species, speciesId)) {
    return manifest.species[speciesId];
  }
  return manifest.species.mossby;
}

export function getLiftlingFrontSrc(speciesId) {
  return getLiftlingSpriteMeta(speciesId).front;
}

export function getLiftlingBackSrc(speciesId) {
  return getLiftlingSpriteMeta(speciesId).back;
}

export function getLiftlingMenuSrc(speciesId) {
  return getLiftlingSpriteMeta(speciesId).menu;
}

export function getLiftlingSilhouetteSrc(speciesId) {
  return getLiftlingSpriteMeta(speciesId).silhouette;
}

export function getLiftlingMotionProfile(speciesId) {
  return getLiftlingSpriteMeta(speciesId).motionProfile || manifest.defaultMotionProfile || 'bouncy';
}

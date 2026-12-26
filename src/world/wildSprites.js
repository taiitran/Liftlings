import { getSpecies, getSpeciesSpriteSrc, getStarterSpeciesId } from '../data/creatures.js';

const imageCache = new Map();

export function getLiftlingSpriteImage(speciesId, fallbackPetIdx = 0, fallbackStage = 0) {
  if (typeof Image === 'undefined') return null;
  const resolvedId = speciesId && getSpecies(speciesId)
    ? speciesId
    : getStarterSpeciesId(fallbackPetIdx ?? 0, fallbackStage ?? 0);
  const src = getSpeciesSpriteSrc(resolvedId);
  if (imageCache.has(src)) return imageCache.get(src);
  const img = new Image();
  img.src = src;
  imageCache.set(src, img);
  return img;
}

export function getLiftlingSpriteUrl(speciesId) {
  return getSpeciesSpriteSrc(speciesId);
}

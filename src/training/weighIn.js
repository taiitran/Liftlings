export const KG_PER_LB = 0.45359237;
export const DOTS_DIVISIONS = { men: 'Men', women: 'Women' };

export const defaultDotsDivision = gender => gender === 'girl' ? 'women' : 'men';
export const validDotsDivision = value => Object.hasOwn(DOTS_DIVISIONS, value);
export const validBodyweightLbs = value => Number.isFinite(value) && value >= 66 && value <= 250 / KG_PER_LB;

export function readWeighIn(fields) {
  const kg = fields.weightUnit === 'kg';
  const weight = Number(fields.bodyweight);
  const [min, max] = kg ? [30, 250] : [66, 550];
  if (weight < min || weight > max || !Number.isFinite(weight)) {
    return { error: `Enter a bodyweight from ${min} to ${max} ${kg ? 'kg' : 'lbs'}.` };
  }
  if (!validDotsDivision(fields.dotsDivision)) return { error: 'Choose a DOTS division.' };
  return { bodyweightLbs: kg ? weight / KG_PER_LB : weight, dotsDivision: fields.dotsDivision };
}

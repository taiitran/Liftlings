import { fitathlonGearOwned } from './fitathlon.js';
import { GEAR, SLOTS } from '../data/wardrobe.js';
import { getCampaign } from './campaign.js';
import { getCount, getTotalBadges } from './selectors.js';

const metrics = { visits: 'workout', badges: 'Region Badge', chapters: 'Story chapter', stamps: 'Guild Stamp' };

export function wardrobe(save) {
  const { stamps, earned } = getCampaign(save);
  const progress = { stamps, chapters: earned.length, badges: getTotalBadges(save), visits: getCount(save) };
  let balance = stamps;
  const purchases = {};
  // A receipt is keyed by item. Replay concurrent offline buys in a stable order
  // so duplicates cost once and two clients cannot spend the same last stamp.
  const receipts = Object.entries(save.purchases || {}).filter(([id, time]) =>
    Object.hasOwn(GEAR, id) && GEAR[id].cost && Number.isSafeInteger(time) && time > 0);
  receipts.sort(([a, ta], [b, tb]) => ta - tb || a.localeCompare(b));
  for (const [id, time] of receipts) {
    if (balance < GEAR[id].cost) continue;
    purchases[id] = time;
    balance -= GEAR[id].cost;
  }
  if (save.devUnlockWardrobe) {
    for (const [id, item] of Object.entries(GEAR)) {
      if (item.cost) purchases[id] = save.purchases?.[id] || 1;
    }
    return { balance, purchases, locks: {} };
  }
  const locks = {};
  for (const [id, item] of Object.entries(GEAR)) {
    if (item.fitathlon && !fitathlonGearOwned(save.fitathlon, id)) locks[id] = 'Fitathlon Prize Shop';
    if (item.cost && !purchases[id]) locks[id] = 'Camp Shop · ' + item.cost + (item.cost === 1 ? ' Stamp' : ' Stamps');
    for (const [key, label] of Object.entries(metrics)) {
      if (item[key] > progress[key]) locks[id] = item[key] + ' ' + label + (item[key] === 1 ? '' : 's');
    }
  }
  return { balance, purchases, locks };
}

export function restoreWardrobe(save) {
  const { purchases, locks } = wardrobe(save);
  save.purchases = purchases;
  for (const slot of Object.keys(SLOTS)) {
    if (locks[save.trainer.appearance.equipped[slot]]) save.trainer.appearance.equipped[slot] = slot === 'outfit' ? 'jacket' : 'none';
  }
  for (const inst of save.roster) if (locks[inst.accessory]) inst.accessory = 'none';
}

const COUNTER_DIALOGUE = {
  'plaza-fitathlon': {
    speaker: 'Announcer',
    text: 'Welcome to the Fitathlon Counter! Registration opens in Part 2B. Bring your training crew when the events begin.'
  },
  'plaza-prizes': {
    speaker: 'Shopkeeper',
    text: 'Welcome to the Prize Shop! The Daily Rotating Prize Shop opens in Part 2B. Check back for a fresh selection each day.'
  },
  'plaza-referee': {
    speaker: 'Referee',
    text: 'Welcome to Creature Versus! Want to take your squad into the Colosseum?'
  }
};

export function playPavilionInteraction(target, { dialogue, db, openColosseum }) {
  if (target.action === 'plaza-info') {
    dialogue.play([{ speaker: 'Plaza Info', text: 'Welcome to the Multiplayer Plaza. Visit the Referee for Creature Versus. Fitathlon registration and the Prize Shop open in Part 2B.' }]);
    return true;
  }
  if (target.action === 'plaza-trophies') {
    const { bestStreak, colosseumWins, gauntletClears, versusWins, trophyEarned } = db.colosseum;
    dialogue.play([{
      portrait: 'badge', speaker: 'Trophy Case',
      text: `Colosseum wins: ${colosseumWins}. Versus wins: ${versusWins}. Gauntlet clears: ${gauntletClears}. Best streak: ${bestStreak}/5. Gauntlet trophy: ${trophyEarned ? 'Earned' : 'Still to earn'}.`
    }]);
    return true;
  }

  if (!Object.hasOwn(COUNTER_DIALOGUE, target.action)) return false;
  const choices = target.action === 'plaza-referee'
    ? [{ label: 'Yes, open Versus', onSelect: () => openColosseum('versus') }, { label: 'Not right now' }]
    : [{ label: 'Got it' }];
  dialogue.play([{ ...COUNTER_DIALOGUE[target.action], portrait: target.portrait }], { choices });
  return true;
}

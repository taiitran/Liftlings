const COUNTER_DIALOGUE = {
  'plaza-fitathlon': {
    speaker: 'Announcer',
    text: 'Welcome to Fitathlon! Join a lobby with friends, then log eligible workouts after the match starts. Ready to open the Hub?',
    confirm: 'Yes, open Fitathlon',
    screen: 'hub'
  },
  'plaza-prizes': {
    speaker: 'Shopkeeper',
    text: 'Welcome to the Prize Shop! Trade Fitathlon Points for supplies, training boosters, and gear. The stock changes every day.',
    confirm: 'Yes, browse Prize Shop',
    screen: 'shop'
  },
  'plaza-referee': {
    speaker: 'Referee',
    text: 'Welcome to Creature Versus! Want to take your squad into the Colosseum?',
    confirm: 'Yes, open Versus'
  },
  'plaza-trophies': {
    speaker: 'Trophy Case',
    text: 'The Hall of Champions records Fitathlon trophies, crown streaks, and personal bests. Take a look?',
    confirm: 'Yes, view Trophy Case',
    screen: 'trophies'
  }
};

export function playPavilionInteraction(target, { dialogue, openColosseum, openFitathlon }) {
  if (target.action === 'plaza-info') {
    dialogue.play([{
      speaker: 'Plaza Info',
      text: 'Talk to the Announcer to enter Fitathlon, the Shopkeeper to redeem points, or the Referee to enter Creature Versus. The Trophy Case is by the east aisle.'
    }]);
    return true;
  }
  if (!Object.hasOwn(COUNTER_DIALOGUE, target.action)) return false;
  const { speaker, text, confirm, screen } = COUNTER_DIALOGUE[target.action];
  const onSelect = screen ? () => openFitathlon(screen) : () => openColosseum('versus');
  dialogue.play([{ speaker, text, portrait: target.action === 'plaza-trophies' ? 'badge' : target.portrait }], {
    choices: [{ label: confirm, onSelect }, { label: 'Not right now' }]
  });
  return true;
}

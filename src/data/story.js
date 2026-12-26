// Story beats & dialogue aligned directly with docs/STORY.md

export const VERDANT_STORY = {
  welcome: [
    {
      speaker: 'Rival Koa',
      role: 'Fellow Trainer',
      portrait: 'rival',
      text: "Hey! Welcome to Grove Camp. I'm heading straight for Daisy Lake to test my old maxes on day one."
    },
    {
      speaker: 'Grove Camp Guide',
      role: 'Harbor Keeper',
      portrait: 'sign',
      text: 'Take it steady! The Training Hall opens your workout logger, and the south Ferry Dock sails to each island.'
    },
    {
      speaker: 'Grove Camp Guide',
      role: 'Harbor Keeper',
      portrait: 'pet',
      text: 'Full workouts, Short 3-lift sessions, and Wild Frontier trips all give equal +100 XP. Missed days never hurt your partner!'
    }
  ],
  weeks: [
    {
      island: 'Daisy Lake',
      master: 'Master Lin',
      badge: 'Dewdrop Badge',
      trailA: [
        { speaker: 'Master Lin', role: 'Daisy Lake Dojo', portrait: 'master', text: "Skip your old numbers at the dock. A pebble glides farther when you don't throw your shoulder out." },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "Heh, easy for you to say—I tried chasing last year's max on day one and my shoulders feel like driftwood." }
      ],
      dojoB: [
        { speaker: 'Master Lin', role: 'Daisy Lake Dojo', portrait: 'badge', text: 'Clean reps, calm breathing, zero rushing. Take the Dewdrop Badge — and rest up before Bramble Pass.' },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "You earned that so calmly... Fine, maybe I'll warm up properly next time." }
      ],
      rival: [
        { speaker: 'Rival Koa', role: 'Daisy Lake', portrait: 'rival', text: "I'm chasing last year's max on day one! Wait... why are you smiling with 4 reps left in the tank?" }
      ],
      wildRoute: 'Tall clover ripples along Daisy Lake. Wild Leaf and Water Liftlings gather here once Phase 3 trails open!'
    },
    {
      island: 'Bramble Pass',
      master: 'Master Rowan',
      badge: 'Briar Badge',
      trailA: [
        { speaker: 'Master Rowan', role: 'Bramble Pass Dojo', portrait: 'master', text: "The shortcut through the thorns looks fast, but the clear path always lasts longer. Pick lifts you'd happily meet again." }
      ],
      dojoB: [
        { speaker: 'Master Rowan', role: 'Bramble Pass Dojo', portrait: 'badge', text: 'Consistency beats heroics every time. Your Briar Badge is earned — even a Short trail visit counts here.' },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "Ugh... I pushed through soreness and skipped a rest day. Now I'm stuck in the camp tent watching you win calmly." }
      ],
      rival: [
        { speaker: 'Rival Koa', role: 'Camp Tent', portrait: 'rival', text: "Don't look at me... I skipped my rest day trying to stay ahead. How are you and your partner looking so fresh?" }
      ],
      wildRoute: 'Thorny hedges shelter sturdy wild Liftlings along Bramble Pass. Keep steady — encounters arrive in Phase 3!'
    },
    {
      island: 'Sunpool',
      master: 'Master Sol',
      badge: 'Sunburst Badge',
      trailA: [
        { speaker: 'Master Sol', role: 'Sunpool Dojo', portrait: 'master', text: 'Half the archipelago takes a sun-nap at noon. Add an extra set only if last week felt breezy.' }
      ],
      dojoB: [
        { speaker: 'Master Sol', role: 'Sunpool Dojo', portrait: 'badge', text: 'Bright, steady energy! Here is the Sunburst Badge.' },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "Wait... I tried a Short visit today and it still counted for +100 XP? My partner perked right back up!" }
      ],
      optionalC: [
        { speaker: 'Master Sol', role: 'Sunpool Dojo', portrait: 'master', text: "Fancy an arms-and-delts boardwalk rally? Zero pressure if you'd rather float in the pool." }
      ],
      rival: [
        { speaker: 'Rival Koa', role: 'Sunpool', portrait: 'rival', text: "Wait... a Short visit actually counted?! Three lifts, one clean set each, and my partner looks way happier." }
      ],
      wildRoute: 'Warm shallow springs shimmer beside Sunpool. Wild Fire and Water Liftlings love sunbathing here!'
    },
    {
      island: 'Stonefruit Hill',
      master: 'Master Bould',
      badge: 'Orchard Badge',
      trailA: [
        { speaker: 'Master Bould', role: 'Stonefruit Hill Dojo', portrait: 'master', text: "Orchards don't ripen overnight. Nudge one rep higher where it feels easy — leave the rest for next harvest." }
      ],
      dojoB: [
        { speaker: 'Master Bould', role: 'Stonefruit Hill Dojo', portrait: 'badge', text: 'Solid roots and honest pacing. The Orchard Badge is yours.' },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "I finally swapped out a lift I dreaded for one I actually enjoy. Feels way better than comparing logbooks with strangers." }
      ],
      optionalC: [
        { speaker: 'Master Bould', role: 'Stonefruit Hill Dojo', portrait: 'master', text: 'My orchard crew loves a light shoulder session while the carts unload. Jump in whenever.' }
      ],
      rival: [
        { speaker: 'Rival Koa', role: 'Stonefruit Hill', portrait: 'rival', text: "Turns out I don't have to force lifts I dread. Swapping to something fun made training feel easy again." }
      ],
      wildRoute: 'Terraced fruit groves hum with Stone and Leaf Liftlings. Mark this spot for Phase 3 befriending!'
    },
    {
      island: 'Cloudberry Wood',
      master: 'Master Fern',
      badge: 'Canopy Badge',
      trailA: [
        { speaker: 'Master Fern', role: 'Cloudberry Wood Dojo', portrait: 'master', text: 'The breeze up here knows when you are tired. Repeat the same weights whenever the last visit felt heavy.' }
      ],
      dojoB: [
        { speaker: 'Master Fern', role: 'Cloudberry Wood Dojo', portrait: 'badge', text: 'You stayed curious and listened to your body. Carry the Canopy Badge toward the coast.' },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "I took a guilt-free rest week and showed up refreshed! Want to run a Shrine Trial sometime instead of racing the clock?" }
      ],
      optionalC: [
        { speaker: 'Master Fern', role: 'Cloudberry Wood Dojo', portrait: 'master', text: 'We carved wooden dumbbells in the treehouse — stop by if extra reps sound fun today.' }
      ],
      rival: [
        { speaker: 'Rival Koa', role: 'Cloudberry Wood', portrait: 'rival', text: "Wild confession: taking a guilt-free rest week made me feel unstoppable. Let's chill with a match later!" }
      ],
      wildRoute: 'Mist drifts between ancient branches where Gale and Leaf Liftlings glide. Wild battles unlock in Phase 3!'
    },
    {
      island: 'Starlit Shore',
      master: 'Champion Mira',
      badge: 'Starlight Badge',
      trailA: [
        { speaker: 'Champion Mira', role: 'Starlit Shore Dojo', portrait: 'master', text: 'No final exams or max-out cliffs on my beach. Look back at what felt good and carry those lifts forward.' }
      ],
      dojoB: [
        { speaker: 'Champion Mira', role: 'Starlit Shore Dojo', portrait: 'badge', text: "Six islands, zero burnout, and a partner who trusts you. Welcome to the Starlight Badge — the ferry back to Grove Camp is open whenever you're ready for another voyage." },
        { speaker: 'Rival Koa', role: 'Fellow Trainer', portrait: 'rival', text: "We made it together! Zero ego, all steady pacing. Whenever you're up for another Region or Master Circuit, I'm ready for a friendly spar!" }
      ],
      optionalC: [
        { speaker: 'Champion Mira', role: 'Starlit Shore Dojo', portrait: 'master', text: 'Lantern festival on the pier! One relaxed pump session under the stars, purely for fun.' }
      ],
      rival: [
        { speaker: 'Rival Koa', role: 'Starlit Shore', portrait: 'rival', text: "Six steady islands — zero burnout. Promise we'll spar again in the next Region and Master Circuit?" }
      ],
      wildRoute: 'Starlight dances across the tidepools. Rare Glow and Water Liftlings gather here during Phase 3 festivals!'
    }
  ]
};

const PREMADE_FLAVOR = {
  'cinderforge-ppl-v1': {
    welcome: 'The ridge path is warm and steady. Push, Pull, and Legs all pace evenly — leave ego at the furnace door.',
    trailPrefix: 'Keep your breath smooth in the forge air.',
    badgeSuffix: 'Your steady rhythm tempered this ridge!',
    rival: "Good to see you on the peaks! Remember our Verdant lesson: calm sets beat burning out on day one."
  },
  'gale-coast-ul-v1': {
    welcome: 'Salt air and clear horizons! Upper and Lower sessions flow like the tide — bonus days are always optional.',
    trailPrefix: 'Ride the sea breeze with crisp form.',
    badgeSuffix: 'Smooth sailing all the way through this harbor!',
    rival: "Check out this lighthouse view! Taking a full rest day between Upper and Lower feels awesome."
  },
  'timber-trail-bw-v1': {
    welcome: 'No machines, no stress — just open trails and bodyweight control wherever you roam.',
    trailPrefix: 'Slow the lowering phase and enjoy the clearing.',
    badgeSuffix: 'You carried calm strength anywhere you went!',
    rival: "Travel weeks used to throw me off. Now I know a 3-lift camp session keeps the adventure rolling!"
  }
};

export function storyBeatKey(regionId, kind, weekIdx = 0, cycle = 0) {
  if (kind === 'welcome') return 'grove-welcome';
  return `${regionId || 'custom'}:c${cycle}:w${weekIdx}:${kind}`;
}

export function getStoryBeat(region, kind, weekIdx = 0, { cycle = 0, badgeTier = 'bronze' } = {}) {
  const safeW = Math.max(0, Math.min((region?.weeks?.length || 1) - 1, weekIdx));
  const badge = region?.badges?.[safeW] || {
    island: `${region?.regionName || 'Custom Region'} Stage ${safeW + 1}`,
    master: `Guide ${safeW + 1}`,
    name: `Stage ${safeW + 1} Badge`
  };
  const wk = region?.weeks?.[safeW];
  const isVerdant = region?.id === 'back-to-bodybuilding-v1';

  if (kind === 'welcome') {
    return VERDANT_STORY.welcome.map(line => ({ ...line }));
  }

  // Master Circuit replay prefix
  const circuitNote = cycle >= 1
    ? `Master Circuit (${badgeTier.charAt(0).toUpperCase() + badgeTier.slice(1)} tier)! `
    : '';

  if (isVerdant) {
    const data = VERDANT_STORY.weeks[safeW] || VERDANT_STORY.weeks[0];
    if (kind === 'trailA') {
      return data.trailA.map((line, i) => ({
        ...line,
        text: i === 0 ? circuitNote + line.text : line.text
      }));
    }
    if (kind === 'dojoB') {
      return data.dojoB.map((line, i) => ({
        ...line,
        text: i === 0 && cycle >= 1
          ? `Another calm voyage complete! Your ${badge.name} shines ${badgeTier} now. ` + line.text
          : line.text
      }));
    }
    if (kind === 'optionalC') {
      return (data.optionalC || [{
        speaker: badge.master,
        role: `${badge.island} Dojo`,
        portrait: 'master',
        text: 'Bonus session is purely for fun today. Zero pressure!'
      }]).map(line => ({ ...line }));
    }
    if (kind === 'rival') {
      const text = cycle >= 1
        ? `Master Circuit cycle ${cycle + 1}! Still sticking to steady pacing? Let's keep enjoying every island!`
        : data.rival[0].text;
      return [{ ...data.rival[0], text }];
    }
    if (kind === 'master-greet') {
      return [
        {
          speaker: badge.master,
          role: `${badge.island} Dojo`,
          portrait: 'master',
          text: `${circuitNote}${data.trailA[0].text}`
        },
        {
          speaker: badge.master,
          role: `${badge.island} Dojo`,
          portrait: 'badge',
          text: `Finish this week's core workouts to earn the ${badge.name}. Short sessions count equally!`
        }
      ];
    }
    if (kind === 'wild-route') {
      return [{
        speaker: 'Wild Route Sign',
        role: data.island,
        portrait: 'sign',
        text: data.wildRoute
      }];
    }
  }

  // Premade (non-Verdant) & Custom Region dynamic fallback
  const flavor = PREMADE_FLAVOR[region?.id];
  const focus = wk?.focus || 'Move with calm control';

  if (kind === 'trailA') {
    return [
      {
        speaker: badge.master,
        role: `${badge.island}`,
        portrait: 'master',
        text: `${circuitNote}${flavor ? flavor.trailPrefix + ' ' : ''}Welcome to ${badge.island}! This stage's focus: ${focus}.`
      },
      {
        speaker: 'Rival Koa',
        role: 'Fellow Trainer',
        portrait: 'rival',
        text: flavor ? flavor.rival : `Exploring ${region?.regionName || 'your custom Region'}! Keep reps crisp and enjoy the pace.`
      }
    ];
  }
  if (kind === 'dojoB') {
    return [
      {
        speaker: badge.master,
        role: `${badge.island}`,
        portrait: 'badge',
        text: `${circuitNote}You earned the ${badge.name}${cycle >= 1 ? ` (${badgeTier} tier)` : ''}! ${flavor ? flavor.badgeSuffix : 'Steady consistency always wins.'}`
      },
      {
        speaker: 'Rival Koa',
        role: 'Fellow Trainer',
        portrait: 'rival',
        text: 'Rest up before the next stage. Your partner is proud of that session!'
      }
    ];
  }
  if (kind === 'optionalC') {
    return [{
      speaker: badge.master,
      role: `${badge.island}`,
      portrait: 'master',
      text: `Bonus rally at ${badge.island}! Completely optional — come by whenever extra reps sound fun.`
    }];
  }
  if (kind === 'rival') {
    return [{
      speaker: 'Rival Koa',
      role: badge.island,
      portrait: 'rival',
      text: cycle >= 1
        ? `Master Circuit vibes on ${region?.regionName || 'this Region'}! Friendly spars only, zero ego.`
        : (flavor?.rival || `Awesome custom plan in ${region?.regionName || 'this Region'}! Remember: Short visits count equally.`)
    }];
  }
  if (kind === 'master-greet') {
    return [{
      speaker: badge.master,
      role: `${badge.island}`,
      portrait: 'master',
      text: `${circuitNote}Welcome to ${badge.island} in ${region?.regionName || 'your Region'}. Focus: ${focus}. Clear the core workouts for the ${badge.name}!`
    }];
  }
  return [{
    speaker: 'Wild Route Sign',
    role: badge.island,
    portrait: 'sign',
    text: `Wild Liftling tracks wind through ${badge.island}. Phase 3 will open encounters and befriending right here!`
  }];
}

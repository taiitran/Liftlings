const SUBSTITUTIONS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', '$': 's' };
const INVISIBLE = /[\p{Cf}\uFE00-\uFE0F]/gu;
const MARK = /\p{M}/gu;
const SEPARATOR = '[^a-z0-9]*';
const MAX_LENGTH = 240;

function wordPattern(word) {
  const letters = word.replace(/(.)\1+/g, '$1').replace(/ /g, '');
  return [...letters].map(letter => `${letter}(?:${SEPARATOR}${letter})*`).join(SEPARATOR);
}

function patterns(words) {
  return new RegExp(`(?<![a-z0-9])(?:${words.map(wordPattern).join('|')})(?![a-z0-9])`, 'g');
}

const BLOCKED = patterns([
  'nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'faggots', 'kike', 'kikes',
  'chink', 'chinks', 'spic', 'spics', 'wetback', 'wetbacks', 'gook', 'gooks',
  'tranny', 'trannies', 'sandnigger', 'beaner', 'coon', 'coons', 'raghead',
  'white power', 'heil hitler', 'kill all jews', 'kill all blacks', 'kill all gays',
  'death to muslims', 'death to jews'
]);
const MASKED = patterns([
  'fuck', 'fucks', 'fucker', 'fuckers', 'fucking', 'fucked', 'motherfucker', 'motherfuckers',
  'shit', 'shits', 'shitty', 'bullshit', 'ass', 'asses', 'asshole', 'assholes',
  'bitch', 'bitches', 'bitching', 'bastard', 'bastards', 'damn', 'dammit', 'dick', 'dicks',
  'cunt', 'cunts', 'piss', 'pissed', 'pussy', 'pussies'
]);

function foldWithOffsets(text) {
  let folded = '';
  const offsets = [];
  let offset = 0;
  for (const character of text) {
    const end = offset + character.length;
    const normal = character.normalize('NFKD').toLowerCase().replace(MARK, '');
    for (const codeUnit of normal.split('')) {
      folded += SUBSTITUTIONS[codeUnit] || codeUnit;
      offsets.push({ start: offset, end });
    }
    offset = end;
  }
  return { folded, offsets };
}

export function filterChatMessage(rawText) {
  const text = typeof rawText === 'string' ? rawText.normalize('NFC').replace(INVISIBLE, '').trim() : '';
  if (!text || text.length > MAX_LENGTH) return { ok: false, reason: 'Enter a message from 1 to 240 characters.' };
  const { folded, offsets } = foldWithOffsets(text);
  BLOCKED.lastIndex = 0;
  if (BLOCKED.test(folded)) return { ok: false, reason: 'This message contains a slur or hateful language.' };
  let clean = '';
  let last = 0;
  for (const match of folded.matchAll(MASKED)) {
    const start = offsets[match.index].start;
    const end = offsets[match.index + match[0].length - 1].end;
    clean += text.slice(last, start) + '***';
    last = end;
  }
  return { ok: true, text: clean + text.slice(last) };
}

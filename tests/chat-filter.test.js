import assert from 'node:assert/strict';
import test from 'node:test';
import { filterChatMessage } from '../src/net/chatFilter.js';
import { sanitizeFitathlonMessages } from '../src/training/fitathlon.js';

test('normalizes case, accents, invisible characters, repeated characters and leetspeak before blocking abuse', () => {
  for (const message of ['NÍ\u200bGG3R', 'n n 1 6 g g 3 r'.replace('6 ', ''), 'k.1.k.3', 'Wh1te P0w3r', 'KILL ALL JEWS']) {
    assert.equal(filterChatMessage(message).ok, false, message);
    assert.match(filterChatMessage(message).reason, /slur or hateful/);
  }
});

test('masks general profanity without changing normal gym messages or their casing', () => {
  for (const message of ['nice squat pr!', 'assist', 'class', 'Bench press class at 7', 'Sets of 3 at 75 lbs 💪']) {
    assert.deepEqual(filterChatMessage(message), { ok: true, text: message });
  }
  assert.deepEqual(filterChatMessage('Nice FÚÚCK! 5h1t, what a squat.'), { ok: true, text: 'Nice ***! ***, what a squat.' });
  assert.equal(filterChatMessage('A$SH0L3 and b1tch').text, '*** and ***');
  assert.equal(filterChatMessage('a'.repeat(241)).ok, false);
});

test('inbound chat is filtered before it can be rendered or persisted', () => {
  assert.deepEqual(sanitizeFitathlonMessages([
    { id: '1', senderId: 'trainer', text: 'D4MN great set!', system: false, at: 1000 },
    { id: '2', senderId: 'trainer', text: 'k i k e', system: false, at: 1001 }
  ]), [{ id: '1', senderId: 'trainer', text: '*** great set!', system: false, at: 1000 }]);
});

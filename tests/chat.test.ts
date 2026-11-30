import { describe, expect, it } from 'vitest';
import { CHAT_LIMIT, chatContent, normalizeChat } from '../src/net/roomWire';

describe('match chat text', () => {
  it('normalizes display text and keeps Unicode and emoji', () => {
    expect(normalizeChat('  Cafe\u0301 👩‍🔧  ')).toBe('Café 👩‍🔧');
    expect(normalizeChat('a'.repeat(CHAT_LIMIT))).toHaveLength(CHAT_LIMIT);
  });

  it('rejects non-text, blank, oversized and misleading multiline messages', () => {
    for (const input of [null, {}, '   ', 'a'.repeat(CHAT_LIMIT + 1), 'hi\nthere', 'hi\u202Ethere', 'hi\ud800']) {
      expect(normalizeChat(input)).toBeNull();
    }
  });
});

describe('message content', () => {
  it('accepts named emotes and rejects unlisted or mixed payloads', () => {
    expect(chatContent({ emote: 'gg', name: 'someone else' })).toEqual({ emote: 'gg' });
    expect(chatContent({ text: '  hello  ' })).toEqual({ text: 'hello' });
    expect(chatContent({ emote: 'niceTry' })).toEqual({ emote: 'niceTry' });
    expect(chatContent({ emote: 'constructor' })).toBeNull();
    expect(chatContent({ emote: '../anything' })).toBeNull();
    expect(chatContent({ emote: 'gg', text: 'hello' })).toBeNull();
  });
});

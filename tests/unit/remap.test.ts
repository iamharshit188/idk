import { describe, it, expect } from 'vitest';
import { remapEdits } from '../../src/engine/kinetic/remap';

describe('remapEdits', () => {
  const e = { 1: 'two' };
  it('keeps an edit on its word when words are inserted before it', () => expect(remapEdits('one two three', 'zero one two three', e)).toEqual({ 2: 'two' }));
  it('drops an edit whose word was removed', () => expect(remapEdits('one two three', 'one three', e)).toEqual({}));
  it('is a no-op when the words are unchanged (case and spacing aside)', () => expect(remapEdits('one two', 'ONE  two ', e)).toBe(e));
  it('follows deletions before the word', () => expect(remapEdits('a b c d', 'c d', { 3: 'd' })).toEqual({ 1: 'd' }));
  it('handles empty edits and empty text', () => { expect(remapEdits('a', 'b', {})).toEqual({}); expect(remapEdits('a b', '', e)).toEqual({}); });
});

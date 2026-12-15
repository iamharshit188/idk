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

describe('remapEdits: words replaced in place', () => {
  it('keeps the edit when only that word changed spelling', () => expect(remapEdits('one two three', 'one TWOO three', { 1: 'two' })).toEqual({ 1: 'two' }));
  it('keeps edits through a typo fix at either end', () => { expect(remapEdits('helo world', 'hello world', { 0: 'h' })).toEqual({ 0: 'h' }); expect(remapEdits('a b wrld', 'a b world', { 2: 'w' })).toEqual({ 2: 'w' }); });
  it('pairs a run of changed words with an equal run, in order', () => expect(remapEdits('x a b y', 'x c d y', { 1: 'a', 2: 'b' })).toEqual({ 1: 'a', 2: 'b' }));
  it('still drops edits when the changed run has a different length', () => expect(remapEdits('x a b y', 'x c y', { 1: 'a', 2: 'b' })).toEqual({}));
  it('a single word retyped is the same word', () => expect(remapEdits('loud', 'louder', { 0: 'w' })).toEqual({ 0: 'w' }));
  it('insertions elsewhere still shift edits, a replacement still keeps them', () => expect(remapEdits('one two three', 'zero one 2 three', { 1: 'two', 2: 'three' })).toEqual({ 2: 'two', 3: 'three' }));
});

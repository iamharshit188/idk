import { rng, mix } from '@/engine/core/rng';

export interface ZenQuote { text: string; by?: string }
export const ZEN_SETS = ['calm', 'resolve', 'nation', 'build', 'mixed'] as const;
export type ZenSet = (typeof ZEN_SETS)[number];
export const ZEN_LABELS: Record<ZenSet, string> = { calm: 'Calm', resolve: 'Resolve', nation: 'Nation', build: 'Build', mixed: 'Mixed' };
export const ZEN_DESC: Record<ZenSet, string> = { calm: 'slow and gentle', resolve: 'hard, direct, no excuses', nation: 'duty, sacrifice and pride in the country', build: 'dig deep, place blocks, keep going', mixed: 'all of them, shuffled' };
const q = (text: string, by?: string): ZenQuote => ({ text, by });

/** Original lines, plus a few widely quoted ones with their attribution. Kept short so each fits the garden in one go. */
const SETS: Record<Exclude<ZenSet, 'mixed'>, ZenQuote[]> = {
  calm: ['grow something', 'slow is smooth', 'bloom where you type', 'small things, tended', 'wild and gentle', 'be a garden', 'rooted and reaching', 'soft power', 'make room for spring', 'every word a seed'].map(t => q(t)),
  resolve: [
    'pain is the fee. pay it.', 'nobody is coming. get up.', 'discipline is the bridge between wish and win', 'comfort is a slow funeral', 'you are not tired. you are untrained.',
    'hard days build hard people', 'excuses build nothing. effort builds everything.', 'show up. every. single. day.', 'no one remembers who quit', 'the grind does not care how you feel',
    'weak minds ask why. strong minds ask how.', 'be the storm you were waiting for', 'sweat now or regret later', 'forge yourself or be forged by failure', 'fall seven times. stand up eight.'
  ].map(t => q(t)),
  nation: [
    q('a nation is built by those who stay late'), q('serve first. the flag will remember.'), q('do not wait for a better nation. become a better citizen.'), q('duty before comfort. country before self.'),
    q('the soil remembers every sacrifice'), q('freedom was paid for in full. honour the receipt.'), q('pride is not noise. it is work.'), q('rise before the sun. serve before the self.'),
    q('your country does not need applause. it needs effort.'), q('salute the farmer, the soldier, the teacher. then be one.'), q('the flag rises where courage does'), q('discipline is the first duty of a free people'),
    q('arise, awake, and stop not till the goal is reached', 'Swami Vivekananda'), q('give me blood and i shall give you freedom', 'Netaji Subhas Chandra Bose'), q('they may kill me, but they cannot kill my ideas', 'Bhagat Singh')
  ],
  build: [
    'mine deep. build tall.', 'one block at a time becomes a castle', 'night comes. light a torch and keep digging.', 'gather. craft. endure. repeat.', 'your base is your habits',
    'the best ore hides below the easy layers', 'place the first block. the rest follows.', 'measure twice, dig once', 'a bridge begins with a single plank', 'build what you wish existed',
    'a long tunnel is just a short one, repeated', 'start with dirt. finish with towers.'
  ].map(t => q(t))
};
const ALL = Object.values(SETS).flat();
/** the quotes of a set in a shuffled but seed-stable order (every quote once before any repeats) */
export function quotesFor(set: ZenSet, seed = 1): ZenQuote[] {
  const list = (set === 'mixed' ? ALL : SETS[set]).slice(), r = rng(mix(seed, 77));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export const zenCount = (set: ZenSet) => (set === 'mixed' ? ALL.length : SETS[set].length);

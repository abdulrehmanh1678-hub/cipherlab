import { ALPHABET, indexOf, letterAt, lettersOnly } from '../crypto/alphabet.ts';
import { LETTER_FREQUENCY, letterCounts, TRIGRAM_LOG } from './frequency.ts';
import { between, shuffle, type Random } from './random.ts';

/** Cipher letter to plain letter, as 26 characters in cipher order A to Z. */
export type Guess = string;

const englishOrder = [...ALPHABET].sort((a, b) => LETTER_FREQUENCY[indexOf(b)]! - LETTER_FREQUENCY[indexOf(a)]!);

/** First guess: the most common cipher letter stands for E, the next for T, and so on. */
export function guessByFrequency(cipher: string): Guess {
  const counts = letterCounts(cipher);
  const order = [...ALPHABET].sort((a, b) => counts[indexOf(b)]! - counts[indexOf(a)]! || a.localeCompare(b));
  return [...ALPHABET].map((letter) => englishOrder[order.indexOf(letter)]!).join('');
}

export interface Progress {
  guess: Guess;
  /** Average log10 probability per trigram. */
  score: number;
  restart: number;
  swaps: number;
  done: boolean;
}

/**
 * Hill climbing: swap two letters of the guess and keep the swap if the text reads more like
 * English. When no swap helps, shake the guess up and climb again. Yields after each climb
 * improvement so the page can show it working.
 */
export function* solveSubstitution(cipher: string, random: Random, restarts = 24): Generator<Progress, Progress> {
  const text = Array.from(lettersOnly(cipher), indexOf);
  const windows = Math.max(1, text.length - 2);
  const score = (map: number[]) => {
    let sum = 0;
    for (let i = 2; i < text.length; i++) {
      sum += TRIGRAM_LOG[(map[text[i - 2]!]! * 26 + map[text[i - 1]!]!) * 26 + map[text[i]!]!]!;
    }
    return sum / windows;
  };
  const report = (map: number[], value: number, restart: number, done: boolean): Progress => ({
    guess: map.map(letterAt).join(''),
    score: value,
    restart,
    swaps,
    done,
  });

  let swaps = 0;
  let best = Array.from(guessByFrequency(cipher), indexOf);
  let bestScore = score(best);
  yield report(best, bestScore, 0, false);

  for (let restart = 0; restart < restarts; restart++) {
    // Alternate between shaking up the best guess and starting from scratch.
    let map = restart === 0 ? [...best] : restart % 3 === 0 ? shuffle(random, best) : shake(best, random);
    let current = score(map);
    for (let improved = true; improved; ) {
      improved = false;
      for (let a = 0; a < 25; a++) {
        for (let b = a + 1; b < 26; b++) {
          const trial = [...map];
          [trial[a], trial[b]] = [trial[b]!, trial[a]!];
          const value = score(trial);
          swaps++;
          if (value > current + 1e-12) {
            map = trial;
            current = value;
            improved = true;
          }
        }
      }
      if (current > bestScore) {
        best = map;
        bestScore = current;
        yield report(best, bestScore, restart, false);
      }
    }
  }
  const final = report(best, bestScore, restarts, true);
  yield final;
  return final;
}

function shake(map: number[], random: Random): number[] {
  const out = [...map];
  for (let i = 0; i < 8; i++) {
    const [a, b] = [between(random, 0, 25), between(random, 0, 25)];
    [out[a], out[b]] = [out[b]!, out[a]!];
  }
  return out;
}

/** Applies a partial guess. Unknown cipher letters, marked '.', stay as dots. */
export function applyGuess(cipher: string, guess: Guess): string {
  return cipher.toUpperCase().replace(/[A-Z]/g, (letter) => guess[indexOf(letter)]!);
}

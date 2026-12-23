import { bytes, fromText, toPrintable } from '../crypto/bytes.ts';

export interface CribHit {
  offset: number;
  text: string;
  /** True when every byte is a letter, a space or common punctuation. */
  plausible: boolean;
}

/**
 * Two messages XORed with the same pad: C1 xor C2 = P1 xor P2, so the pad is gone.
 * Sliding a guessed word along that result reveals the other message wherever the guess is right.
 */
export function cribDrag(mixed: Uint8Array, crib: string): CribHit[] {
  const word = fromText(crib);
  if (!word.length) return [];
  return Array.from({ length: Math.max(0, mixed.length - word.length + 1) }, (_, offset) => {
    const guess = bytes(word.map((b, i) => b ^ mixed[offset + i]!));
    const text = toPrintable(guess);
    return { offset, text, plausible: guess.every((b) => /[A-Za-z ,.'!?-]/.test(String.fromCharCode(b))) };
  });
}

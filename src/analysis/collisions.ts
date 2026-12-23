import { fromText, toHex } from '../crypto/bytes.ts';
import { sha256 } from '../crypto/sha256.ts';

export interface Collision {
  first: string;
  second: string;
  hash: string;
  tries: number;
}

/** First `bits` bits of SHA-256, as hex. `bits` must be a multiple of 4. */
export const shortHash = (text: string, bits: number): string => toHex(sha256(fromText(text))).slice(0, bits / 4);

/** Hashes numbered messages until two share the same shortened hash. */
export function findCollision(bits: number, prefix: string, limit = 2 ** 20): Collision | null {
  const seen = new Map<string, string>();
  for (let i = 1; i <= limit; i++) {
    const message = `${prefix}${i}`;
    const hash = shortHash(message, bits);
    const earlier = seen.get(hash);
    if (earlier !== undefined) return { first: earlier, second: message, hash, tries: i };
    seen.set(hash, message);
  }
  return null;
}

/** Average number of messages before the first match: about 1.25 times the square root of the hash count. */
export const expectedTries = (bits: number): number => Math.round(Math.sqrt((Math.PI / 2) * 2 ** bits));

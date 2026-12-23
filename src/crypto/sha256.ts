/** SHA-256 (FIPS 180-4) and HMAC (RFC 2104), with every round recorded. For learning only. */
import { bytes, concat, fromHex, type Bytes } from './bytes.ts';
import { integerRoot, primesUpTo } from './numbers.ts';

const PRIMES = primesUpTo(311);

/** First 32 bits of the fractional part of the square or cube root of a prime. */
function rootFraction(prime: number, degree: 2 | 3): number {
  // floor(root * 2^32) = floor(root of (prime * 2^(32 * degree))), done in exact integers.
  return Number(integerRoot(BigInt(prime) << BigInt(32 * degree), degree) & 0xffffffffn);
}

/** Initial hash value: square roots of the first 8 primes. */
export const H0: readonly number[] = PRIMES.slice(0, 8).map((p) => rootFraction(p, 2));
/** Round constants: cube roots of the first 64 primes. */
export const K: readonly number[] = PRIMES.slice(0, 64).map((p) => rootFraction(p, 3));

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export interface Sha256Trace {
  digest: Bytes;
  /** The message after padding, always a multiple of 64 bytes. */
  padded: Bytes;
  /** For the first block: working variables a to h before round 1 and after each of the 64 rounds. */
  rounds: number[][];
  /** For the first block: the 64 message schedule words. */
  schedule: number[];
}

/** Appends a 1 bit, zeros, and the message length in bits as a 64-bit number. */
export function sha256Pad(message: Uint8Array): Bytes {
  const zeros = (119 - (message.length % 64)) % 64;
  const length = (BigInt(message.length) * 8n).toString(16).padStart(16, '0');
  return concat(message, bytes([0x80]), new Uint8Array(zeros), fromHex(length));
}

function compress(hash: number[], block: Uint8Array, rounds?: number[][]): { hash: number[]; w: number[] } {
  const w: number[] = [];
  for (let i = 0; i < 16; i++) {
    w.push(((block[4 * i]! << 24) | (block[4 * i + 1]! << 16) | (block[4 * i + 2]! << 8) | block[4 * i + 3]!) >>> 0);
  }
  for (let i = 16; i < 64; i++) {
    const [x, y] = [w[i - 15]!, w[i - 2]!];
    const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
    const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
    w.push((w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0);
  }
  let [a, b, c, d, e, f, g, h] = hash as [number, number, number, number, number, number, number, number];
  rounds?.push([a, b, c, d, e, f, g, h]);
  for (let i = 0; i < 64; i++) {
    const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    const choose = (e & f) ^ (~e & g);
    const t1 = (h + S1 + choose + K[i]! + w[i]!) >>> 0;
    const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + majority) >>> 0;
    [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0];
    rounds?.push([a, b, c, d, e, f, g, h]);
  }
  return { hash: [a, b, c, d, e, f, g, h].map((v, i) => (v + hash[i]!) >>> 0), w };
}

const wordsToBytes = (words: number[]): Bytes =>
  bytes(words.flatMap((w) => [w >>> 24, (w >>> 16) & 255, (w >>> 8) & 255, w & 255]));

export function sha256(message: Uint8Array): Bytes {
  const padded = sha256Pad(message);
  let hash = [...H0];
  for (let i = 0; i < padded.length; i += 64) hash = compress(hash, padded.subarray(i, i + 64)).hash;
  return wordsToBytes(hash);
}

export function traceSha256(message: Uint8Array): Sha256Trace {
  const padded = sha256Pad(message);
  const rounds: number[][] = [];
  const { w } = compress([...H0], padded.subarray(0, 64), rounds);
  return { digest: sha256(message), padded, rounds, schedule: w };
}

/** HMAC-SHA256: hashes twice with two versions of the key, so the hash can't be extended. */
export function hmacSha256(key: Uint8Array, message: Uint8Array): { inner: Bytes; tag: Bytes } {
  const block = new Uint8Array(64);
  block.set(key.length > 64 ? sha256(key) : key);
  const inner = sha256(concat(block.map((b) => b ^ 0x36), message));
  return { inner, tag: sha256(concat(block.map((b) => b ^ 0x5c), inner)) };
}

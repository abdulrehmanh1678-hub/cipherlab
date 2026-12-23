/** Textbook RSA with small numbers. No padding, tiny keys: for learning only. */
import { extendedGcd, gcd, isPrime, modPow, modulo, smallestFactor, type EuclidRow } from './numbers.ts';

export interface RsaKey {
  p: bigint;
  q: bigint;
  n: bigint;
  phi: bigint;
  e: bigint;
  d: bigint;
  euclid: EuclidRow[];
}

export function makeKey(p: bigint, q: bigint, e: bigint): RsaKey {
  if (!isPrime(p)) throw new Error(`p must be prime. ${p} is not.`);
  if (!isPrime(q)) throw new Error(`q must be prime. ${q} is not.`);
  if (p === q) throw new Error('p and q must be different, or n is a square and easy to factor.');
  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  if (e <= 1n || e >= phi) throw new Error(`e must be between 2 and ${phi - 1n}.`);
  if (gcd(e, phi) !== 1n) throw new Error(`e = ${e} shares the factor ${gcd(e, phi)} with φ(n) = ${phi}. Pick another e.`);
  const { x, rows } = extendedGcd(e, phi);
  return { p, q, n, phi, e, d: modulo(x, phi), euclid: rows };
}

/** The first few valid public exponents for a given φ(n). */
export function validExponents(phi: bigint, count: number): bigint[] {
  const found: bigint[] = [];
  for (let e = 3n; e < phi && found.length < count; e += 2n) if (gcd(e, phi) === 1n) found.push(e);
  return found;
}

function check(value: bigint, n: bigint): void {
  if (value < 0n || value >= n) throw new Error(`RSA works on numbers from 0 to n - 1, here 0 to ${n - 1n}.`);
}

export function rsaPublic(value: bigint, key: Pick<RsaKey, 'e' | 'n'>): bigint {
  check(value, key.n);
  return modPow(value, key.e, key.n);
}

export function rsaPrivate(value: bigint, key: Pick<RsaKey, 'd' | 'n'>): bigint {
  check(value, key.n);
  return modPow(value, key.d, key.n);
}

/** What an attacker does with a small n: factor it, then rebuild the private key. */
export function crackKey(n: bigint, e: bigint): RsaKey & { divisions: bigint } {
  const p = smallestFactor(n);
  if (p === n) throw new Error(`${n} is prime, so it isn't an RSA modulus.`);
  return { ...makeKey(p, n / p, e), divisions: p === 2n ? 1n : (p - 1n) / 2n + 1n };
}

/** Diffie-Hellman key exchange with small numbers. For learning only. */
import { isPrime, modPow, orderMod } from './numbers.ts';

export interface Exchange {
  publicA: bigint;
  publicB: bigint;
  secretA: bigint;
  secretB: bigint;
}

export function checkGroup(p: bigint, g: bigint): { order: bigint; generator: boolean } {
  if (!isPrime(p) || p < 5n) throw new Error(`p must be a prime of 5 or more. ${p} is not.`);
  if (g < 2n || g > p - 2n) throw new Error(`g must be between 2 and ${p - 2n}.`);
  const order = orderMod(g, p);
  return { order, generator: order === p - 1n };
}

export function exchange(p: bigint, g: bigint, a: bigint, b: bigint): Exchange {
  checkGroup(p, g);
  for (const secret of [a, b]) {
    if (secret < 1n || secret > p - 2n) throw new Error(`Secrets must be between 1 and ${p - 2n}.`);
  }
  const publicA = modPow(g, a, p);
  const publicB = modPow(g, b, p);
  return { publicA, publicB, secretA: modPow(publicB, a, p), secretB: modPow(publicA, b, p) };
}

/** Tries x = 1, 2, 3 ... until g^x mod p matches. This is the problem Eve has to solve. */
export function discreteLog(target: bigint, g: bigint, p: bigint): { x: bigint; tries: number } | null {
  let value = 1n;
  for (let x = 1n; x < p; x++) {
    value = (value * g) % p;
    if (value === target) return { x, tries: Number(x) };
  }
  return null;
}

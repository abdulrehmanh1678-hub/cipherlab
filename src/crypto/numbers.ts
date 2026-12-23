/** Number theory for RSA and Diffie-Hellman, with the working kept for display. */

export function modulo(a: bigint, n: bigint): bigint {
  return ((a % n) + n) % n;
}

export function primesUpTo(limit: number): number[] {
  const composite = new Uint8Array(limit + 1);
  const primes: number[] = [];
  for (let n = 2; n <= limit; n++) {
    if (composite[n]) continue;
    primes.push(n);
    for (let multiple = n * n; multiple <= limit; multiple += n) composite[multiple] = 1;
  }
  return primes;
}

/** Largest integer whose `degree`th power is at most n. */
export function integerRoot(n: bigint, degree: number): bigint {
  const power = BigInt(degree);
  let low = 0n;
  let high = 1n;
  while (high ** power <= n) high *= 2n;
  while (high - low > 1n) {
    const middle = (low + high) / 2n;
    if (middle ** power <= n) low = middle;
    else high = middle;
  }
  return low;
}

/** Trial division. Exact, and fast enough for the small numbers used here. */
export function smallestFactor(n: bigint): bigint {
  if (n < 2n) throw new Error('Only whole numbers from 2 up have a smallest factor.');
  if (n % 2n === 0n) return 2n;
  for (let f = 3n; f * f <= n; f += 2n) if (n % f === 0n) return f;
  return n;
}

export const isPrime = (n: bigint): boolean => n > 1n && smallestFactor(n) === n;

export interface EuclidRow {
  a: bigint;
  b: bigint;
  quotient: bigint;
  remainder: bigint;
  /** Coefficients with a0 * x + b0 * y = remainder, where a0 and b0 are the starting numbers. */
  x: bigint;
  y: bigint;
}

export interface EuclidResult {
  gcd: bigint;
  x: bigint;
  y: bigint;
  rows: EuclidRow[];
}

/** Extended Euclid: finds x and y with a*x + b*y = gcd(a, b). */
export function extendedGcd(a: bigint, b: bigint): EuclidResult {
  let [r0, r1, x0, x1, y0, y1] = [a, b, 1n, 0n, 0n, 1n];
  const rows: EuclidRow[] = [];
  while (r1 !== 0n) {
    const quotient = r0 / r1;
    const row = { a: r0, b: r1, quotient, remainder: r0 % r1, x: x0 - quotient * x1, y: y0 - quotient * y1 };
    rows.push(row);
    [r0, r1, x0, x1, y0, y1] = [r1, row.remainder, x1, row.x, y1, row.y];
  }
  return { gcd: r0, x: x0, y: y0, rows };
}

export const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

/** The number that multiplies with a to give 1 mod n. */
export function modInverse(a: bigint, n: bigint): bigint {
  const result = extendedGcd(modulo(a, n), n);
  if (result.gcd !== 1n) throw new Error(`${a} has no inverse mod ${n}, because they share the factor ${result.gcd}.`);
  return modulo(result.x, n);
}

export interface PowerStep {
  bit: 0 | 1;
  squared: bigint;
  /** After the optional multiply. Equal to `squared` when the bit is 0. */
  result: bigint;
}

/** Square and multiply, reading the exponent's bits from the left. */
export function modPowSteps(base: bigint, exponent: bigint, n: bigint): { result: bigint; steps: PowerStep[] } {
  if (n < 1n) throw new Error('The modulus must be at least 1.');
  if (exponent < 0n) throw new Error('The exponent cannot be negative.');
  const b = modulo(base, n);
  let result = 1n % n;
  const steps: PowerStep[] = [];
  for (const digit of exponent.toString(2)) {
    const squared = (result * result) % n;
    result = digit === '1' ? (squared * b) % n : squared;
    steps.push({ bit: digit === '1' ? 1 : 0, squared, result });
  }
  return { result, steps };
}

export const modPow = (base: bigint, exponent: bigint, n: bigint): bigint => modPowSteps(base, exponent, n).result;

/** Order of g in the multiplicative group mod a prime p: how many powers before it repeats. */
export function orderMod(g: bigint, p: bigint): bigint {
  if (modulo(g, p) === 0n) return 0n;
  let order = p - 1n;
  let rest = p - 1n;
  while (rest > 1n) {
    const factor = smallestFactor(rest);
    while (rest % factor === 0n) rest /= factor;
    while (order % factor === 0n && modPow(g, order / factor, p) === 1n) order /= factor;
  }
  return order;
}

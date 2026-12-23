import { constants, createDiffieHellman, getDiffieHellman, generateKeyPairSync, publicEncrypt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { checkGroup, discreteLog, exchange } from '../src/crypto/diffieHellman.ts';
import {
  extendedGcd,
  gcd,
  integerRoot,
  isPrime,
  modInverse,
  modPow,
  modPowSteps,
  modulo,
  orderMod,
  primesUpTo,
  smallestFactor,
} from '../src/crypto/numbers.ts';
import { crackKey, makeKey, rsaPrivate, rsaPublic, validExponents } from '../src/crypto/rsa.ts';

const big = (buffer: Buffer) => BigInt('0x' + buffer.toString('hex'));

describe('number theory', () => {
  it('lists and tests primes', () => {
    expect(primesUpTo(30)).toEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
    const primes = new Set(primesUpTo(500));
    for (let n = 0; n <= 500; n++) expect(isPrime(BigInt(n))).toBe(primes.has(n));
    expect(smallestFactor(3233n)).toBe(53n);
    expect(() => smallestFactor(1n)).toThrow(/from 2 up/);
  });

  it('takes exact integer roots', () => {
    expect(integerRoot(26n, 3)).toBe(2n);
    expect(integerRoot(27n, 3)).toBe(3n);
    expect(integerRoot(0n, 2)).toBe(0n);
  });

  it('runs extended Euclid with coefficients that hold on every row', () => {
    const { gcd: g, x, y, rows } = extendedGcd(240n, 46n);
    expect([g, x, y]).toEqual([2n, -9n, 47n]);
    for (const row of rows) {
      expect(row.a).toBe(row.b * row.quotient + row.remainder);
      expect(240n * row.x + 46n * row.y).toBe(row.remainder);
    }
  });

  it('inverts exactly the numbers coprime to n', () => {
    for (let a = 1n; a < 60n; a++) {
      if (gcd(a, 60n) === 1n) expect(modulo(a * modInverse(a, 60n), 60n)).toBe(1n);
      else expect(() => modInverse(a, 60n)).toThrow(/no inverse/);
    }
    expect(modInverse(-1n, 7n)).toBe(6n);
  });

  it('matches plain exponentiation', () => {
    for (let b = 0n; b < 12n; b++) for (let e = 0n; e < 12n; e++) expect(modPow(b, e, 97n)).toBe(b ** e % 97n);
    expect(modPow(5n, 0n, 1n)).toBe(0n);
    expect(() => modPow(2n, -1n, 7n)).toThrow(/negative/);
    expect(() => modPow(2n, 1n, 0n)).toThrow(/modulus/);
  });

  it('records one step per exponent bit', () => {
    const { result, steps } = modPowSteps(7n, 13n, 101n);
    expect(steps.map((s) => s.bit)).toEqual([1, 1, 0, 1]);
    expect(result).toBe(7n ** 13n % 101n);
  });

  it('finds the order of an element', () => {
    for (let g = 1n; g < 23n; g++) {
      let order = 1n;
      while (modPow(g, order, 23n) !== 1n) order++;
      expect(orderMod(g, 23n)).toBe(order);
    }
    expect(orderMod(23n, 23n)).toBe(0n);
  });
});

describe('RSA', () => {
  const key = makeKey(61n, 53n, 17n);

  it('matches the textbook example with p = 61, q = 53, e = 17', () => {
    expect([key.n, key.phi, key.d]).toEqual([3233n, 3120n, 2753n]);
    expect(rsaPublic(65n, key)).toBe(2790n);
    expect(rsaPrivate(2790n, key)).toBe(65n);
  });

  it('works for every message, including ones that share a factor with n', () => {
    const small = makeKey(5n, 11n, 3n);
    for (let m = 0n; m < small.n; m++) {
      expect(rsaPrivate(rsaPublic(m, small), small)).toBe(m);
      expect(rsaPublic(rsaPrivate(m, small), small)).toBe(m);
    }
  });

  it('agrees with OpenSSL on a real 2048-bit key', () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = publicKey.export({ format: 'jwk' });
    const [n, e] = [jwk.n!, jwk.e!].map((part) => big(Buffer.from(part, 'base64url'))) as [bigint, bigint];
    const block = Buffer.alloc(256);
    block.write('cipherlab', 100);
    const expected = publicEncrypt({ key: publicKey, padding: constants.RSA_NO_PADDING }, block);
    expect(rsaPublic(big(block), { n, e })).toBe(big(expected));
  });

  it('explains bad parameters', () => {
    expect(() => makeKey(60n, 53n, 17n)).toThrow(/p must be prime/);
    expect(() => makeKey(61n, 51n, 17n)).toThrow(/q must be prime/);
    expect(() => makeKey(61n, 61n, 17n)).toThrow(/different/);
    expect(() => makeKey(61n, 53n, 15n)).toThrow(/shares the factor 15/);
    expect(() => makeKey(61n, 53n, 5000n)).toThrow(/between/);
    expect(() => rsaPublic(3233n, key)).toThrow(/0 to 3232/);
    expect(() => rsaPrivate(-1n, key)).toThrow(/0 to 3232/);
  });

  it('suggests exponents that work', () => {
    expect(validExponents(3120n, 4)).toEqual([7n, 11n, 17n, 19n]);
  });

  it('is cracked by factoring a small n', () => {
    const cracked = crackKey(3233n, 17n);
    expect(cracked.d).toBe(2753n);
    expect(cracked.divisions).toBe(27n);
    expect(crackKey(2n * 7n, 5n).divisions).toBe(1n);
    expect(() => crackKey(97n, 5n)).toThrow(/is prime/);
  });
});

describe('Diffie-Hellman', () => {
  it('matches the textbook example with p = 23, g = 5', () => {
    expect(exchange(23n, 5n, 4n, 3n)).toEqual({ publicA: 4n, publicB: 10n, secretA: 18n, secretB: 18n });
  });

  it('gives both sides the same secret for every pair', () => {
    for (let a = 1n; a <= 21n; a++) {
      for (let b = 1n; b <= 21n; b++) {
        const { secretA, secretB } = exchange(23n, 5n, a, b);
        expect(secretA).toBe(secretB);
      }
    }
  });

  it('agrees with OpenSSL on the 2048-bit RFC 3526 group 14', () => {
    const [alice, bob] = [getDiffieHellman('modp14'), getDiffieHellman('modp14')];
    alice.generateKeys();
    bob.generateKeys();
    const p = big(alice.getPrime());
    const a = big(alice.getPrivateKey());
    expect(modPow(big(alice.getGenerator()), a, p)).toBe(big(alice.getPublicKey()));
    expect(modPow(big(bob.getPublicKey()), a, p)).toBe(big(alice.computeSecret(bob.getPublicKey())));
  });

  it('agrees with OpenSSL on a small group of its own', () => {
    const dh = createDiffieHellman(Buffer.from('17', 'hex'), Buffer.from('05', 'hex'));
    expect(big(dh.getPrime())).toBe(23n);
    expect(checkGroup(23n, 5n)).toEqual({ order: 22n, generator: true });
    expect(checkGroup(23n, 2n)).toEqual({ order: 11n, generator: false });
  });

  it('finds the discrete log by trying every power', () => {
    expect(discreteLog(10n, 5n, 23n)).toEqual({ x: 3n, tries: 3 });
    expect(discreteLog(5n, 2n, 23n)).toBeNull();
  });

  it('explains bad parameters', () => {
    expect(() => checkGroup(24n, 5n)).toThrow(/prime/);
    expect(() => checkGroup(23n, 22n)).toThrow(/between 2 and 21/);
    expect(() => exchange(23n, 5n, 0n, 3n)).toThrow(/Secrets/);
  });
});

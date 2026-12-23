/** Random exam-style questions. Each one is worked out with the same code the labs use. */
import { between, pick, seeded, shuffle, type Random } from '../analysis/random.ts';
import { gmul, SBOX, xtime } from '../crypto/aes.ts';
import { indexOf, letterAt, mod } from '../crypto/alphabet.ts';
import { hexByte, toBits } from '../crypto/bytes.ts';
import { caesarEncrypt } from '../crypto/caesar.ts';
import { exchange } from '../crypto/diffieHellman.ts';
import { extendedGcd, gcd, modInverse, modPowSteps, primesUpTo } from '../crypto/numbers.ts';
import { playfairEncrypt, playfairSquare } from '../crypto/playfair.ts';
import { makeKey, validExponents } from '../crypto/rsa.ts';
import { columnarEncrypt, columnOrder, railFenceEncrypt, railPattern } from '../crypto/transposition.ts';
import { vigenereEncrypt } from '../crypto/vigenere.ts';

export type Topic = 'classical' | 'symmetric' | 'publicKey' | 'hashing';
export const TOPICS: readonly { id: Topic; label: string }[] = [
  { id: 'classical', label: 'Classical ciphers' },
  { id: 'symmetric', label: 'AES, modes and XOR' },
  { id: 'publicKey', label: 'RSA and Diffie-Hellman' },
  { id: 'hashing', label: 'Hashing' },
];

export interface Question {
  kind: string;
  topic: Topic;
  prompt: string;
  /** Shown in a monospaced block under the prompt. */
  given?: string;
  /** Present on multiple-choice questions. The answer is one of these, word for word. */
  choices?: string[];
  answer: string;
  /** What the answer box expects, for example "a number". */
  hint: string;
  steps: string[];
}

type Maker = (random: Random) => Omit<Question, 'kind' | 'topic'>;

const WORDS = ['ATTACK', 'BRIDGE', 'CASTLE', 'HARBOR', 'LETTER', 'MARKET', 'ORANGE', 'PLANET', 'SECRET', 'SIGNAL', 'WINTER', 'YELLOW'];
const KEYS = ['KEY', 'LEMON', 'CODE', 'RIVER', 'STONE', 'CLOUD'];
const PHRASES = ['MEETATNOON', 'SENDTHEBOATS', 'WAITFORDAWN', 'HOLDTHEGATE', 'TRUSTNOONE', 'MOVEATNIGHT'];

const subscripts = (word: string) => [...word].map((l) => `${l}=${indexOf(l)}`).join(' ');

const choices = (random: Random, answer: string, others: string[]) => ({ answer, choices: shuffle(random, [answer, ...others]) });

function powerSteps(base: bigint, exponent: bigint, n: bigint): string[] {
  const lines = [`Write the exponent in binary: ${exponent} = ${exponent.toString(2)}. Read it from the left. Square each time, and also multiply by ${base} when the bit is 1.`];
  let before = 1n;
  for (const { bit, squared, result } of modPowSteps(base, exponent, n).steps) {
    lines.push(
      bit
        ? `Bit 1: ${before}² = ${squared}, then ${squared} × ${base} = ${result} (mod ${n})`
        : `Bit 0: ${before}² = ${result} (mod ${n})`,
    );
    before = result;
  }
  return lines;
}

function euclidSteps(a: bigint, n: bigint): string[] {
  const { rows, x } = extendedGcd(a, n);
  return [
    // The first row only swaps the two numbers when a is smaller than n.
    ...rows.filter((r) => r.quotient).map((r) => `${r.a} = ${r.quotient} × ${r.b} + ${r.remainder}`),
    `Working back up gives ${a} × (${x}) + ${n} × (${(1n - a * x) / n}) = 1.`,
    x < 0n ? `${x} is negative, so add ${n}: ${x + n}.` : `So the inverse is ${x}.`,
  ];
}

const makers: { kind: string; topic: Topic; make: Maker }[] = [
  {
    kind: 'Caesar encryption',
    topic: 'classical',
    make: (random) => {
      const [word, shift] = [pick(random, WORDS), between(random, 3, 23)];
      const answer = caesarEncrypt(word, shift);
      return {
        prompt: `Encrypt ${word} with a Caesar shift of ${shift}.`,
        answer,
        hint: 'letters',
        steps: [
          `Number the letters from A = 0: ${subscripts(word)}.`,
          `Add ${shift} to each and take the remainder mod 26.`,
          [...word].map((l) => `${l}: ${indexOf(l)} + ${shift} = ${mod(indexOf(l) + shift, 26)} → ${letterAt(indexOf(l) + shift)}`).join(', '),
        ],
      };
    },
  },
  {
    kind: 'Caesar key from one letter',
    topic: 'classical',
    make: (random) => {
      const shift = between(random, 2, 24);
      const top = letterAt(4 + shift);
      return {
        prompt: `The most common letter in a long Caesar ciphertext is ${top}. If it stands for E, what is the shift?`,
        answer: String(shift),
        hint: 'a number from 0 to 25',
        steps: [`E is letter 4 and ${top} is letter ${indexOf(top)}.`, `Shift = (${indexOf(top)} - 4) mod 26 = ${shift}.`],
      };
    },
  },
  {
    kind: 'Vigenère encryption',
    topic: 'classical',
    make: (random) => {
      const [word, key] = [pick(random, WORDS), pick(random, KEYS)];
      const answer = vigenereEncrypt(word, key);
      return {
        prompt: `Encrypt ${word} using Vigenère with the key ${key}.`,
        answer,
        hint: 'letters',
        steps: [
          `Repeat the key under the message: ${[...word].map((_, i) => key[i % key.length]).join('')}.`,
          `Add each pair of letters mod 26: ${[...word].map((l, i) => `${l}+${key[i % key.length]} → ${answer[i]}`).join(', ')}.`,
        ],
      };
    },
  },
  {
    kind: 'Playfair pair',
    topic: 'classical',
    make: (random) => {
      const key = pick(random, ['MONARCHY', 'HARVEST', 'KEYWORD', 'PLAYFAIR']);
      const square = playfairSquare(key);
      let pair = '';
      while (pair.length < 2) {
        const letter = pick(random, [...square]);
        if (letter !== pair) pair += letter;
      }
      const result = playfairEncrypt(pair, key)[0]!;
      const why = {
        row: 'Both letters are in the same row, so each becomes the letter to its right, wrapping around.',
        column: 'Both letters are in the same column, so each becomes the letter below it, wrapping around.',
        rectangle: 'The letters are in different rows and columns, so each keeps its own row and takes the other letter\'s column.',
      }[result.rule];
      return {
        prompt: `In a Playfair cipher with the keyword ${key} (I and J share a cell), what does the pair ${pair} encrypt to?`,
        answer: result.output,
        hint: 'two letters',
        steps: [`Write the keyword without repeats, then the rest of the alphabet: ${square.match(/.{5}/g)!.join(' / ')}.`, why, `${pair} → ${result.output}.`],
      };
    },
  },
  {
    kind: 'Rail fence',
    topic: 'classical',
    make: (random) => {
      const [phrase, rails] = [pick(random, PHRASES), between(random, 2, 4)];
      const pattern = railPattern(phrase.length, rails);
      return {
        prompt: `Encrypt ${phrase} with a rail fence of ${rails} rails.`,
        answer: railFenceEncrypt(phrase, rails),
        hint: 'letters',
        steps: [
          'Write the message in a zigzag, going down and up across the rails.',
          ...Array.from({ length: rails }, (_, r) => `Rail ${r + 1}: ${[...phrase].filter((_, i) => pattern[i] === r).join('')}`),
          'Read the rails from top to bottom.',
        ],
      };
    },
  },
  {
    kind: 'Columnar transposition',
    topic: 'classical',
    make: (random) => {
      const [phrase, key] = [pick(random, PHRASES), pick(random, KEYS)];
      const rows = phrase.match(new RegExp(`.{1,${key.length}}`, 'g'))!;
      return {
        prompt: `Encrypt ${phrase} with columnar transposition and the key ${key}. Leave the last row short.`,
        answer: columnarEncrypt(phrase, key),
        hint: 'letters',
        steps: [
          `Write the message in rows of ${key.length}: ${rows.join(' / ')}.`,
          `Read the columns in alphabetical order of the key: ${columnOrder(key).map((c) => key[c]).join(', ')}.`,
          columnOrder(key).map((c) => `${key[c]}: ${rows.map((r) => r[c] ?? '').join('')}`).join(', '),
        ],
      };
    },
  },
  {
    kind: 'Size of a key space',
    topic: 'classical',
    make: (random) => {
      const length = between(random, 2, 4);
      return {
        prompt: `How many different Vigenère keys of exactly ${length} letters are there?`,
        answer: String(26 ** length),
        hint: 'a number',
        steps: [`Each of the ${length} letters can be any of 26.`, `26^${length} = ${(26 ** length).toLocaleString('en')}. A computer tries that many almost at once.`],
      };
    },
  },
  {
    kind: 'XOR',
    topic: 'symmetric',
    make: (random) => {
      const [a, b] = [between(random, 16, 255), between(random, 16, 255)];
      return {
        prompt: `What is 0x${hexByte(a)} XOR 0x${hexByte(b)}?`,
        answer: hexByte(a ^ b),
        hint: 'two hex digits',
        steps: [`${hexByte(a)} = ${toBits(a)}`, `${hexByte(b)} = ${toBits(b)}`, `A bit is 1 where the two differ: ${toBits(a ^ b)} = ${hexByte(a ^ b)}.`],
      };
    },
  },
  {
    kind: 'One-time pad reuse',
    topic: 'symmetric',
    make: (random) => {
      const [p1, p2, k] = [between(random, 65, 90), between(random, 65, 90), between(random, 1, 255)];
      const [c1, c2] = [p1 ^ k, p2 ^ k];
      return {
        prompt: `Two bytes were encrypted with the same pad byte, giving 0x${hexByte(c1)} and 0x${hexByte(c2)}. The first plaintext byte was 0x${hexByte(p1)} (the letter ${String.fromCharCode(p1)}). What was the second letter?`,
        answer: String.fromCharCode(p2),
        hint: 'one letter',
        steps: [
          `The pad cancels: c1 XOR c2 = p1 XOR p2 = 0x${hexByte(c1 ^ c2)}.`,
          `p2 = 0x${hexByte(c1 ^ c2)} XOR 0x${hexByte(p1)} = 0x${hexByte(p2)}, which is the letter ${String.fromCharCode(p2)}.`,
        ],
      };
    },
  },
  {
    kind: 'ShiftRows',
    topic: 'symmetric',
    make: (random) => {
      const row = between(random, 1, 3);
      const cells = Array.from({ length: 4 }, () => hexByte(between(random, 0, 255)));
      const moved = [...cells.slice(row), ...cells.slice(0, row)];
      return {
        prompt: `Row ${row} of an AES state (counting from row 0) holds these bytes. What does it hold after ShiftRows?`,
        given: cells.join(' '),
        answer: moved.join(' '),
        hint: 'four bytes in hex',
        steps: [`ShiftRows moves row r to the left by r places, so row ${row} moves by ${row}.`, `${cells.join(' ')} → ${moved.join(' ')}`],
      };
    },
  },
  {
    kind: 'Multiplying in GF(2^8)',
    topic: 'symmetric',
    make: (random) => {
      const [value, by] = [between(random, 16, 255), pick(random, [2, 3])];
      const doubled = xtime(value);
      const steps = [
        `${hexByte(value)} = ${toBits(value)}. Shift left by one: ${toBits((value << 1) & 0x1ff, 9)}.`,
        value & 0x80 ? `The top bit was 1, so XOR with 1b: ${hexByte(doubled)}.` : `The top bit was 0, so there is nothing to reduce: ${hexByte(doubled)}.`,
      ];
      if (by === 3) steps.push(`Times 3 is times 2 plus times 1: ${hexByte(doubled)} XOR ${hexByte(value)} = ${hexByte(gmul(value, 3))}.`);
      return { prompt: `In AES MixColumns, what is ${by} × 0x${hexByte(value)} in GF(2^8)?`, answer: hexByte(gmul(value, by)), hint: 'two hex digits', steps };
    },
  },
  {
    kind: 'Damage from one bit',
    topic: 'symmetric',
    make: (random) => {
      const block = between(random, 2, 5);
      const mode = pick(random, ['ECB', 'CBC', 'CTR'] as const);
      const all = {
        ECB: `All of block ${block} is scrambled and nothing else changes`,
        CBC: `Block ${block} is scrambled and one bit flips in block ${block + 1}`,
        CTR: `Only one bit flips in block ${block}`,
        rest: `Every block from ${block} onward is scrambled`,
      };
      const why = {
        ECB: 'ECB decrypts each block on its own, so the damage stays in that block. The block cipher spreads the one bit over the whole block.',
        CBC: `P${block} = D(C${block}) XOR C${block - 1}, so block ${block} is scrambled. P${block + 1} = D(C${block + 1}) XOR C${block}, so the same bit flips there. After that the chain is clean again.`,
        CTR: 'CTR turns the cipher into a keystream: P = C XOR keystream. The keystream does not depend on the ciphertext, so one flipped bit stays one flipped bit.',
      }[mode];
      return {
        prompt: `One bit of ciphertext block ${block} is flipped on the way, and the message is six blocks long or more. In ${mode} mode, what happens to the decrypted text?`,
        ...choices(random, all[mode], Object.entries(all).filter(([k]) => k !== mode).map(([, v]) => v)),
        hint: 'pick one',
        steps: [why],
      };
    },
  },
  {
    kind: 'PKCS#7 padding',
    topic: 'symmetric',
    make: (random) => {
      const length = pick(random, [between(random, 1, 15), between(random, 17, 31), 16, 32]);
      const added = 16 - (length % 16);
      return {
        prompt: `A ${length}-byte message is padded with PKCS#7 for AES. What is the value of the last byte, in hex?`,
        answer: hexByte(added),
        hint: 'two hex digits',
        steps: [
          length % 16
            ? `The next multiple of 16 is ${length + added}, so ${added} bytes are added.`
            : 'The message already fills its blocks, so a whole extra block of 16 bytes is added. Otherwise the reader could not tell padding from data.',
          `Each added byte holds the count: ${added} = 0x${hexByte(added)}.`,
        ],
      };
    },
  },
  {
    kind: 'S-box lookup',
    topic: 'symmetric',
    make: (random) => {
      const value = between(random, 0, 255);
      const row = value >> 4;
      const cells = Array.from({ length: 16 }, (_, c) => hexByte(SBOX[row * 16 + c]!));
      return {
        prompt: `Here is row ${row.toString(16)} of the AES S-box, columns 0 to f. What does SubBytes turn 0x${hexByte(value)} into?`,
        given: cells.join(' '),
        answer: hexByte(SBOX[value]!),
        hint: 'two hex digits',
        steps: [`The first hex digit (${row.toString(16)}) picks the row and the second (${(value & 15).toString(16)}) picks the column.`, `Column ${(value & 15).toString(16)} holds ${hexByte(SBOX[value]!)}.`],
      };
    },
  },
  {
    kind: 'Modular inverse',
    topic: 'publicKey',
    make: (random) => {
      const n = BigInt(between(random, 20, 120));
      let a = BigInt(between(random, 3, Number(n) - 2));
      while (gcd(a, n) !== 1n) a = (a + 1n) % n;
      if (a === 1n) a = n - 1n;
      return { prompt: `Find the inverse of ${a} mod ${n}.`, answer: String(modInverse(a, n)), hint: 'a number', steps: euclidSteps(a, n) };
    },
  },
  {
    kind: 'Modular power',
    topic: 'publicKey',
    make: (random) => {
      const [b, e, n] = [between(random, 2, 12), between(random, 9, 40), pick(random, primesUpTo(110).slice(8))].map(BigInt) as [bigint, bigint, bigint];
      return { prompt: `Work out ${b}^${e} mod ${n}.`, answer: String(modPowSteps(b, e, n).result), hint: 'a number', steps: powerSteps(b, e, n) };
    },
  },
  {
    kind: 'RSA private key',
    topic: 'publicKey',
    make: (random) => {
      const key = smallKey(random);
      return {
        prompt: `An RSA key uses p = ${key.p}, q = ${key.q} and e = ${key.e}. Find d, using φ(n) = (p - 1)(q - 1).`,
        answer: String(key.d),
        hint: 'a number',
        steps: [`φ(n) = ${key.p - 1n} × ${key.q - 1n} = ${key.phi}.`, `d is the inverse of ${key.e} mod ${key.phi}.`, ...euclidSteps(key.e, key.phi)],
      };
    },
  },
  {
    kind: 'RSA encryption',
    topic: 'publicKey',
    make: (random) => {
      const key = smallKey(random);
      const m = BigInt(between(random, 2, Number(key.n) - 2));
      return {
        prompt: `Encrypt the number ${m} with the RSA public key n = ${key.n}, e = ${key.e}.`,
        answer: String(modPowSteps(m, key.e, key.n).result),
        hint: 'a number',
        steps: [`c = m^e mod n = ${m}^${key.e} mod ${key.n}.`, ...powerSteps(m, key.e, key.n)],
      };
    },
  },
  {
    kind: 'Breaking RSA',
    topic: 'publicKey',
    make: (random) => {
      const key = smallKey(random);
      const [low, high] = key.p < key.q ? [key.p, key.q] : [key.q, key.p];
      return {
        prompt: `You see the public key n = ${key.n}, e = ${key.e}. Factor n and give φ(n).`,
        answer: String(key.phi),
        hint: 'a number',
        steps: [`Try small primes in turn until one divides ${key.n}: ${key.n} = ${low} × ${high}.`, `φ(n) = ${low - 1n} × ${high - 1n} = ${key.phi}. Anyone who knows it can work out d.`],
      };
    },
  },
  {
    kind: 'Diffie-Hellman secret',
    topic: 'publicKey',
    make: (random) => {
      const [p, g] = pick(random, [[23n, 5n], [29n, 2n], [31n, 3n], [37n, 2n], [41n, 6n], [43n, 3n], [47n, 5n]] as const);
      const [a, b] = [BigInt(between(random, 2, Number(p) - 3)), BigInt(between(random, 2, Number(p) - 3))];
      const { publicA, publicB, secretA } = exchange(p, g, a, b);
      return {
        prompt: `Alice and Bob use Diffie-Hellman with p = ${p} and g = ${g}. Alice's secret is ${a}, and Bob sends her ${publicB}. What is their shared secret?`,
        answer: String(secretA),
        hint: 'a number',
        steps: [
          `Alice raises what Bob sent to her own secret: ${publicB}^${a} mod ${p}.`,
          ...powerSteps(publicB, a, p),
          `Check: Bob's secret is ${b}, Alice sends ${publicA}, and ${publicA}^${b} mod ${p} is also ${secretA}.`,
        ],
      };
    },
  },
  {
    kind: 'Birthday bound',
    topic: 'hashing',
    make: (random) => {
      const bits = pick(random, [32, 64, 128, 160, 256]);
      return {
        prompt: `A hash gives ${bits} bits. About how many messages must you hash to expect a collision? Answer with the power of two only: 2 to the power of what?`,
        answer: String(bits / 2),
        hint: 'the exponent',
        steps: [`There are 2^${bits} possible hashes.`, `By the birthday paradox a match turns up after about the square root of that: 2^${bits / 2}.`, `Finding a message for one given hash is much harder: about 2^${bits} tries.`],
      };
    },
  },
  {
    kind: 'Avalanche effect',
    topic: 'hashing',
    make: (random) => {
      const bits = pick(random, [128, 160, 256, 512]);
      return {
        prompt: `You change one bit of a message. About how many bits of its ${bits}-bit hash should change?`,
        answer: String(bits / 2),
        hint: 'a number',
        steps: ['In a good hash each output bit flips with a chance of one half, whatever you changed.', `${bits} × ½ = ${bits / 2}.`],
      };
    },
  },
  {
    kind: 'SHA-256 blocks',
    topic: 'hashing',
    make: (random) => {
      const length = pick(random, [between(random, 0, 55), between(random, 56, 63), between(random, 64, 119), between(random, 120, 183)]);
      const blocks = Math.ceil((length + 9) / 64);
      return {
        prompt: `How many 64-byte blocks does SHA-256 process for a ${length}-byte message, once it has been padded?`,
        answer: String(blocks),
        hint: 'a number',
        steps: ['Padding adds at least 9 bytes: one byte 0x80 and an 8-byte length.', `${length} + 9 = ${length + 9}, which needs ${blocks} block${blocks > 1 ? 's' : ''} of 64 bytes (${blocks * 64} bytes in all).`],
      };
    },
  },
  {
    kind: 'Which property broke',
    topic: 'hashing',
    make: (random) => {
      const cases = [
        ['An attacker makes two different contracts with the same hash, and has you sign one of them.', 'Collision resistance', 'The attacker chose both messages, so what failed is collision resistance.'],
        ['A stolen database holds hashes, and an attacker finds an input that gives one of them.', 'Preimage resistance', 'The attacker started from a hash and found an input for it, so what failed is preimage resistance.'],
        ['You publish a file, and an attacker makes a different file with the same hash as yours.', 'Second preimage resistance', 'The first message was fixed by you and the attacker found another, so what failed is second preimage resistance.'],
      ] as const;
      const [story, answer, why] = pick(random, cases);
      return {
        prompt: `${story} Which property of the hash failed?`,
        ...choices(random, answer, cases.map((c) => c[1]).filter((c) => c !== answer)),
        hint: 'pick one',
        steps: [why],
      };
    },
  },
];

function smallKey(random: Random) {
  const primes = primesUpTo(43).slice(3);
  const p = pick(random, primes);
  const q = pick(random, primes.filter((x) => x !== p));
  const phi = BigInt((p - 1) * (q - 1));
  return makeKey(BigInt(p), BigInt(q), pick(random, validExponents(phi, 5)));
}

export const KINDS: readonly { kind: string; topic: Topic }[] = makers;

export function makeQuestion(random: Random, topics: readonly Topic[] = TOPICS.map((t) => t.id), kind?: string): Question {
  const pool = makers.filter((m) => (kind ? m.kind === kind : topics.includes(m.topic)));
  if (!pool.length) throw new Error('Pick at least one topic.');
  const maker = pick(random, pool);
  return { kind: maker.kind, topic: maker.topic, ...maker.make(random) };
}

/** A repeatable worksheet: the same seed always gives the same questions, with no kind twice until all are used. */
export function makeSheet(seed: number, count: number, topics: readonly Topic[] = TOPICS.map((t) => t.id)): Question[] {
  const random = seeded(seed);
  const pool = makers.filter((m) => topics.includes(m.topic));
  if (!pool.length) throw new Error('Pick at least one topic.');
  const kinds: string[] = [];
  while (kinds.length < count) kinds.push(...shuffle(random, pool).map((m) => m.kind));
  return kinds.slice(0, count).map((kind) => makeQuestion(random, topics, kind));
}

/** Compares answers without caring about case, spaces, commas or a 0x in front. */
export function isCorrect(question: Question, given: string): boolean {
  const tidy = (text: string) => text.toLowerCase().replace(/0x/g, '').replace(/[\s,]/g, '');
  return tidy(given) !== '' && tidy(given) === tidy(question.answer);
}


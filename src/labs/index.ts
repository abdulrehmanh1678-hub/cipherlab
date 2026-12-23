import { aesLab } from './aes.ts';
import { caesar } from './caesar.ts';
import { diffieHellman } from './diffieHellman.ts';
import { hashing } from './hashing.ts';
import type { Lab } from './lab.ts';
import { modes } from './modes.ts';
import { playfair } from './playfair.ts';
import { practice } from './practice.ts';
import { rsa } from './rsa.ts';
import { substitution } from './substitution.ts';
import { transposition } from './transposition.ts';
import { vigenere } from './vigenere.ts';
import { xorLab } from './xor.ts';

/** In reading order, from simplest to hardest. */
export const LABS: readonly Lab[] = [
  caesar,
  substitution,
  vigenere,
  playfair,
  transposition,
  xorLab,
  aesLab,
  modes,
  rsa,
  diffieHellman,
  hashing,
  practice,
];

/** Original passages used as sample ciphertexts, so nothing here is quoted from a book. */
export interface Puzzle {
  title: string;
  plain: string;
}

export const PUZZLES: readonly Puzzle[] = [
  {
    title: 'The lighthouse keeper',
    plain:
      'The lighthouse keeper wrote every message twice. The first copy went into the logbook in plain words, and the second went out by lamp in a cipher that only the harbour master could read. For eleven winters nobody on the coast knew how it worked. Then a bored apprentice counted the letters on a rainy afternoon and noticed that one of them turned up far more often than the rest. By supper he had found the most common word in the language, and by morning the whole secret had come apart in his hands.',
  },
  {
    title: 'The locked workshop',
    plain:
      'A good lock should stay strong even when the thief owns the drawings. That idea sounds strange at first, because hiding the design feels safer. But drawings leak, workers change jobs, and machines get taken apart. If the only secret is the key, then a lost key can be replaced in an afternoon. If the secret is the whole machine, then one careless evening ruins every lock that was ever sold. So engineers publish the design, invite everyone to attack it, and keep only the key to themselves.',
  },
  {
    title: 'Two clerks and a ledger',
    plain:
      'Two clerks shared a long ledger of random numbers and used each page to hide a single letter home. As long as they burned every page after using it, no one could learn anything from the messages, not even with all the time in the world. One busy night they ran out of pages and used an old one again. The next day a patient stranger laid the two messages side by side, guessed a common word in the first, and watched part of the second message appear underneath it.',
  },
];

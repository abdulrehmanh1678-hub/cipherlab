import { applyGuess, guessByFrequency, solveSubstitution, type Progress } from '../analysis/breakSubstitution.ts';
import { englishScore, LETTER_FREQUENCY, letterCounts, TRIGRAM_ENGLISH_MEAN } from '../analysis/frequency.ts';
import { seeded, shuffle } from '../analysis/random.ts';
import { ALPHABET, indexOf, lettersOnly } from '../crypto/alphabet.ts';
import { keywordAlphabet, substitute } from '../crypto/substitution.ts';
import { PUZZLES } from '../practice/puzzles.ts';
import { pairedColumns } from '../ui/charts.ts';
import { button, code, field, fill, h, live, out, remember, row, section, select, tape } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

const EMPTY = '.'.repeat(26);

export const substitution: Lab = {
  id: 'substitution',
  title: 'Substitution and frequency analysis',
  group: 'Classical ciphers',
  summary: 'Each letter is swapped for another. There are about 4 × 10²⁶ keys, far too many to try, and it still falls in seconds because letters keep their habits.',
  verdict: { kind: 'broken', text: 'By frequency analysis' },
  mount(root, query) {
    const params = new Params('substitution', { key: 'LIGHTHOUSE', puzzle: '0', text: '' }, query);
    let guess = EMPTY;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const keyOut = out();
    const chartOut = out();
    const mapOut = h('div', { class: 'guess-grid', role: 'group', 'aria-label': 'Your guess for each cipher letter' });
    const textOut = h('div', { class: 'crypt', tabindex: 0, role: 'region', 'aria-label': 'Ciphertext with your guesses above' });
    const status = live();
    const solve = button('Solve it by hill climbing', () => (timer ? stop('Stopped.') : run()), 'main');

    const plain = () => params.get('text') || PUZZLES[params.int('puzzle', 0, PUZZLES.length - 1)]!.plain;
    const cipher = () => substitute(plain(), keywordAlphabet(params.get('key'))).toUpperCase();

    const inputs = [...ALPHABET].map((letter, i) =>
      h('input', {
        class: 'cell plain',
        maxlength: 1,
        'aria-label': `Cipher letter ${letter} stands for`,
        autocomplete: 'off',
        onInput: (event: Event) => {
          const typed = lettersOnly((event.target as HTMLInputElement).value).slice(-1) || '.';
          // A plain letter can only be used once, so take it away from any other cipher letter.
          guess = [...guess].map((g, j) => (j === i ? typed : g === typed ? '.' : g)).join('');
          showGuess();
        },
      }),
    );
    mapOut.append(...inputs.map((input, i) => h('label', { class: 'guess' }, h('span', { class: 'cell cipher' }, ALPHABET[i]), input)));

    const keyword = field({
      label: 'Keyword',
      value: params.get('key'),
      role: 'key',
      maxLength: 40,
      hint: 'Its letters open the cipher alphabet, then the unused letters follow in order.',
      onInput: (value) => (params.set({ key: value }), reset()),
    });
    const own = field({
      label: 'Or type your own text (a few sentences work best)',
      value: params.get('text'),
      rows: 3,
      role: 'plain',
      onInput: (value) => (params.set({ text: value }), reset()),
    });

    function showGuess() {
      inputs.forEach((input, i) => {
        input.value = guess[i] === '.' ? '' : guess[i]!;
      });
      const text = cipher();
      const read = applyGuess(text, guess);
      fill(
        textOut,
        text.split(' ').map((word, w) => {
          const start = text.split(' ').slice(0, w).join(' ').length + (w ? 1 : 0);
          return h(
            'span',
            { class: 'word' },
            [...word].map((letter, i) =>
              h('span', { class: 'pair' }, h('i', { class: 'p' }, indexOf(letter) < 0 ? '\u00a0' : read[start + i] === '.' ? '·' : read[start + i]), h('i', { class: 'c' }, letter)),
            ),
          );
        }),
      );
    }

    function reset() {
      stop('');
      guess = EMPTY;
      const alphabet = keywordAlphabet(params.get('key'));
      fill(
        keyOut,
        tape([
          { role: 'plain', label: 'Plain', cells: [...ALPHABET] },
          { role: 'cipher', label: 'Cipher', cells: [...alphabet] },
        ]),
      );
      const text = cipher();
      const counts = letterCounts(text);
      const total = Math.max(1, lettersOnly(text).length);
      const byCount = [...ALPHABET].sort((a, b) => counts[indexOf(b)]! - counts[indexOf(a)]!);
      const byEnglish = [...ALPHABET].sort((a, b) => LETTER_FREQUENCY[indexOf(b)]! - LETTER_FREQUENCY[indexOf(a)]!);
      fill(
        chartOut,
        pairedColumns({
          title: 'Letters sorted from most to least common',
          names: ['Ciphertext', 'English'],
          data: byCount.map((letter, i) => ({
            labels: [letter, byEnglish[i]!],
            values: [counts[indexOf(letter)]! / total, LETTER_FREQUENCY[indexOf(byEnglish[i]!)]!],
          })),
        }),
      );
      showGuess();
    }

    function stop(message: string) {
      clearTimeout(timer);
      timer = undefined;
      solve.textContent = 'Solve it by hill climbing';
      fill(status, message && h('p', {}, message));
    }

    function run() {
      solve.textContent = 'Stop';
      const climb = solveSubstitution(cipher(), seeded(Date.now()));
      const tick = () => {
        const { value } = climb.next() as { value: Progress };
        guess = value.guess;
        showGuess();
        if (value.done) {
          stop('');
          const right = value.score > TRIGRAM_ENGLISH_MEAN - 0.6;
          fill(status, h('p', {}, right ? 'Solved' : 'Stopped at the best it could find', ` after ${value.swaps.toLocaleString('en')} swaps. Average score ${value.score.toFixed(2)}, and real English is about ${TRIGRAM_ENGLISH_MEAN.toFixed(2)}.${right ? ' Rare letters can still be swapped if they hardly appear.' : ' Longer ciphertexts give it more to work with.'}`));
          return;
        }
        fill(status, h('p', {}, `Round ${value.restart + 1}, ${value.swaps.toLocaleString('en')} swaps tried. Score ${value.score.toFixed(2)}, climbing towards ${TRIGRAM_ENGLISH_MEAN.toFixed(2)}.`));
        timer = setTimeout(tick, 220);
      };
      timer = setTimeout(tick, 0);
    }

    root.append(
      section('Make a cipher alphabet', 'A keyword is an easy way to remember a jumbled alphabet.', keyword.el, keyOut),
      section(
        'Break it',
        'Common letters stay common after the swap. Compare the two sets of bars, type your guesses, and look for short words such as THE and AND.',
        h(
          'div',
          { class: 'controls' },
          select({
            label: 'Message',
            value: String(params.int('puzzle', 0, PUZZLES.length - 1)),
            items: PUZZLES.map((p, i) => ({ value: String(i), label: p.title })),
            onChange: (value) => {
              own.set('');
              params.set({ puzzle: value, text: '' });
              reset();
            },
          }),
          own.el,
        ),
        chartOut,
        h('h3', {}, 'Your guesses'),
        mapOut,
        row(
          solve,
          button('Match by frequency', () => {
            stop('');
            guess = guessByFrequency(cipher());
            showGuess();
            fill(status, h('p', {}, `Pairing letters by rank gets some right, but rarely enough to read. Score ${englishScore(applyGuess(cipher(), guess)).toFixed(2)}.`));
          }),
          button('Random guess', () => {
            stop('');
            guess = shuffle(seeded(Date.now()), [...ALPHABET]).join('');
            showGuess();
          }),
          button('Clear', () => {
            stop('');
            guess = EMPTY;
            showGuess();
          }),
        ),
        status,
        textOut,
      ),
      remember(
        ['The key space is 26! ≈ 4 × 10²⁶, so a big key space alone does not make a cipher safe.'],
        ['The most common letters in English are ', code('E T A O I N'), ', and the most common group of three is ', code('THE'), '.'],
        'Hill climbing swaps two letters at a time and keeps the change whenever three-letter groups look more like English.',
      ),
    );
    reset();
    return () => stop('');
  },
};

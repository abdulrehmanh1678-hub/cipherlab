import { breakVigenere, coincidenceByLength, distanceFactors, kasiski, keyForLength } from '../analysis/breakVigenere.ts';
import { ALPHABET, indexOf, letterAt, lettersOnly, group } from '../crypto/alphabet.ts';
import { vigenereDecrypt, vigenereEncrypt } from '../crypto/vigenere.ts';
import { PUZZLES } from '../practice/puzzles.ts';
import { columns } from '../ui/charts.ts';
import { attempt, field, fill, formula, h, live, out, remember, section, table, tape } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

const MAX = 12;

function square(plain: number, key: number): HTMLElement {
  return h(
    'div',
    { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Vigenère square' },
    h(
      'div',
      { class: 'tabula mono', 'aria-hidden': 'true' },
      h('span'),
      [...ALPHABET].map((l, c) => h('span', { class: `head plain ${c === plain ? 'on' : ''}` }, l)),
      [...ALPHABET].flatMap((l, r) => [
        h('span', { class: `head key ${r === key ? 'on' : ''}` }, l),
        ...[...ALPHABET].map((_, c) =>
          h('span', { class: r === key && c === plain ? 'hit' : r === key || c === plain ? 'on' : '' }, letterAt(r + c)),
        ),
      ]),
    ),
  );
}

export const vigenere: Lab = {
  id: 'vigenere',
  title: 'Vigenère cipher',
  group: 'Classical ciphers',
  summary: 'A different Caesar shift for each letter, taken from a repeating keyword. It hides letter counts, but the repetition gives the key away.',
  verdict: { kind: 'broken', text: 'By finding the key length' },
  mount(root, query) {
    const params = new Params('vigenere', { text: 'Attack at dawn from the north gate', key: 'LEMON', c: '' }, query);
    const sample = vigenereEncrypt(lettersOnly(PUZZLES[1]!.plain), 'HARBOR');
    let active = 0;
    let length = 0;

    const tapeOut = out();
    const squareOut = out();
    const mathOut = live();
    const crackOut = out();

    const text = field({ label: 'Message', value: params.get('text'), rows: 2, role: 'plain', onInput: (v) => (params.set({ text: v }), update()) });
    const key = field({ label: 'Key', value: params.get('key'), role: 'key', maxLength: 40, onInput: (v) => (params.set({ key: v }), update()) });
    const cipher = field({
      label: 'Ciphertext to break',
      value: params.get('c') || group(sample),
      rows: 5,
      role: 'cipher',
      hint: 'Paste your own, or use this sample. It needs a few hundred letters to work well.',
      onInput: (v) => {
        params.set({ c: v });
        length = 0;
        crack();
      },
    });

    function update() {
      const plain = lettersOnly(params.get('text'));
      const { value: sent, error } = attempt(() => vigenereEncrypt(plain, params.get('key')));
      key.error(error);
      if (sent === null) return;
      const k = lettersOnly(params.get('key'));
      active = Math.min(active, Math.max(0, plain.length - 1));
      fill(
        tapeOut,
        tape(
          [
            { role: 'plain', label: 'Plaintext', cells: [...plain] },
            { role: 'key', label: 'Key', cells: [...plain].map((_, i) => k[i % k.length]!) },
            { role: 'cipher', label: 'Ciphertext', cells: [...sent] },
          ],
          { active, onPick: (i) => ((active = i), update(), tapeOut.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus()) },
        ),
      );
      if (!plain) {
        fill(mathOut, h('p', { class: 'note' }, 'Type a message with at least one letter.'));
        fill(squareOut);
        return;
      }
      const [p, q] = [indexOf(plain[active]!), indexOf(k[active % k.length]!)];
      fill(squareOut, square(p, q));
      fill(mathOut, formula(`${letterAt(p)} + ${letterAt(q)} = (${p} + ${q}) mod 26 = ${(p + q) % 26} = ${letterAt(p + q)}`), h('p', { class: 'note' }, 'Pick a letter on the tape. The square shows the same sum: message letter across the top, key letter down the side.'));
    }

    function crack() {
      const letters = lettersOnly(params.get('c') || sample);
      cipher.error(letters.length < 40 ? 'That is too short to analyse. Try at least 40 letters.' : null);
      if (letters.length < 40) {
        fill(crackOut);
        return;
      }
      const found = breakVigenere(letters, MAX);
      const chosen = length || found.key.length;
      const repeats = kasiski(letters);
      const factors = new Map(distanceFactors(repeats, MAX).map((f) => [f.length, f.share]));
      const chosenKey = keyForLength(letters, chosen);
      fill(
        crackOut,
        h('h3', {}, '1. Look for repeats'),
        h('p', {}, `The same letters turning up twice are often the same words under the same part of the key, so the gap between them is a multiple of the key length. This is the Kasiski examination. It found ${repeats.length} repeated groups of three.`),
        repeats.length
          ? table(
              ['Group', 'Found at', 'Gaps', `Divisible by ${chosen}?`],
              repeats.slice(0, 6).map((r) => ({
                cells: [
                  h('code', { class: 'is-cipher' }, r.sequence),
                  h('span', { class: 'mono' }, r.positions.join(', ')),
                  h('span', { class: 'mono' }, r.distances.join(', ')),
                  r.distances.every((d) => d % chosen === 0) ? 'Yes' : r.distances.some((d) => d % chosen === 0) ? 'Some' : 'No, by chance',
                ],
              })),
              'Repeated groups',
            )
          : null,
        h('h3', {}, '2. Measure each key length'),
        h('p', {}, 'Split the text into columns, one for each key letter. With the right length every column is a plain Caesar cipher, and its index of coincidence rises to that of English. Multiples of the right length rise too. Pick a column to try that length.'),
        columns({
          title: 'Average index of coincidence by key length',
          data: coincidenceByLength(letters, MAX).map((d) => ({
            label: String(d.length),
            value: d.ic,
            mark: d.length === chosen,
            tip: `Length ${d.length}: ${d.ic.toFixed(4)}${factors.has(d.length) ? `, divides ${Math.round(100 * factors.get(d.length)!)}% of the gaps` : ''}`,
          })),
          format: (v) => v.toFixed(3),
          head: ['Key length', 'Index of coincidence'],
          reference: { value: 0.066, label: 'English 0.066' },
          onPick: (i) => {
            length = i + 1;
            crack();
            crackOut.querySelectorAll<HTMLElement>('.slot')[i]?.focus();
          },
        }),
        h('h3', {}, '3. Solve each column'),
        h('p', {}, `With length ${chosen}, matching each column to English letter counts gives the key `, h('code', { class: 'is-key' }, chosenKey), '.'),
        h('p', { class: 'reading mono is-plain' }, vigenereDecrypt(letters, chosenKey).slice(0, 220), letters.length > 220 ? '…' : ''),
        chosen !== found.key.length ? h('p', { class: 'note' }, `The best length is ${found.key.length}, with the key ${found.key}.`) : null,
      );
    }

    root.append(
      section('Encrypt', 'The key repeats under the message, and each pair of letters is added mod 26.', h('div', { class: 'controls' }, text.el, key.el), tapeOut, mathOut, squareOut),
      section('Break it', 'For about three hundred years this was called the indecipherable cipher. Here is how it falls, in three steps.', cipher.el, crackOut),
      remember(
        'Find the key length first (Kasiski, or index of coincidence), then solve each column as a Caesar cipher.',
        'The index of coincidence is about 0.066 for English and 0.038 for evenly spread letters.',
        'If the key is random, as long as the message and never reused, this becomes the one-time pad and can’t be broken.',
      ),
    );
    update();
    crack();
    return undefined;
  },
};

import { group, lettersOnly } from '../crypto/alphabet.ts';
import { columnarEncrypt, columnOrder, railFenceEncrypt, railPattern } from '../crypto/transposition.ts';
import { indexOfCoincidence } from '../analysis/frequency.ts';
import { attempt, field, fill, h, out, remember, section, slider } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

export const transposition: Lab = {
  id: 'transposition',
  title: 'Transposition',
  group: 'Classical ciphers',
  summary: 'The letters stay the same and only their order changes. It’s the other half of what modern ciphers do.',
  verdict: { kind: 'broken', text: 'By rearranging columns' },
  mount(root, query) {
    const params = new Params('transposition', { text: 'We are discovered flee at once', rails: '3', key: 'ZEBRAS' }, query);
    const railOut = out();
    const gridOut = out();
    const statOut = out();
    const text = field({ label: 'Message', value: params.get('text'), rows: 2, role: 'plain', maxLength: 300, onInput: (v) => (params.set({ text: v }), update()) });
    const rails = slider({ label: 'Rails', min: 2, max: 7, value: params.int('rails', 2, 7), onInput: (v) => (params.set({ rails: String(v) }), update()) });
    const key = field({ label: 'Column key', value: params.get('key'), role: 'key', maxLength: 16, onInput: (v) => (params.set({ key: v }), update()) });

    const result = (cipher: string) => h('p', {}, 'Read out: ', h('span', { class: 'is-cipher mono result' }, group(cipher) || ' '));

    function update() {
      const letters = lettersOnly(params.get('text'));
      const count = params.int('rails', 2, 7);
      const pattern = railPattern(letters.length, count);
      const fence = railFenceEncrypt(letters, count);
      fill(
        railOut,
        h(
          'div',
          { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Rail fence' },
          h(
            'div',
            { class: 'fence', style: { '--columns': letters.length || 1, '--rows': count } },
            [...letters].map((l, i) => h('span', { class: 'cell plain', style: { 'grid-column': i + 1, 'grid-row': pattern[i]! + 1 } }, l)),
          ),
        ),
        result(fence),
      );

      const { value: order, error } = attempt(() => columnOrder(params.get('key')));
      key.error(error);
      if (order) {
        const k = lettersOnly(params.get('key'));
        fill(
          gridOut,
          h(
            'div',
            { class: 'column-grid', style: { '--columns': k.length } },
            [...k].map((l) => h('span', { class: 'cell key' }, l)),
            order.map((_, c) => h('span', { class: 'cell number' }, order.indexOf(c) + 1)),
            [...letters].map((l) => h('span', { class: 'cell plain' }, l)),
          ),
          result(columnarEncrypt(letters, k)),
        );
      }
      const ic = indexOfCoincidence(letters);
      fill(
        statOut,
        h('p', {}, `The index of coincidence is ${ic.toFixed(3)} before and ${indexOfCoincidence(fence).toFixed(3)} after, because no letter changed. When a ciphertext has normal English letter counts but reads as nonsense, suspect a transposition.`),
      );
    }

    root.append(
      section('Rail fence', 'Write the message in a zigzag, then read it off one rail at a time.', text.el, rails.el, railOut),
      section('Columnar transposition', 'Write the same message in rows under a key, then read whole columns in alphabetical order of the key letters.', key.el, gridOut),
      section('Tell it apart', null, statOut),
      remember(
        'Substitution changes the letters (confusion). Transposition moves them (diffusion). AES does both in every round.',
        'Letter counts stay the same, so frequency analysis tells you the type of cipher and not the message.',
        'Two different columnar keys, one after the other, are much harder to undo. Armies still used that in the 1940s.',
      ),
    );
    update();
    return undefined;
  },
};

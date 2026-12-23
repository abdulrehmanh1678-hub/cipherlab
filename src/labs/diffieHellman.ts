import { checkGroup, discreteLog, exchange } from '../crypto/diffieHellman.ts';
import { modPow } from '../crypto/numbers.ts';
import { attempt, button, code, field, fill, h, live, out, remember, row, section } from '../ui/components.ts';
import { s } from '../ui/dom.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';
import { powerTable, whole } from './rsa.ts';

/** The powers g^1, g^2 ... joined in order around a circle, which shows how they jump about. */
function hops(p: bigint, g: bigint, order: bigint): SVGSVGElement {
  const n = Number(p);
  const at = (value: number): [number, number] => {
    const angle = (value / n) * 2 * Math.PI - Math.PI / 2;
    return [150 + 122 * Math.cos(angle), 150 + 122 * Math.sin(angle)];
  };
  const visited = Array.from({ length: Number(order) + 1 }, (_, i) => Number(modPow(g, BigInt(i), p)));
  const reached = new Set(visited);
  return s(
    'svg',
    { viewBox: '0 0 300 300', class: 'hops', role: 'img', 'aria-label': `Powers of ${g} mod ${p} visit ${reached.size} of ${n - 1} numbers.` },
    s('polyline', { class: 'hop', points: visited.map((v) => at(v).join(',')).join(' ') }),
    Array.from({ length: n - 1 }, (_, i) => {
      const [x, y] = at(i + 1);
      const r = 134 / 122;
      return [
        s('circle', { cx: x, cy: y, r: n > 60 ? 2.5 : 4, class: reached.has(i + 1) ? 'reached' : 'missed' }),
        n <= 48 ? s('text', { x: 150 + (x - 150) * r, y: 150 + (y - 150) * r + 3.5, 'text-anchor': 'middle' }, i + 1) : null,
      ];
    }),
  );
}

export const diffieHellman: Lab = {
  id: 'diffie-hellman',
  title: 'Diffie-Hellman key exchange',
  group: 'Public-key',
  summary: 'Two people agree on a secret while someone listens to every word. Most secure web connections start with a version of this.',
  verdict: { kind: 'conditional', text: 'Safe with large numbers and checked identities' },
  mount(root, query) {
    const params = new Params('diffie-hellman', { p: '23', g: '5', a: '4', b: '3' }, query);
    const table = live();
    const hopsOut = out();
    const eveOut = out();
    const malloryOut = out();

    const number = (label: string, name: 'p' | 'g' | 'a' | 'b', role?: 'key') =>
      field({ label, value: params.get(name), role, inputmode: 'numeric', maxLength: 6, onInput: (v) => (params.set({ [name]: v }), update()) });
    const fields = { p: number('Prime p (public)', 'p'), g: number('Base g (public)', 'g'), a: number('Alice’s secret a', 'a', 'key'), b: number('Bob’s secret b', 'b', 'key') };

    const person = (name: string, note: string, ...lines: HTMLElement[]) => h('div', { class: 'person' }, h('h3', {}, name), h('p', { class: 'note' }, note), lines);
    const say = (label: string, value: string, role = '') => h('p', { class: 'say' }, h('span', {}, label), code(value, role));

    function update() {
      const parsed = attempt(() => ({
        p: whole(params.get('p'), 'p', 9999n),
        g: whole(params.get('g'), 'g', 9999n),
        a: whole(params.get('a'), 'a', 9999n),
        b: whole(params.get('b'), 'b', 9999n),
      }));
      const v = parsed.value;
      const group = attempt(() => (v ? checkGroup(v.p, v.g) : null));
      const run = attempt(() => (v && group.value ? exchange(v.p, v.g, v.a, v.b) : null));
      const message = parsed.error ?? group.error ?? run.error;
      const owner = (name: keyof typeof fields) => {
        if (!message) return null;
        if (run.error && !group.error && (name === 'a' || name === 'b') && v) {
          return v[name] < 1n || v[name] > v.p - 2n ? message : null;
        }
        return new RegExp(`(^|Keep )${name} `).test(message) ? message : null;
      };
      for (const name of ['p', 'g', 'a', 'b'] as const) fields[name].error(owner(name));
      if (!v || !group.value || !run.value) {
        for (const place of [table, hopsOut, eveOut, malloryOut]) fill(place);
        fill(table, h('p', { class: 'note' }, 'Fix the numbers above to run the exchange.'));
        return;
      }
      const { p, g, a, b } = v;
      const { publicA, publicB, secretA, secretB } = run.value;
      fill(
        table,
        h(
          'div',
          { class: 'people' },
          person('Alice', 'Knows a, and keeps it', say('Secret a', String(a), 'key'), say('Sends A = gᵃ mod p', String(publicA)), say('Works out Bᵃ mod p', String(secretA), 'plain')),
          person('Eve', 'Hears everything that’s sent', say('p and g', `${p}, ${g}`), say('A', String(publicA)), say('B', String(publicB)), say('Shared secret', '?', 'cipher')),
          person('Bob', 'Knows b, and keeps it', say('Secret b', String(b), 'key'), say('Sends B = gᵇ mod p', String(publicB)), say('Works out Aᵇ mod p', String(secretB), 'plain')),
        ),
        h('p', {}, 'Both sides get ', code(secretA, 'plain'), ` because (gᵃ)ᵇ and (gᵇ)ᵃ are both g^${a * b} mod ${p}.`),
        powerTable(publicB, a, p),
      );

      fill(
        hopsOut,
        h(
          'div',
          { class: 'split' },
          h(
            'div',
            {},
            h('p', {}, `Each line joins one power of ${g} to the next. Going forward is one multiplication. Going back, from a number to its power, means finding your place in this tangle.`),
            h(
              'p',
              {},
              group.value.generator
                ? `${g} is a generator: its powers reach all ${p - 1n} numbers.`
                : `${g} is not a generator. Its powers reach only ${group.value.order} of ${p - 1n} numbers, so there are fewer secrets to try.`,
            ),
          ),
          p <= 400n ? hops(p, g, group.value.order) : h('p', { class: 'note' }, 'The picture is drawn for p up to 400.'),
        ),
      );

      const log = discreteLog(publicA, g, p)!;
      const shown = Array.from({ length: Math.min(log.tries, 14) }, (_, i) => modPow(g, BigInt(i + 1), p));
      fill(
        eveOut,
        h('p', {}, `Eve looks for the power x with ${g}^x mod ${p} = ${publicA}. Trying them in order:`),
        h('p', { class: 'mono trail' }, shown.map((value, i) => h('span', { class: value === publicA ? 'found' : '' }, `${g}^${i + 1}=${value}`)), log.tries > shown.length ? `and so on, up to ${g}^${log.x}` : null),
        h(
          'p',
          {},
          `Found after ${log.tries.toLocaleString('en')} ${log.tries === 1 ? 'try' : 'tries'}: x = ${log.x}, so the secret is ${publicB}^${log.x} mod ${p} = `,
          code(modPow(publicB, log.x, p), 'plain'),
          '. With a 2048-bit prime, trying every power would take longer than the universe has existed, and the best known methods are still out of reach.',
        ),
        log.x !== a ? h('p', { class: 'note' }, `Eve’s ${log.x} is not Alice’s ${a}, but both give the same result because ${g} repeats every ${group.value.order} powers.`) : null,
      );

      const mallory = v.p > 11n ? 6n : 2n;
      const fake = modPow(g, mallory, p);
      fill(
        malloryOut,
        h(
          'div',
          { class: 'people' },
          person('Alice', 'Thinks this is Bob', say('Sends A', String(publicA)), say('Receives', String(fake), 'cipher'), say('Shared secret', String(modPow(fake, a, p)), 'plain')),
          person('Mallory', `Swaps both messages for g^${mallory}`, say('Sends to both', String(fake), 'cipher'), say('Shares with Alice', String(modPow(publicA, mallory, p)), 'plain'), say('Shares with Bob', String(modPow(publicB, mallory, p)), 'plain')),
          person('Bob', 'Thinks this is Alice', say('Sends B', String(publicB)), say('Receives', String(fake), 'cipher'), say('Shared secret', String(modPow(fake, b, p)), 'plain')),
        ),
        h('p', {}, 'Mallory now decrypts everything from one side, reads it, and encrypts it again for the other. Neither notices. The fix is to sign the exchanged values, which is what certificates are for.'),
      );
    }

    root.append(
      section(
        'Agree on a secret',
        'Alice and Bob each send one number. Try changing the secrets.',
        h('div', { class: 'controls' }, fields.p.el, fields.g.el, fields.a.el, fields.b.el),
        row(
          button('Use a larger prime', () => {
            const next = { p: '227', g: '2', a: '97', b: '141' };
            for (const [name, value] of Object.entries(next)) fields[name as keyof typeof fields].set(value);
            params.set(next);
            update();
          }),
        ),
        table,
      ),
      section('Why it’s hard to reverse', null, hopsOut),
      section('What Eve has to do', 'Finding the power from the result is the discrete logarithm problem.', eveOut),
      section('The attack that does work', 'Diffie-Hellman doesn’t prove who you’re talking to. Someone who can change messages can sit in the middle.', malloryOut),
      remember(
        'Public: p, g, A and B. Secret: a, b and the shared value.',
        'It agrees on a key. It doesn’t encrypt anything and doesn’t prove identity.',
        'Using fresh secrets for every connection gives forward secrecy: a key stolen later can’t open old traffic.',
      ),
    );
    update();
    return undefined;
  },
};

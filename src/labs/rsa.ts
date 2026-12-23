import { modPowSteps, primesUpTo } from '../crypto/numbers.ts';
import { crackKey, makeKey, rsaPrivate, rsaPublic, validExponents, type RsaKey } from '../crypto/rsa.ts';
import { attempt, button, code, field, fill, formula, h, live, out, remember, row, section, table, type Field } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

/** Keeps trial division instant and the working readable. */
const LIMIT = 100_000n;

export function whole(text: string, name: string, limit = LIMIT): bigint {
  if (!/^\d+$/.test(text.trim())) throw new Error(`${name} must be a whole number.`);
  const value = BigInt(text.trim());
  if (value > limit) throw new Error(`Keep ${name} at ${limit.toLocaleString('en')} or less, so the working fits on the page.`);
  return value;
}

export function powerTable(base: bigint, exponent: bigint, n: bigint): HTMLElement {
  const { result, steps } = modPowSteps(base, exponent, n);
  return h(
    'details',
    { class: 'numbers' },
    h('summary', {}, `Work out ${base}^${exponent} mod ${n} by square and multiply`),
    h('p', {}, `${exponent} is ${exponent.toString(2)} in binary. For each bit, square. If the bit is 1, also multiply by ${base}. That takes ${steps.length} squarings instead of ${exponent - 1n} multiplications.`),
    table(
      ['Bit', 'After squaring', 'After multiplying'],
      steps.map((step) => ({ cells: [step.bit, code(step.squared), step.bit ? code(step.result) : 'not needed'] })),
      `Result: ${result}`,
    ),
  );
}

export const rsa: Lab = {
  id: 'rsa',
  title: 'RSA with small numbers',
  group: 'Public-key',
  summary: 'Anyone can lock a message with the public key, and only the private key opens it. The security rests on one fact: multiplying primes is easy and undoing it is hard.',
  verdict: { kind: 'conditional', text: 'Safe with 2048-bit keys or more, plus padding' },
  mount(root, query) {
    const params = new Params('rsa', { p: '61', q: '53', e: '17', m: '65', text: 'HELLO' }, query);
    const keyOut = out();
    const messageOut = live();
    const textOut = out();
    const crackOut = out();
    let key: RsaKey | null = null;

    const number = (label: string, name: 'p' | 'q' | 'e' | 'm', role?: 'plain' | 'key'): Field =>
      field({ label, value: params.get(name), role, inputmode: 'numeric', maxLength: 7, onInput: (v) => (params.set({ [name]: v }), update()) });
    const p = number('Prime p', 'p', 'key');
    const q = number('Prime q', 'q', 'key');
    const e = number('Public exponent e', 'e');
    const m = number('Message m, as a number', 'm', 'plain');
    const text = field({ label: 'Text to encrypt letter by letter', value: params.get('text'), role: 'plain', maxLength: 40, onInput: (v) => (params.set({ text: v }), message()) });

    function update() {
      const [vp, vq, ve] = [attempt(() => whole(params.get('p'), 'p', 5000n)), attempt(() => whole(params.get('q'), 'q', 5000n)), attempt(() => whole(params.get('e'), 'e', 25_000_000n))];
      const made = attempt(() => (vp.value === null || vq.value === null || ve.value === null ? null : makeKey(vp.value, vq.value, ve.value)));
      const wrong = made.error ?? '';
      p.error(vp.error ?? (wrong.startsWith('p ') ? wrong : null));
      q.error(vq.error ?? (wrong.startsWith('q ') ? wrong : null));
      e.error(ve.error ?? (wrong.startsWith('e ') ? wrong : null));
      key = made.value;
      if (!key) {
        fill(keyOut, h('p', { class: 'note' }, 'Fix the numbers above to build a key.'));
        fill(messageOut);
        fill(textOut);
        fill(crackOut);
        return;
      }
      const k = key;
      fill(
        keyOut,
        h(
          'ol',
          { class: 'steps' },
          h('li', {}, h('strong', {}, 'Multiply the primes. '), formula(`n = p × q = ${k.p} × ${k.q} = ${k.n}`)),
          h('li', {}, h('strong', {}, 'Count the numbers below n that share no factor with it. '), formula(`φ(n) = (p - 1)(q - 1) = ${k.p - 1n} × ${k.q - 1n} = ${k.phi}`)),
          h('li', {}, h('strong', {}, 'Pick e with no factor in common with φ(n). '), formula(`gcd(${k.e}, ${k.phi}) = 1`), h('p', { class: 'note' }, `Others that work: ${validExponents(k.phi, 9).filter((x) => x !== k.e).slice(0, 8).join(', ')}.`)),
          h(
            'li',
            {},
            h('strong', {}, 'Find d, the inverse of e mod φ(n), using the extended Euclidean algorithm. '),
            formula(`${k.e} × ${k.d} mod ${k.phi} = 1, so d = ${k.d}`),
            h(
              'details',
              { class: 'numbers' },
              h('summary', {}, 'Show the Euclidean algorithm'),
              table(
                ['Division', 'x', 'y', `Check: ${k.e}·x + ${k.phi}·y`],
                k.euclid.map((r) => ({ cells: [code(`${r.a} = ${r.quotient} × ${r.b} + ${r.remainder}`), code(r.x), code(r.y), code(k.e * r.x + k.phi * r.y)], mark: r.remainder === 1n })),
                'The row that ends in 1 gives the inverse',
              ),
            ),
          ),
        ),
        h('div', { class: 'keys' }, h('p', {}, h('span', { class: 'tag number' }, 'Public key'), formula(`n = ${k.n}, e = ${k.e}`)), h('p', {}, h('span', { class: 'tag key' }, 'Private key'), formula(`d = ${k.d}`))),
      );
      message();
      crack();
    }

    function message() {
      if (!key) return;
      const k = key;
      const { value, error } = attempt(() => {
        const plain = whole(params.get('m'), 'm', 25_000_000n);
        return { plain, sent: rsaPublic(plain, k) };
      });
      m.error(error);
      if (value) {
        const { plain, sent } = value;
        const back = rsaPrivate(sent, k);
        const signature = rsaPrivate(plain, k);
        fill(
          messageOut,
          h('h3', {}, 'Encrypt with the public key'),
          h('p', { class: 'formula mono' }, 'c = m^e mod n = ', code(plain, 'plain'), `^${k.e} mod ${k.n} = `, code(sent, 'cipher')),
          powerTable(plain, k.e, k.n),
          h('h3', {}, 'Decrypt with the private key'),
          h('p', { class: 'formula mono' }, 'm = c^d mod n = ', code(sent, 'cipher'), `^${k.d} mod ${k.n} = `, code(back, 'plain')),
          powerTable(sent, k.d, k.n),
          h('h3', {}, 'Sign with the private key'),
          h('p', { class: 'formula mono' }, 's = m^d mod n = ', code(signature, 'key'), ', and anyone can check s^e mod n = ', code(rsaPublic(signature, k), 'plain')),
        );
      } else fill(messageOut);

      const letters = [...params.get('text')].map((char) => ({ char, code: BigInt(char.codePointAt(0)!) }));
      if (k.n < 128n || letters.some((l) => l.code >= k.n)) {
        fill(textOut, h('p', { class: 'note' }, 'These letters need a larger n. Pick bigger primes.'));
        return;
      }
      const sent = letters.map((l) => rsaPublic(l.code, k));
      const repeated = new Set(sent).size < sent.length;
      fill(
        textOut,
        table(
          ['Letter', 'Number', 'Encrypted'],
          letters.map((l, i) => ({ cells: [code(l.char === ' ' ? '␣' : l.char, 'plain'), code(l.code), code(sent[i]!, 'cipher')], mark: sent.indexOf(sent[i]!) !== i || sent.lastIndexOf(sent[i]!) !== i })),
          'One number per letter',
        ),
        repeated ? h('p', {}, 'The marked rows are the same letter, and they encrypt to the same number. Without random padding, RSA leaks like a substitution cipher.') : null,
      );
    }

    function crack() {
      if (!key) return;
      const { value: found } = attempt(() => crackKey(key!.n, key!.e));
      if (!found) return;
      const bits = key.n.toString(2).length;
      fill(
        crackOut,
        h('ol', { class: 'steps' },
          h('li', {}, `Take the public n = ${found.n}, which is only ${bits} bits long.`),
          h('li', {}, `Try dividing by 2, 3, 5, 7 and so on. After ${found.divisions.toLocaleString('en')} division${found.divisions === 1n ? '' : 's'}: `, code(`${found.n} = ${found.p} × ${found.q}`), '.'),
          h('li', {}, `Now φ(n) = ${found.phi}, and the same algorithm gives `, code(`d = ${found.d}`, 'key'), '. That’s the private key.')),
        h('p', {}, 'Each extra bit makes this slower. A 2048-bit n has 617 digits, and nobody knows a way to factor one with an ordinary computer. A large quantum computer could, using Shor’s algorithm.'),
      );
    }

    root.append(
      section(
        'Build a key',
        'Pick two primes and an exponent. The other numbers follow from them.',
        h('div', { class: 'controls' }, p.el, q.el, e.el),
        row(
          button('Pick random primes', () => {
            const primes = primesUpTo(499).filter((x) => x > 40);
            const draw = () => primes[Math.floor(Math.random() * primes.length)]!;
            const a = draw();
            let b = draw();
            while (b === a) b = draw();
            const exponent = validExponents(BigInt((a - 1) * (b - 1)), 6).at(-1)!;
            const next = { p: String(a), q: String(b), e: String(exponent) };
            p.set(next.p);
            q.set(next.q);
            e.set(next.e);
            params.set(next);
            update();
          }),
        ),
        keyOut,
      ),
      section('Use the key', 'The message has to be a number smaller than n.', m.el, messageOut),
      section('Why padding matters', 'Encrypting one letter at a time looks like it works.', text.el, textOut),
      section('Break it', 'An attacker sees only n and e.', crackOut),
      remember(
        'Public key: n and e. Private key: d. Throw away p, q and φ(n), or keep them as secret as d.',
        'Encrypt with the receiver’s public key. Sign with your own private key.',
        'Textbook RSA is not safe. Real systems add random padding (OAEP to encrypt, PSS to sign) and mostly use RSA to exchange a key for AES.',
      ),
    );
    update();
    return undefined;
  },
};

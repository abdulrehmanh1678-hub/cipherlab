import { lettersOnly } from './crypto/alphabet.ts';
import { vigenereEncrypt } from './crypto/vigenere.ts';
import { LABS } from './labs/index.ts';
import type { Lab } from './labs/lab.ts';
import { field, fill, h, out, tape } from './ui/components.ts';
import { parseRoute } from './ui/params.ts';

const GROUPS = [...new Set(LABS.map((lab) => lab.group))];
const VERDICT = { broken: 'Broken', conditional: 'Depends', sound: 'Sound' } as const;

function home(root: HTMLElement): void {
  const result = out();
  const update = (text: string) => {
    const plain = lettersOnly(text).slice(0, 40);
    const key = 'LAMP';
    fill(
      result,
      tape([
        { role: 'plain', label: 'Plaintext', cells: [...plain] },
        { role: 'key', label: 'Key', cells: [...plain].map((_, i) => key[i % key.length]!) },
        { role: 'cipher', label: 'Ciphertext', cells: [...(plain ? vigenereEncrypt(plain, key) : '')] },
      ]),
    );
  };
  const start = 'The key is the only secret';
  root.append(
    h(
      'section',
      { class: 'opening' },
      h('h1', {}, 'See how ciphers work, then break them.'),
      field({ label: 'Type a message', value: start, role: 'plain', maxLength: 60, onInput: update }).el,
      result,
      h('p', { class: 'colour-key' }, 'In every lab, ', h('b', { class: 'is-plain' }, 'red is readable'), ', ', h('b', { class: 'is-key' }, 'blue is key'), ' and ', h('b', { class: 'is-cipher' }, 'a solid block is encrypted'), '. Security engineers really do call the two sides red and black.'),
    ),
    h(
      'div',
      { class: 'index' },
      GROUPS.map((group) =>
        h(
          'section',
          {},
          h('h2', {}, group),
          h(
            'ul',
            {},
            LABS.filter((lab) => lab.group === group).map((lab) =>
              h(
                'li',
                {},
                h('a', { href: `#/${lab.id}` }, lab.title),
                h('p', {}, lab.summary),
                lab.verdict ? h('p', { class: `verdict ${lab.verdict.kind}` }, h('b', {}, VERDICT[lab.verdict.kind]), lab.verdict.text) : null,
              ),
            ),
          ),
        ),
      ),
    ),
  );
  update(start);
}

function copyLink(): HTMLButtonElement {
  const el = h('button', { type: 'button', class: 'button quiet' }, 'Copy link to this state');
  let timer: ReturnType<typeof setTimeout>;
  el.addEventListener('click', () => {
    const say = (text: string) => {
      el.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(() => (el.textContent = 'Copy link to this state'), 1800);
    };
    const written = navigator.clipboard?.writeText(location.href) ?? Promise.reject(new Error('no clipboard'));
    written.then(
      () => say('Link copied'),
      () => say('Copy it from the address bar'),
    );
  });
  return el;
}

function showLab(root: HTMLElement, lab: Lab, query: URLSearchParams): (() => void) | undefined {
  const body = h('div', { class: 'lab-body' });
  const next = LABS[LABS.indexOf(lab) + 1];
  root.append(
    h(
      'header',
      { class: 'lab-head' },
      h('h1', {}, lab.title),
      h('p', { class: 'summary' }, lab.summary),
      h('div', { class: 'row' }, lab.verdict ? h('p', { class: `verdict ${lab.verdict.kind}` }, h('b', {}, VERDICT[lab.verdict.kind]), lab.verdict.text) : null, copyLink()),
    ),
    body,
    ...(next ? [h('p', { class: 'next' }, 'Next: ', h('a', { href: `#/${next.id}` }, next.title))] : []),
  );
  return lab.mount(body, query);
}

function themeButton(): HTMLButtonElement {
  const read = () => {
    try {
      return localStorage.getItem('cipherlab.theme');
    } catch {
      return null;
    }
  };
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  let dark = (read() ?? (prefersDark ? 'dark' : 'light')) === 'dark';
  const el = h('button', { type: 'button', class: 'button quiet theme' });
  const apply = () => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    el.textContent = dark ? 'Light theme' : 'Dark theme';
  };
  el.addEventListener('click', () => {
    dark = !dark;
    apply();
    try {
      localStorage.setItem('cipherlab.theme', dark ? 'dark' : 'light');
    } catch {
      // The choice lasts until the page closes.
    }
  });
  apply();
  return el;
}

/** Builds the page inside `root` and follows the address from then on. */
export function start(root: HTMLElement): () => void {
  let cleanup: (() => void) | undefined;
  const main = h('main', { id: 'main', tabindex: -1 });
  const links = LABS.map((lab) => h('a', { href: `#/${lab.id}` }, lab.title));
  const jump = h(
    'select',
    { class: 'input', 'aria-label': 'Choose a lab', onChange: () => (location.hash = `#/${jump.value}`) },
    h('option', { value: '' }, 'All labs'),
    GROUPS.map((group) => h('optgroup', { label: group }, LABS.filter((l) => l.group === group).map((l) => h('option', { value: l.id }, l.title)))),
  );
  const skip = h('a', { class: 'skip', href: '#main', onClick: (event: Event) => (event.preventDefault(), main.focus()) }, 'Skip to the lab');
  root.replaceChildren(
    skip,
    h(
      'header',
      { class: 'side' },
      h('a', { class: 'brand', href: '#/' }, h('span', { class: 'logo', 'aria-hidden': 'true' }, h('i'), h('i')), 'CipherLab'),
      h('nav', { 'aria-label': 'Labs' }, GROUPS.map((group) => h('div', {}, h('h2', {}, group), LABS.flatMap((lab, i) => (lab.group === group ? [links[i]!] : []))))),
      h('div', { class: 'jump' }, jump),
      themeButton(),
    ),
    main,
    h(
      'footer',
      { class: 'foot' },
      h('p', {}, h('strong', {}, 'For learning only. '), 'These ciphers are written to be read, not to protect anything. Never use this code, or these keys, for real data.'),
      h('p', {}, 'Everything runs in your browser and nothing you type is sent anywhere. ', h('a', { href: 'https://github.com/abdulrehmanh1678-hub/cipherlab' }, 'Source on GitHub')),
    ),
  );

  function show(focus: boolean) {
    cleanup?.();
    cleanup = undefined;
    const { lab: id, query } = parseRoute(location.hash);
    const lab = LABS.find((l) => l.id === id);
    main.replaceChildren();
    document.title = lab ? `${lab.title} | CipherLab` : 'CipherLab: see how ciphers work, then break them';
    links.forEach((link, i) => {
      if (LABS[i] === lab) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    jump.value = lab?.id ?? '';
    if (lab) cleanup = showLab(main, lab, query);
    else home(main);
    if (focus) {
      window.scrollTo?.(0, 0);
      main.focus({ preventScroll: true });
    }
  }
  const onChange = () => show(true);
  window.addEventListener('hashchange', onChange);
  show(false);
  return () => {
    window.removeEventListener('hashchange', onChange);
    cleanup?.();
  };
}

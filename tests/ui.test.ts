// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { start } from '../src/app.ts';
import { LABS } from '../src/labs/index.ts';
import { Params, parseRoute } from '../src/ui/params.ts';

let stop: () => void;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends HTMLElement = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const text = () => $('main').textContent ?? '';
const button = (label: string) => $$('button').find((b) => b.textContent === label) as HTMLButtonElement;

function field(label: string): HTMLInputElement {
  const found = $$<HTMLLabelElement>('label[for]').find((l) => l.textContent?.startsWith(label));
  if (!found) throw new Error(`No field called ${label}`);
  return document.getElementById(found.htmlFor) as HTMLInputElement;
}

function type(label: string, value: string): void {
  const input = field(label);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function open(hash: string): void {
  stop?.();
  history.replaceState(null, '', hash || '#/');
  document.body.innerHTML = '<div id="app"></div>';
  stop = start($('#app'));
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockReturnValue(undefined);
  // jsdom has no canvas, and the pictures cope without one.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the shell', () => {
  it('lists every lab on the home page', () => {
    open('');
    for (const lab of LABS) expect($(`main a[href="#/${lab.id}"]`).textContent).toBe(lab.title);
    type('Type a message', 'hi there');
    expect($$('.tape .cell.cipher').map((c) => c.textContent).join('')).toBe('SIFWPRQ');
    expect($('footer').textContent).toContain('For learning only.');
  });

  it.each(LABS.map((l) => [l.id, l.title] as const))('opens %s with no broken text', (id, title) => {
    open(`#/${id}`);
    expect($('main h1').textContent).toBe(title);
    expect(document.title).toContain(title);
    expect($(`nav a[href="#/${id}"]`).getAttribute('aria-current')).toBe('page');
    expect($('main').innerHTML).not.toMatch(/undefined|NaN|\[object|>null</);
    // Every input has a label.
    for (const input of $$<HTMLInputElement>('main input, main textarea, main select')) {
      expect(input.labels?.length || input.getAttribute('aria-label'), input.outerHTML).toBeTruthy();
    }
  });

  it('falls back to the home page for an unknown address', () => {
    open('#/nothing-here');
    expect(text()).toContain('See how ciphers work');
  });

  it('follows the address', () => {
    open('#/caesar');
    history.replaceState(null, '', '#/rsa');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect($('main h1').textContent).toBe('RSA with small numbers');
    expect(document.activeElement).toBe($('main'));
  });

  it('remembers the theme', () => {
    open('');
    button('Dark theme').click();
    expect(document.documentElement.dataset.theme).toBe('dark');
    open('');
    expect(button('Light theme')).toBeTruthy();
  });

  it('shows typed HTML as text', () => {
    open('#/caesar?k=0');
    type('Message', '<img src=x onerror=alert(1)>');
    expect($('main img')).toBeNull();
    expect(text()).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('settings in the address', () => {
  it('parses the lab and its settings', () => {
    const { lab, query } = parseRoute('#/caesar?k=5&text=a%20b');
    expect([lab, query.get('k'), query.get('text')]).toEqual(['caesar', '5', 'a b']);
  });

  it('keeps defaults out and clamps bad numbers', () => {
    const params = new Params('x', { k: '3' }, new URLSearchParams('k=999'));
    expect(params.int('k', 0, 25)).toBe(25);
    params.set({ k: 'oops' });
    expect(params.int('k', 0, 25)).toBe(3);
    params.set({ k: '3' });
    expect(params.hash()).toBe('#/x');
  });

  it('restores a shared state', () => {
    open('#/caesar?k=13&text=HELLO');
    expect($$('.tape .cell.cipher').map((c) => c.textContent).join('')).toBe('URYYB');
    type('Message', 'HI');
    expect(location.hash).toBe('#/caesar?text=HI&k=13');
  });
});

describe('the labs', () => {
  it('breaks a Caesar message', () => {
    open('#/caesar');
    button('Load a mystery message').click();
    expect(text()).toContain('Best match: shift 17');
    expect(text()).toContain('The harbour master leaves the key');
  });

  it('solves a substitution cipher', () => {
    vi.useFakeTimers();
    open('#/substitution');
    button('Solve it by hill climbing').click();
    vi.runAllTimers();
    expect(text()).toContain('Solved after');
    const read = $$('.crypt .word').slice(0, 4).map((w) => [...w.querySelectorAll('.p')].map((p) => p.textContent).join(''));
    expect(read).toEqual(['THE', 'LIGHTHOUSE', 'KEEPER', 'WROTE']);
  });

  it('uses each guessed letter once', () => {
    open('#/substitution');
    const [a, b] = $$<HTMLInputElement>('.guess input') as [HTMLInputElement, HTMLInputElement];
    for (const input of [a, b]) {
      input.value = 'e';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect([a.value, b.value]).toEqual(['', 'E']);
  });

  it('finds the Vigenère key, and lets you try a wrong length', () => {
    open('#/vigenere');
    expect(text()).toContain('gives the key HARBOR');
    $$('button.slot')[3]!.click();
    expect(text()).toContain('With length 4');
    expect(text()).toContain('The best length is 6, with the key HARBOR.');
    type('Key', '');
    expect(text()).toContain('at least one letter');
  });

  it('carries Playfair text over when the direction changes', () => {
    open('#/playfair');
    $$<HTMLInputElement>('input[type=radio]')[1]!.click();
    expect(field('Text').value).toBe('BMODZBXDNABEKUDMUIXMMOUVIF');
    expect($$('.pairs .cell.plain').map((c) => c.textContent).join('')).toBe('HIDETHEGOLDINTHETREXESTUMP');
  });

  it('steps through AES and explains each byte', () => {
    open('#/aes?step=4&byte=0');
    expect(text()).toContain('Round 1 of 10: MixColumns');
    // First column of round 1 in FIPS 197 Appendix B: d4 bf 5d 30 becomes 04 66 81 e5.
    expect(text()).toContain('2·d4 XOR 3·bf XOR 1·5d XOR 1·30');
    expect(text()).toContain('= 04');
    button('Next step').click();
    expect(text()).toContain('Round 1 of 10: AddRoundKey');
    expect(location.hash).toContain('step=5');
    type('Key', 'abc');
    expect(text()).toContain('even number of digits');
    $$<HTMLInputElement>('input[type=radio]')[2]!.click();
    expect(text()).toContain('of 14:');
  });

  it('shows how each mode copes with a flipped bit', () => {
    open('#/modes');
    expect(text()).toContain('Same as block 1');
    expect(text()).toContain('Block 2: 16 bytes wrong. The damage stays in one block.');
    $$<HTMLInputElement>('input[type=radio]')[1]!.click();
    expect(text()).not.toContain('Same as block');
    expect(text()).toContain('Block 2: 16 bytes wrong. Block 3: 1 byte wrong.');
    $$<HTMLInputElement>('input[type=radio]')[2]!.click();
    expect(text()).toContain('Block 2: 1 byte wrong.');
    type('Message', '');
    expect(text()).toContain('Type a message to see its blocks.');
  });

  it('builds, uses and cracks an RSA key', () => {
    open('#/rsa');
    expect(text()).toContain('17 × 2753 mod 3120 = 1');
    expect(text()).toContain('3233 = 53 × 61');
    type('Prime p', '60');
    expect(text()).toContain('p must be prime. 60 is not.');
    expect(field('Prime p').getAttribute('aria-invalid')).toBe('true');
    button('Pick random primes').click();
    expect(field('Prime p').getAttribute('aria-invalid')).toBe('false');
    type('Message m', '99999999');
    expect(text()).toContain('Keep m at');
  });

  it('runs Diffie-Hellman and names the field that is wrong', () => {
    open('#/diffie-hellman');
    expect(text()).toContain('Both sides get 18');
    type('Prime p', '24');
    expect(field('Prime p').getAttribute('aria-invalid')).toBe('true');
    expect(field('Base g').getAttribute('aria-invalid')).toBe('false');
    type('Prime p', '23');
    type('Bob', '40');
    expect(field('Bob').getAttribute('aria-invalid')).toBe('true');
    expect(field('Alice').getAttribute('aria-invalid')).toBe('false');
    button('Use a larger prime').click();
    expect(text()).toContain('Both sides get');
  });

  it('hashes, and finds a collision on a short hash', () => {
    open('#/hashing?text=abc');
    expect(text()).toContain('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    button('Find a collision').click();
    const [first, second] = $$('[aria-live] .hash code').map((c) => c.textContent);
    expect(first).toBe(second);
    type('Message', '');
    expect(text()).toContain('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
});

describe('practice', () => {
  it('marks an answer, shows the working and keeps score', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    open('#/practice?topics=classical');
    expect(text()).toContain('Encrypt ATTACK with a Caesar shift of 3.');
    type('Your answer', 'dwwdfn');
    $('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(text()).toContain('Correct.');
    expect(text()).toContain('1 of 1 right');
    button('Next question').click();
    button('Show me the working').click();
    expect(text()).toContain('The answer is DWWDFN');
    expect(text()).toContain('1 of 2 right');
    open('#/practice');
    expect(text()).toContain('1 of 2 right');
  });

  it('survives a damaged saved score', () => {
    localStorage.setItem('cipherlab.practice', '{"XOR":null,"Rail fence":{"right":1,"seen":2}}');
    open('#/practice');
    expect(text()).toContain('1 of 2 right');
    localStorage.setItem('cipherlab.practice', 'not json');
    open('#/practice');
    expect(text()).toContain('kept in this browser only');
  });

  it('gives everyone the same worksheet for the same number', () => {
    open('#/practice?sheet=7');
    const first = $('.sheet').textContent;
    open('#/practice?sheet=7');
    expect($('.sheet').textContent).toBe(first);
    window.dispatchEvent(new Event('beforeprint'));
    expect($('.key-sheet').hasAttribute('open')).toBe(true);
  });
});

import { isCorrect, makeQuestion, makeSheet, TOPICS, type Question, type Topic } from '../practice/questions.ts';
import { button, field, fill, h, live, out, row, section } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

const STORE = 'cipherlab.practice';

type Tally = Record<string, { right: number; seen: number }>;

function load(): Tally {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    return Object.fromEntries(
      Object.entries(saved).filter(([, v]) => Number.isInteger(v?.right) && Number.isInteger(v?.seen)),
    ) as Tally;
  } catch {
    return {};
  }
}

function save(tally: Tally): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(tally));
  } catch {
    // Private windows can refuse storage. Practice still works, it just won't be remembered.
  }
}

const working = (q: Question) => h('ol', { class: 'working' }, q.steps.map((step) => h('li', {}, step)));

export const practice: Lab = {
  id: 'practice',
  title: 'Practice questions',
  group: 'Practice',
  summary: 'Exam-style questions with fresh numbers every time, and the full working after each answer.',
  mount(root, query) {
    const params = new Params('practice', { topics: TOPICS.map((t) => t.id).join('.'), sheet: '1', count: '10' }, query);
    const topics = (): Topic[] => {
      const chosen = params.get('topics').split('.');
      const valid = TOPICS.map((t) => t.id).filter((id) => chosen.includes(id));
      return valid.length ? valid : TOPICS.map((t) => t.id);
    };
    let tally = load();
    let question: Question;
    const card = h('div', { class: 'question' });
    const verdict = live();
    const scoreOut = out();
    const sheetOut = h('div', { class: 'sheet' });

    function ask() {
      question = makeQuestion(Math.random, topics());
      fill(verdict);
      let done = false;
      const answer = (given: string) => {
        if (done || !given.trim()) return;
        done = true;
        const right = isCorrect(question, given);
        const record = tally[question.kind] ?? { right: 0, seen: 0 };
        tally = { ...tally, [question.kind]: { right: record.right + Number(right), seen: record.seen + 1 } };
        save(tally);
        for (const el of card.querySelectorAll<HTMLButtonElement | HTMLInputElement>('input, button')) el.disabled = true;
        const next = button('Next question', ask, 'main');
        fill(
          verdict,
          h('p', { class: `verdict-line ${right ? 'right' : 'wrong'}` }, h('strong', {}, right ? 'Correct.' : 'Not quite.'), right ? null : [' The answer is ', h('code', {}, question.answer), '.']),
          working(question),
          row(next),
        );
        next.focus();
        score();
      };
      const box = field({ label: `Your answer (${question.hint})`, value: '', maxLength: 80, onInput: () => undefined });
      fill(
        card,
        h('p', { class: 'kind' }, question.kind),
        h('p', { class: 'prompt' }, question.prompt),
        question.given ? h('p', { class: 'formula mono' }, question.given) : null,
        question.choices
          ? h('div', { class: 'choices' }, question.choices.map((c) => button(c, () => answer(c))))
          : h(
              'form',
              { class: 'answer', onSubmit: (event: Event) => (event.preventDefault(), answer(box.input.value)) },
              box.el,
              h('button', { class: 'button main', type: 'submit' }, 'Check'),
            ),
        row(button('Show me the working', () => answer('(skipped)'))),
      );
    }

    function score() {
      const seen = Object.entries(tally);
      const right = seen.reduce((sum, [, t]) => sum + t.right, 0);
      const total = seen.reduce((sum, [, t]) => sum + t.seen, 0);
      const weak = seen.filter(([, t]) => t.right < t.seen).sort(([, a], [, b]) => a.right / a.seen - b.right / b.seen).slice(0, 3);
      fill(
        scoreOut,
        total ? h('p', {}, h('strong', {}, `${right} of ${total} right`), ' on this device. ', weak.length ? `Worth another look: ${weak.map(([kind, t]) => `${kind} (${t.right} of ${t.seen})`).join(', ')}.` : 'No weak spots so far.') : h('p', { class: 'note' }, 'Your score is kept in this browser only.'),
        total ? row(button('Start over', () => ((tally = {}), save(tally), score()))) : null,
      );
    }

    function sheet() {
      const number = params.int('sheet', 1, 999_999);
      const questions = makeSheet(number, params.int('count', 5, 24), topics());
      fill(
        sheetOut,
        h('h3', {}, `Worksheet ${number}`),
        h(
          'ol',
          {},
          questions.map((q) =>
            h('li', {}, h('p', {}, q.prompt), q.given ? h('p', { class: 'mono' }, q.given) : null, q.choices ? h('ul', { class: 'options' }, q.choices.map((c) => h('li', {}, c))) : null),
          ),
        ),
        h('details', { class: 'key-sheet' }, h('summary', {}, 'Answers and working'), h('ol', {}, questions.map((q) => h('li', {}, h('p', {}, h('strong', {}, q.answer)), working(q))))),
      );
    }

    const picker = h(
      'fieldset',
      { class: 'choice' },
      h('legend', {}, 'Topics'),
      TOPICS.map((t) =>
        h(
          'label',
          {},
          h('input', {
            type: 'checkbox',
            checked: topics().includes(t.id),
            value: t.id,
            onChange: () => {
              const on = [...picker.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);
              params.set({ topics: (on.length ? on : TOPICS.map((x) => x.id)).join('.') });
              ask();
              sheet();
            },
          }),
          h('span', {}, t.label),
        ),
      ),
    );
    const number = field({
      label: 'Worksheet number',
      value: params.get('sheet'),
      inputmode: 'numeric',
      maxLength: 6,
      hint: 'The same number always gives the same questions, so a class can share one.',
      onInput: (v) => (params.set({ sheet: v }), sheet()),
    });

    root.append(
      picker,
      section('One at a time', null, card, verdict, scoreOut),
      section(
        'Print a worksheet',
        'Ten questions on paper, with the answers on their own page at the end.',
        number.el,
        row(
          button('Another worksheet', () => {
            const next = String(1 + Math.floor(Math.random() * 99_999));
            number.set(next);
            params.set({ sheet: next });
            sheet();
          }),
          button('Print', () => window.print(), 'main'),
        ),
        sheetOut,
      ),
    );
    ask();
    score();
    sheet();

    // The answers print on their own page, even when they're folded away on screen.
    const unfold = () => sheetOut.querySelector('details')?.setAttribute('open', '');
    window.addEventListener('beforeprint', unfold);
    return () => window.removeEventListener('beforeprint', unfold);
  },
};

// The dark engine card: the evaluation, its words, the best line and the switch that hides them.
import { lineToSan } from '../../core/board';
import type { Color, Score } from '../../core/types';
import { el } from '../loadScreen';
import { evalText, evalWords } from './format';

const LINE_MOVES = 6;

/** What is known about the position on the board. */
export interface EvalView {
  fen: string;
  /** White's view; null when the game is over there, and when there is no evaluation. */
  score: Score | null;
  /** The engine's best continuation, in UCI. */
  line: readonly string[];
  result: string;
  you: Color | null;
  /** The engine has not answered yet, or it stopped before it did. */
  missing?: 'waiting' | 'failed';
}

export interface EngineCard {
  readonly element: HTMLElement;
  isOn(): boolean;
  show(view: EvalView): void;
}

function texts({ fen, score, line, result, you, missing }: EvalView): [number: string, words: string, line: string] {
  if (missing) return missing === 'waiting' ? ['…', 'Thinking…', ''] : ['–', 'No evaluation', ''];
  return [evalText(score, result), evalWords(score, result, you),
    score ? `Best line: ${lineToSan(fen, line, LINE_MOVES).join(' ')}` : 'The game is over.'];
}
const OFF = ['Off', 'Engine is paused', 'Switch the engine on to see its best line.'];

/** The switch is display only. `onToggle` must show the current move again. */
export function createEngineCard(onToggle: () => void): EngineCard {
  const number = el('div', { className: 'engine-number' });
  const words = el('div', { className: 'engine-words' });
  const line = el('div', { className: 'engine-line' });
  const toggle = el('button', { type: 'button', className: 'engine-switch' }, el('span', { className: 'switch-track' }));
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Engine');
  toggle.setAttribute('aria-checked', 'true');
  const isOn = () => toggle.getAttribute('aria-checked') === 'true';
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-checked', String(!isOn()));
    onToggle();
  });

  return {
    element: el('div', { className: 'engine-card' }, el('div', { className: 'engine-head' }, number, words, toggle), line),
    isOn,
    show(view) {
      [number.textContent, words.textContent, line.textContent] = isOn() ? texts(view) : OFF;
    },
  };
}

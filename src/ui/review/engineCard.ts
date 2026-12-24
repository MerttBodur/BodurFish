// The dark engine card: the evaluation, its words, the best line and the switch that hides them.
import { lineToSan } from '../../core/board';
import type { Color, GameReview } from '../../core/types';
import { el } from '../loadScreen';
import { evalText, evalWords, scoreAt } from './format';

const LINE_MOVES = 6;

export interface EngineCard {
  readonly element: HTMLElement;
  isOn(): boolean;
  show(review: GameReview, ply: number, you: Color | null): void;
}

// The engine's best continuation from the position after `ply` moves.
function lineText(review: GameReview, ply: number): string {
  if (!scoreAt(review, ply)) return 'The game is over.';
  const [fen, line] = ply === 0
    ? [review.moves[0].fenBefore, review.moves[0].bestLine]
    : [review.moves[ply - 1].fenAfter, review.moves[ply - 1].lineAfter];
  return `Best line: ${lineToSan(fen, line, LINE_MOVES).join(' ')}`;
}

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
    show(review, ply, you) {
      const score = scoreAt(review, ply);
      const { result } = review.game;
      number.textContent = isOn() ? evalText(score, result) : 'Off';
      words.textContent = isOn() ? evalWords(score, result, you) : 'Engine is paused';
      line.textContent = isOn() ? lineText(review, ply) : 'Switch the engine on to see its best line.';
    },
  };
}

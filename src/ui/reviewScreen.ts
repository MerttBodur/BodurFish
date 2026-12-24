import type { Color, GameReview, ParsedGame, TurnRating } from '../core/types';
import type { LineAnalyst } from '../engine/lineAnalyst';
import { el } from './loadScreen';
import { listenForSteps } from './review/controls';
import { createGameView } from './review/gameView';

export interface ReviewScreen {
  readonly element: HTMLElement;
  /** The opening name and `New game`, or `Load a PGN` in an analysis, for the page header. */
  readonly head: HTMLElement;
  showProgress(game: ParsedGame): void;
  setProgress(done: number, total: number): void;
  showReview(review: GameReview, playerRating: number | null): void;
  /** A board without a game. */
  showAnalysis(review: GameReview): void;
  setRatingProgress(done: number, total: number): void;
  showRatings(ratings: TurnRating[]): void;
  showRatingError(message: string): void;
  /** `cb` must answer with `setPlayerRating`, which also shows the new side. */
  onSideChange(cb: (you: Color | null) => void): void;
  /** Replaces the rating used for Growth badges, e.g. once the side is known. */
  setPlayerRating(rating: number | null): void;
  /** Ends the analysis of the player's own lines. Call it when the review is left or another one starts. */
  stop(): void;
}

function createProgress() {
  const title = el('h2', {});
  const bar = el('progress', { max: 1, value: 0 });
  const text = el('p', { className: 'progress-text' });
  return {
    element: el('div', { className: 'analysis card' }, title, bar, text),
    start(game: ParsedGame) {
      title.textContent = `${game.white} vs ${game.black}`;
      bar.value = 0;
      text.textContent = 'Starting the engine…';
    },
    set(done: number, total: number) {
      bar.max = total;
      bar.value = done;
      text.textContent = `Reviewing positions: ${done} of ${total}`;
    },
  };
}

export interface ReviewScreenHandlers {
  onNewGame(): void;
  /** The button an analysis has in place of `New game`. */
  onLoadPgn(): void;
  /** Another position for the analysis on screen. */
  onLoadFen(fen: string): void;
}

export function createReviewScreen(handlers: ReviewScreenHandlers, analyst: LineAnalyst): ReviewScreen {
  const { onNewGame, onLoadPgn, onLoadFen } = handlers;
  let sideChanged: (you: Color | null) => void = () => {};
  const opening = el('p', { className: 'opening' });
  const newGame = el('button', { type: 'button', className: 'secondary' }, 'New game');
  newGame.addEventListener('click', onNewGame);
  const loadPgn = el('button', { type: 'button', className: 'secondary', hidden: true }, 'Load a PGN');
  loadPgn.addEventListener('click', onLoadPgn);
  const analysis = createProgress();
  const view = createGameView({ onSide: you => sideChanged(you), onLoadFen }, analyst);
  const head = el('div', { className: 'review-head' }, opening, newGame, loadPgn);
  const element = el('section', { className: 'review-screen' }, analysis.element, view.element);
  listenForSteps(() => !element.hidden && !view.element.hidden, view.step);

  function setHead(title: string, isGame: boolean) {
    opening.textContent = title;
    newGame.hidden = !isGame;
    loadPgn.hidden = isGame;
  }
  function showView(title: string, review: GameReview, playerRating: number | null, isGame: boolean) {
    setHead(title, isGame);
    analysis.element.hidden = true;
    view.element.hidden = false;
    view.show(review, playerRating);
  }

  return {
    element,
    head,
    showProgress(game) {
      setHead('', true);
      analysis.start(game);
      analysis.element.hidden = false;
      view.element.hidden = true;
    },
    setProgress: analysis.set,
    showReview(review, playerRating) {
      const title = review.opening ? `${review.opening.eco} ${review.opening.name}` : 'Unknown opening';
      showView(title, review, playerRating, true);
    },
    showAnalysis: review => showView('Analysis board', review, null, false),
    setRatingProgress: (done, total) => view.setStatus(`Finding Growth moves… ${done} of ${total}`),
    showRatings(ratings) {
      view.setStatus(null);
      view.setRatings(ratings);
    },
    // Without ratings there are no badges; the coach and the mistakes list do not need them.
    showRatingError: view.setStatus,
    onSideChange(cb) { sideChanged = cb; },
    setPlayerRating: view.setPlayerRating,
    stop: view.stop,
  };
}

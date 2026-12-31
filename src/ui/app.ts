import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import '@fontsource/rubik/900.css';
import './style.css';
import './games.css';
import './lines.css';
import './analyze.css';
import './openings.css';
import './puzzles.css';
import { DEFAULT_POSITION } from 'chess.js';
import { guessSide } from '../core/badges';
import { gameOnBoard, openBoard, type Board } from '../core/boardGame';
import { COURSES } from '../core/courses';
import { groupGames } from '../core/gameGroups';
import { SourceError, playerRatings, recentGames, type Site } from '../core/gameSources';
import { GameError } from '../core/gameError';
import { MAX_FILE_BYTES, listGames, parseGame } from '../core/pgn';
import { rateGame } from '../core/rateGame';
import { startFenOf } from '../core/lines';
import { playerRating } from '../core/playerRating';
import { evaluateCached, isCurrentReview, reviewGame, type Evaluator } from '../core/review';
import type { Color, GameReview, ParsedGame } from '../core/types';
import { EngineClient, EngineError } from '../engine/engineClient';
import { createLineAnalyst } from '../engine/lineAnalyst';
import { workerPort } from '../engine/workerPort';
import { Maia, MaiaError } from '../maia/maia';
import { startWorkerRuntime } from '../maia/workerRuntime';
import { createLessonProgress } from '../storage/lessonProgress';
import { createCompletion } from '../storage/completion';
import { openStore } from '../storage/store';
import { createFooter } from './footer';
import { createHeader, type Page } from './header';
import { createLoadScreen, el } from './loadScreen';
import { createOpeningsPage } from './openings/openingsPage';
import { createPgnDialog } from './pgnDialog';
import { createPuzzlesPage } from './puzzles/page';
import { createReviewScreen } from './reviewScreen';

const ENGINE_URL = new URL('engine/stockfish-19-lite-single.js', document.baseURI).href;
const GENERIC_ERROR = 'Something went wrong. Reload the page and try again.';

function messageOf(e: unknown): string {
  if (e instanceof GameError || e instanceof SourceError || e instanceof EngineError) return e.message;
  console.error(e);
  return GENERIC_ERROR;
}

/** Starts something on first use and keeps it; a failed start is forgotten, so the next use tries again. */
function lazy<T>(start: () => Promise<T>, close: (value: T) => void = () => {}) {
  let current: Promise<T> | null = null;
  return {
    get(): Promise<T> {
      if (!current) {
        const started = start();
        current = started;
        started.catch(() => { if (current === started) current = null; });
      }
      return current;
    },
    drop() {
      current?.then(close, () => {});
      current = null;
    },
  };
}

async function main(root: HTMLElement) {
  const store = await openStore();
  let running: AbortController | null = null;   // the review being analyzed or rated, if any
  let shown: GameReview | null = null;          // the saved record of the review on screen
  let lastPlayer: string | null = null;         // the name last used for "Find games"
  let page: Page = 'home';
  let reviewed: Board | null = null;            // the analysis board that the review on screen was started from
  let searching: object | null = null;          // the latest "Find games"; older answers are dropped

  const engine = lazy(async () => {
    let port;
    try { port = workerPort(ENGINE_URL); } catch { throw new EngineError(); }
    return EngineClient.start(port);
  }, c => c.close());
  // The worker runtime has no way to close it, so a dropped Maia-3 is only forgotten.
  const maia = lazy(async () => new Maia(await startWorkerRuntime()));

  // The engine starts only when a position is not in the cache.
  const lineSearch: Evaluator = { evaluate: async (...search) => (await engine.get()).evaluate(...search) };
  const newAnalyst = () => createLineAnalyst(async (fen, signal, onProgress) => {
    try {
      return await evaluateCached(fen, { engine: lineSearch, cache: store.evals }, signal, undefined, onProgress);
    } catch (e) {
      if (e instanceof EngineError) engine.drop();
      throw e;
    }
  });
  const analyst = newAnalyst();
  // Rating the game waits while the player's own moves are analyzed.
  const ratingSearch: Evaluator = {
    async evaluate(fen, signal, searchMoves) {
      await analyst.idle();
      signal?.throwIfAborted();
      return (await engine.get()).evaluate(fen, signal, searchMoves);
    },
  };

  const goTo = (next: Page) => {
    page = next;
    header.show(next);
    load.element.hidden = next !== 'home';
    review.element.hidden = next !== 'review' && next !== 'analyze';
    openings.element.hidden = next !== 'openings';
    puzzles.element.hidden = next !== 'puzzles';
  };
  // Stops all work on the screen being left.
  const leave = () => {
    running?.abort();
    running = null;
    reviewed = null;
    review.stop();
    openings.stop();
    puzzles.stop();
  };
  const showLoad = () => {
    leave();
    goTo('home');
    void store.listReviews().then(load.showReviews, () => load.showReviews([]));
  };
  const showPage = (next: 'review' | 'analyze' | 'openings' | 'puzzles') => {
    load.showError(null);
    goTo(next);
    window.scrollTo(0, 0);
  };
  // Never saved, so nothing of it is kept here.
  const showBoard = (board: Board) => {
    leave();
    shown = null;
    showPage('analyze');
    review.showBoard(board);
  };
  const showAnalysis = (startFen = DEFAULT_POSITION) => showBoard(openBoard(startFen));
  const showOpenings = () => {
    leave();
    shown = null;
    showPage('openings');
    openings.show();
  };
  const showPuzzles = () => {
    if (page === 'puzzles') return;
    leave();
    shown = null;
    showPage('puzzles');
    puzzles.show();
  };
  const fail = (e: unknown) => {
    showLoad();
    load.showError(messageOf(e));
  };

  // undefined: not known yet. null: the player chose Neither.
  const sideOf = (r: GameReview): Color | null | undefined => {
    if (r.you !== undefined) return r.you;
    return guessSide(r.game, lastPlayer ? [lastPlayer] : []) ?? undefined;
  };
  const show = (saved: GameReview) => {
    const you = sideOf(saved);
    shown = { ...saved, you };
    review.showReview(shown, playerRating(saved.game, you ?? null));
    if (you !== saved.you) void store.saveReview(shown);      // a guess, kept for the next visit
  };
  const begin = () => {
    leave();
    running = new AbortController();
    return running;
  };

  // Rates every move of the review on screen; labels and accuracy stay whatever happens.
  async function rate(saved: GameReview, controller: AbortController) {
    const isCurrent = () => running === controller;
    review.setRatingProgress(0, saved.moves.length);
    try {
      const [, model] = await Promise.all([engine.get(), maia.get()]);
      const onProgress = (done: number, total: number) => { if (isCurrent()) review.setRatingProgress(done, total); };
      const ratings = await rateGame(saved, { engine: ratingSearch, maia: model, cache: store.evals }, onProgress, controller.signal);
      if (!isCurrent() || !shown) return;
      running = null;
      shown = { ...shown, ratings };      // keeps a side chosen while the ratings were found
      review.showRatings(ratings);
      await store.saveReview(shown);
    } catch (e) {
      if (!isCurrent()) return;           // stopped by New game or another review
      running = null;
      if (e instanceof MaiaError) maia.drop();
      if (e instanceof EngineError) engine.drop();
      review.showProblem(e instanceof MaiaError ? e.message : messageOf(e));
    }
  }

  async function startReview(game: ParsedGame, color: Color | null = null, onFail: (e: unknown) => void = fail) {
    const controller = begin();
    const isCurrent = () => running === controller;
    showPage('review');
    review.showProgress(game);
    try {
      const client = await engine.get();
      const onProgress = (done: number, total: number) => { if (isCurrent()) review.setProgress(done, total); };
      const result = await reviewGame(game, { engine: client, cache: store.evals }, onProgress, controller.signal);
      // The same game reviewed before: keep the side chosen then, Neither (null) included. Else the color of the picked row.
      const saved = (await store.getReview(game.id))?.you;
      if (!isCurrent()) return;
      const side = saved === undefined ? color ?? undefined : saved;
      const kept = side === undefined ? result : { ...result, you: side };
      await store.saveReview(kept);
      if (!isCurrent()) return;
      show(kept);
      void rate(kept, controller);      // handles its own errors; the labels are already shown
    } catch (e) {
      if (!isCurrent()) return;           // an older review that was replaced or stopped
      if (e instanceof EngineError) engine.drop();
      onFail(e);
    }
  }
  // Moves can be entered by hand, so the board comes back when the review fails.
  function reviewBoard(board: Board) {
    const game = gameOnBoard(board);
    if (!game) return;
    void startReview(game, null, e => {
      showBoard(board);
      review.showProblem(messageOf(e));
    });
    reviewed = board;      // after `startReview` has left the board
  }

  const openPgn = (pgn: string) => {
    const game = parseGame(pgn);            // throws before the dialog closes, so its message shows there
    dialog.close();
    showBoard(openBoard(startFenOf(game), game));
  };
  const openText = (text: string) => {
    dialog.showError(null);
    try {
      const games = listGames(text);
      dialog.showGames(games.length > 1 ? games : []);
      if (games.length <= 1) openPgn(games[0]?.pgn ?? text);
    } catch (e) {
      dialog.showError(messageOf(e));
    }
  };
  const dialog = createPgnDialog({
    onText: openText,
    async onFile(file) {
      if (file.size > MAX_FILE_BYTES) return dialog.showError(new GameError('file-too-big').message);
      try { openText(await file.text()); } catch (e) { dialog.showError(messageOf(e)); }
    },
    onPickGame(summary) {
      try { openPgn(summary.pgn); } catch (e) { dialog.showError(messageOf(e)); }
    },
  });

  // The games are shown as soon as they arrive; the ratings are asked for next and filled in.
  async function findGames(site: Site, player: string) {
    const search = (searching = {});
    const isCurrent = () => searching === search;
    load.showError(null);
    try {
      const games = await recentGames(site, player);
      if (!isCurrent()) return;
      load.showFound(groupGames(games, site, player));
      lastPlayer = player;
    } catch (e) {
      if (isCurrent()) load.showError(messageOf(e));
      return;
    }
    // Not awaited, so the next search need not wait. Without ratings the bars simply stay bare.
    void playerRatings(site, player).then(
      ratings => { if (isCurrent()) load.showFoundRatings(ratings); },
      () => {},
    );
  }

  const load = createLoadScreen({
    onFindGames: findGames,
    onPickGame(summary, color) {
      try { void startReview(parseGame(summary.pgn), color); } catch (e) { load.showError(messageOf(e)); }
    },
    onOpenReview(saved: GameReview) {
      if (!isCurrentReview(saved)) {
        void startReview(saved.game);        // finds the saved side itself
        return;
      }
      leave();
      showPage('review');
      show(saved);
      if (!saved.ratings) void rate(saved, begin());
    },
    async onDeleteReview(saved) {
      await store.deleteReview(saved.game.id);
      load.showReviews(await store.listReviews());
    },
  });
  const review = createReviewScreen({ onNewGame: showLoad, onLoadPgn: dialog.open, onLoadFen: showAnalysis, onReview: reviewBoard },
    analyst);
  // An analyst of its own: a lesson and a review do not get each other's news.
  const openings = createOpeningsPage({
    courses: COURSES, progress: createLessonProgress(), analyst: newAnalyst(), onAnalyze: showAnalysis,
  });
  const puzzles = createPuzzlesPage(() => import('../data/puzzles/catalog').then(data => data.PUZZLES),
    createCompletion('bodurfish.puzzles'));
  const header = createHeader({
    onHome: showLoad,
    // A line on the board is not thrown away, and a review of it leads back to it.
    onAnalyze() {
      if (page !== 'analyze') showBoard(reviewed ?? openBoard(DEFAULT_POSITION));
    },
    onOpenings: showOpenings,
    onPuzzles: showPuzzles,
  }, review.head);
  review.onSideChange(you => {
    if (!shown) return;
    shown = { ...shown, you };
    review.setPlayerRating(playerRating(shown.game, you));
    void store.saveReview(shown);
  });

  const notice = el('p', { className: 'notice', hidden: store.persistent }, 'Reviews cannot be saved in this browser window.');
  root.replaceChildren(
    header.element,
    el('main', {}, notice, load.element, review.element, openings.element, puzzles.element, dialog.element),
    createFooter());
  showLoad();
}

const root = document.querySelector<HTMLElement>('#app')!;
main(root).catch(e => {
  console.error(e);
  root.replaceChildren(el('p', { className: 'error' }, GENERIC_ERROR));
});

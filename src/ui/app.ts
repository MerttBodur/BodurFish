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
import { DEFAULT_POSITION } from 'chess.js';
import { createAnalysis } from '../core/analysis';
import { guessSide } from '../core/badges';
import { COURSES } from '../core/courses';
import { groupGames } from '../core/gameGroups';
import { SourceError, playerRatings, recentGames, type Site } from '../core/gameSources';
import { GameError, MAX_FILE_BYTES, listGames, parseGame } from '../core/pgn';
import { rateGame } from '../core/rateGame';
import { playerRating } from '../core/playerRating';
import { evaluateCached, isCurrentReview, reviewGame, type Evaluator } from '../core/review';
import type { Color, GameReview, ParsedGame } from '../core/types';
import { EngineClient, EngineError } from '../engine/engineClient';
import { createLineAnalyst } from '../engine/lineAnalyst';
import { workerPort } from '../engine/workerPort';
import { Maia, MaiaError } from '../maia/maia';
import { startWorkerRuntime } from '../maia/workerRuntime';
import { createLessonProgress } from '../storage/lessonProgress';
import { openStore } from '../storage/store';
import { createHeader, type Page } from './header';
import { createLoadScreen, el } from './loadScreen';
import { createOpeningsPage } from './openings/openingsPage';
import { createPgnDialog } from './pgnDialog';
import { createReviewScreen } from './reviewScreen';

const SOURCE_URL = 'https://github.com/MerttBodur/BodurFish';
const ENGINE_URL = new URL('engine/stockfish-19-lite-single.js', document.baseURI).href;
const GENERIC_ERROR = 'Something went wrong. Reload the page and try again.';

function messageOf(e: unknown): string {
  if (e instanceof GameError || e instanceof SourceError || e instanceof EngineError) return e.message;
  console.error(e);
  return GENERIC_ERROR;
}

const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener' }, text);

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

function footer(): HTMLElement {
  return el('footer', {},
    el('p', {}, 'BodurFish is free software under the ', link('https://www.gnu.org/licenses/agpl-3.0.html', 'AGPL-3.0-or-later'),
      '. ', link(SOURCE_URL, 'Source code'), '.'),
    el('p', {}, 'It uses ', link('engine/Copying.txt', 'Stockfish'), ' (GPL-3.0), ',
      link('https://github.com/lichess-org/chessground/blob/master/LICENSE', 'chessground'), ' (GPL-3.0) and the ',
      link('https://github.com/lichess-org/chess-openings', 'Lichess opening list'), ' (CC0).'),
    el('p', {}, 'Move ratings use ', link('https://github.com/CSSLab/maia3', 'Maia-3'), ' (AGPL-3.0) and ',
      link('https://github.com/microsoft/onnxruntime', 'ONNX Runtime'), ' (MIT).'),
    el('p', {}, 'Coach comments use ideas from ', link('https://github.com/ornicar/lichess-puzzler', 'lichess-puzzler'),
      ' (AGPL-3.0). Sounds: ', link('https://github.com/lichess-org/lila/blob/master/COPYING.md', 'Enigmahack'),
      ' (AGPL-3.0). Font: ', link('https://github.com/googlefonts/rubik', 'Rubik'), ' (OFL).'),
    el('p', {}, 'Opening lessons are based on ', link('https://en.wikibooks.org/wiki/Chess_Opening_Theory', 'Wikibooks'), ' (',
      link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'), '), changed.'));
}

async function main(root: HTMLElement) {
  const store = await openStore();
  let running: AbortController | null = null;   // the review being analyzed or rated, if any
  let shown: GameReview | null = null;          // the saved record of the review on screen
  let lastPlayer: string | null = null;         // the name last used for "Find games"
  let page: Page = 'home';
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
  };
  // Stops all work on the review or the lesson on screen.
  const leave = () => {
    running?.abort();
    running = null;
    review.stop();
    openings.stop();
  };
  const showLoad = () => {
    leave();
    goTo('home');
    void store.listReviews().then(load.showReviews, () => load.showReviews([]));
  };
  const showPage = (next: 'review' | 'analyze' | 'openings') => {
    load.showError(null);
    goTo(next);
    window.scrollTo(0, 0);
  };
  // Never saved, so nothing of it is kept here.
  const showAnalysis = (startFen = DEFAULT_POSITION) => {
    leave();
    shown = null;
    showPage('analyze');
    review.showAnalysis(createAnalysis(startFen));
  };
  const showOpenings = () => {
    leave();
    shown = null;
    showPage('openings');
    openings.show();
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
      review.showRatingError(e instanceof MaiaError ? e.message : messageOf(e));
    }
  }

  async function startReview(game: ParsedGame, color: Color | null = null) {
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
      fail(e);
    }
  }

  const reviewPgn = (pgn: string) => {
    const game = parseGame(pgn);            // throws before the dialog closes, so its message shows there
    dialog.close();
    void startReview(game);
  };
  const openText = (text: string) => {
    dialog.showError(null);
    try {
      const games = listGames(text);
      dialog.showGames(games.length > 1 ? games : []);
      if (games.length <= 1) reviewPgn(games[0]?.pgn ?? text);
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
      try { reviewPgn(summary.pgn); } catch (e) { dialog.showError(messageOf(e)); }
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
  const review = createReviewScreen({ onNewGame: showLoad, onLoadPgn: dialog.open, onLoadFen: showAnalysis }, analyst);
  // An analyst of its own: a lesson and a review do not get each other's news.
  const openings = createOpeningsPage({
    courses: COURSES, progress: createLessonProgress(), analyst: newAnalyst(), onAnalyze: showAnalysis,
  });
  const header = createHeader({
    onHome: showLoad,
    onAnalyze: () => { if (page !== 'analyze') showAnalysis(); },    // a line on the board is not thrown away
    onOpenings: showOpenings,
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
    el('main', {}, notice, load.element, review.element, openings.element, dialog.element),
    footer());
  showLoad();
}

const root = document.querySelector<HTMLElement>('#app')!;
main(root).catch(e => {
  console.error(e);
  root.replaceChildren(el('p', { className: 'error' }, GENERIC_ERROR));
});

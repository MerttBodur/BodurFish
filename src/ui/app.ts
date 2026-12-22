import './style.css';
import { SourceError, recentGames } from '../core/gameSources';
import { GameError, MAX_FILE_BYTES, listGames, parseGame } from '../core/pgn';
import { reviewGame } from '../core/review';
import type { GameReview, ParsedGame } from '../core/types';
import { EngineClient, EngineError } from '../engine/engineClient';
import { workerPort } from '../engine/workerPort';
import { loadProfile, saveProfile, type Profile } from '../storage/profile';
import { openStore } from '../storage/store';
import { createLoadScreen, el } from './loadScreen';
import { addName } from './ratingForm';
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

function footer(): HTMLElement {
  return el('footer', {},
    el('p', {}, 'BodurFish is free software under the ', link('https://www.gnu.org/licenses/agpl-3.0.html', 'AGPL-3.0-or-later'),
      '. ', link(SOURCE_URL, 'Source code'), '.'),
    el('p', {}, 'It uses ', link('engine/Copying.txt', 'Stockfish'), ' (GPL-3.0), ',
      link('https://github.com/lichess-org/chessground/blob/master/LICENSE', 'chessground'), ' (GPL-3.0) and the ',
      link('https://github.com/lichess-org/chess-openings', 'Lichess opening list'), ' (CC0).'));
}

async function main(root: HTMLElement) {
  const store = await openStore();
  let engine: Promise<EngineClient> | null = null;
  let running: AbortController | null = null;   // the review being analyzed, if any
  let profile: Profile | null = loadProfile();  // kept in memory even when it cannot be stored

  const getEngine = (): Promise<EngineClient> => {
    if (!engine) {
      const started = (async () => {
        let port;
        try { port = workerPort(ENGINE_URL); } catch { throw new EngineError(); }
        return EngineClient.start(port);
      })();
      engine = started;
      started.catch(() => { if (engine === started) engine = null; });
    }
    return engine;
  };
  const dropEngine = () => {
    engine?.then(c => c.close(), () => {});
    engine = null;
  };

  const showLoad = () => {
    running?.abort();
    running = null;
    review.element.hidden = true;
    load.element.hidden = false;
    void store.listReviews().then(load.showReviews, () => load.showReviews([]));
  };
  const showReviewScreen = () => {
    load.showError(null);
    load.element.hidden = true;
    review.element.hidden = false;
    window.scrollTo(0, 0);
  };
  const fail = (e: unknown) => {
    showLoad();
    load.showError(messageOf(e));
  };

  async function startReview(game: ParsedGame) {
    running?.abort();
    const controller = new AbortController();
    running = controller;
    const isCurrent = () => running === controller;
    showReviewScreen();
    review.showProgress(game);
    try {
      const client = await getEngine();
      const onProgress = (done: number, total: number) => { if (isCurrent()) review.setProgress(done, total); };
      const result = await reviewGame(game, { engine: client, cache: store.evals }, onProgress, controller.signal);
      if (!isCurrent()) return;
      await store.saveReview(result);
      if (!isCurrent()) return;
      running = null;
      review.showReview(result);
    } catch (e) {
      if (!isCurrent()) return;           // an older review that was replaced or stopped
      if (e instanceof EngineError) dropEngine();
      fail(e);
    }
  }

  const openText = (text: string) => {
    load.showError(null);
    try {
      const games = listGames(text);
      if (games.length > 1) load.showGames(games);
      else void startReview(parseGame(games[0]?.pgn ?? text));
    } catch (e) {
      load.showError(messageOf(e));
    }
  };

  const load = createLoadScreen({
    onText: openText,
    async onFile(file) {
      if (file.size > MAX_FILE_BYTES) return load.showError(new GameError('file-too-big').message);
      try { openText(await file.text()); } catch (e) { load.showError(messageOf(e)); }
    },
    async onFindGames(site, player) {
      load.showError(null);
      try {
        load.showGames(await recentGames(site, player));
        if (profile) {
          profile = { ...profile, names: addName(profile.names, player) };
          saveProfile(profile);
        }
      } catch (e) { load.showError(messageOf(e)); }
    },
    onPickGame(summary) {
      try { void startReview(parseGame(summary.pgn)); } catch (e) { load.showError(messageOf(e)); }
    },
    onOpenReview(saved: GameReview) {
      running?.abort();
      running = null;
      showReviewScreen();
      review.showReview(saved);
    },
    onSaveProfile(saved) {
      // The form may have started from older names, so keep the ones saved since.
      profile = { ...saved, names: saved.names.reduce(addName, profile?.names ?? []) };
      saveProfile(profile);
    },
    async onDeleteReview(saved) {
      await store.deleteReview(saved.game.id);
      load.showReviews(await store.listReviews());
    },
  });
  const review = createReviewScreen(showLoad);

  const notice = el('p', { className: 'notice', hidden: store.persistent }, 'Reviews cannot be saved in this browser window.');
  root.replaceChildren(
    el('header', {}, el('h1', {}, 'BodurFish'),
      el('p', { className: 'tagline' }, 'Load a chess game and see every move labeled, with an accuracy score for both sides.')),
    el('main', {}, notice, load.element, review.element),
    footer());
  load.showRating(profile);
  showLoad();
}

const root = document.querySelector<HTMLElement>('#app')!;
main(root).catch(e => {
  console.error(e);
  root.replaceChildren(el('p', { className: 'error' }, GENERIC_ERROR));
});
